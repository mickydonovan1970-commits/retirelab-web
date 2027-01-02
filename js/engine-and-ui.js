
const fundDefs=[
{id:'fund-orbis-balanced',libraryId:'orbis-balanced',name:'Orbis Global Balanced',value:40500,ret:7.0,vol:10.5,corr:0.72,defaultRet:7.0,defaultVol:10.5,defaultCorr:0.72,category:'Defensive / Flexible',profile:'orbis'},
{id:'fund-artemis-global-income-acc',libraryId:'artemis-global-income-acc',name:'Artemis Global Income Fund I Acc GBP',value:40500,ret:7.5,vol:15.5,corr:0.88,defaultRet:7.5,defaultVol:15.5,defaultCorr:0.88,category:'Income',profile:'artemis'},
{id:'fund-bny-global-income',libraryId:'bny-global-income',name:'BNY Mellon Global Income',value:40500,ret:7.3,vol:14.5,corr:0.86,defaultRet:7.3,defaultVol:14.5,defaultCorr:0.86,category:'Income',profile:'bny'},
{id:'fund-lg-global-100',libraryId:'lg-global-100',name:'L&G Global 100 Index Trust',value:40500,ret:7.5,vol:16.5,corr:0.86,defaultRet:7.5,defaultVol:16.5,defaultCorr:0.86,category:'Global Equity',profile:'lg'}
];
// Distribution yield is part of total return, never an extra investment return.
function distributionSettings(f){
 // Weekly distributions are grouped into monthly cash-flow periods.
 const payments={weekly:12,monthly:12,quarterly:4,semiannual:2,annual:1};
 const frequency=payments[f.distributionFrequency]?f.distributionFrequency:'quarterly';
 return {enabled:f.distributionMode==='cash',yield:clamp(Number(f.distributionYield)||0,0,100)/100,
   frequency,payments:payments[frequency],variability:clamp(Number(f.distributionVariability)||0,0,100)/100,
   endAge:f.distributionEndAge==null||f.distributionEndAge===''?Infinity:Number(f.distributionEndAge)};
}
function payoutFrequencyLabel(frequency){return frequency==='weekly'?'weekly (modelled monthly)':frequency==='semiannual'?'six-monthly':(frequency||'quarterly')}
function distributionPayout(settings,openingValue,grossValue,shock,age,month){
 if(!settings.enabled||settings.yield<=0||age>=settings.endAge||month%(12/settings.payments)!==0)return 0;
 // Payout uncertainty is a relative variation in yield, using the existing fund shock.
 // The cap prevents paying out more than the fund is worth.
 const variability=Math.max(0,1+settings.variability*shock);
 return Math.min(Math.max(0,grossValue),Math.max(0,openingValue*settings.yield/settings.payments*variability));
}

// Temporary current-year distribution income, separate from the strategic reserve.
// Only received distributions can fund spending. Unspent amounts are swept at year end.
function distributionSurplusPolicy(){return document.getElementById('distributionSurplusPolicy')?.value==='reinvest'?'reinvest':'bridge'}
function createDistributionLedger(n){return {total:0,balances:Array(n).fill(0)}}
function recordDistribution(ledger,index,amount){if(amount>0){ledger.total+=amount;ledger.balances[index]+=amount}}
function useDistributionIncome(ledger,requested){
 const used=Math.min(ledger.total,Math.max(0,requested));
 if(used>0){
  const remaining=ledger.total-used,ratio=remaining/ledger.total;
  ledger.balances=ledger.balances.map(v=>v*ratio);ledger.total=remaining;
 }
 return used;
}
function routeDistributionIncome(ledger,need,externalSurplus,arrears){
 const used=useDistributionIncome(ledger,need);
 const fromExternal=Math.min(externalSurplus,arrears);
 arrears-=fromExternal;
 const fromDistribution=useDistributionIncome(ledger,arrears);
 return {used,shortfall:Math.max(0,need-used),cashSurplus:externalSurplus-fromExternal,arrears:arrears-fromDistribution,arrearsFromDistributions:fromDistribution};
}
function settleDistributionIncome(ledger,funds,policy){
 const amount=ledger.total;
 if(policy==='reinvest')ledger.balances.forEach((v,i)=>{funds[i]+=v});
 ledger.total=0;ledger.balances.fill(0);
 return {bridge:policy==='reinvest'?0:amount,reinvested:policy==='reinvest'?amount:0};
}

function buildCorrelationMatrix(defs=fundDefs){
 const n=defs.length;
 const group=f=>typeof libraryFundById==='function'?libraryFundById(f.libraryId)?.shareClassGroup:undefined;
 return Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>{
   if(i===j)return 1;
   const a=defs[i].corr??.8,b=defs[j].corr??.8;
   const common=Math.sqrt(a*b);
   // Share classes of one underlying portfolio also share its idiosyncratic return shock.
   // Keep the original market-factor loadings; the added residual correlation is PSD.
   if(group(defs[i])&&group(defs[i])===group(defs[j])){
     return Math.min(.999,common+.99*Math.sqrt((1-a)*(1-b)));
   }
   return Math.max(0,Math.min(.99,common));
 }));
}
let suggestedAllocation=null;
// Retain exact CORE weights independently of rounded display fields.
let coreWeights=new Map();
const RETIRELAB_CURRENCIES={
 GBP:{code:'GBP',symbol:'£',locale:'en-GB'},
 USD:{code:'USD',symbol:'$',locale:'en-US'},
 EUR:{code:'EUR',symbol:'€',locale:'en-IE'}
};
let retireLabCurrency='GBP';

function currencyConfig(){return RETIRELAB_CURRENCIES[retireLabCurrency]||RETIRELAB_CURRENCIES.GBP}
function money(x,maximumFractionDigits=0){
 if(!isFinite(x))return '—';
 const cfg=currencyConfig();
 return new Intl.NumberFormat(cfg.locale,{
  style:'currency',currency:cfg.code,currencyDisplay:'narrowSymbol',
  maximumFractionDigits,minimumFractionDigits:0
 }).format(x);
}
const gbp=(x,maximumFractionDigits=0)=>money(x,maximumFractionDigits);
function currencySymbol(){return currencyConfig().symbol}

function updateStaticCurrencyLabels(){
 const symbol=currencySymbol();
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 const nodes=[];
 while(walker.nextNode())nodes.push(walker.currentNode);
 nodes.forEach(node=>{
  const parent=node.parentElement;
  if(!parent||parent.closest('script,style,#currencySelector'))return;
  if(/[£$€]/.test(node.nodeValue))node.nodeValue=node.nodeValue.replace(/[£$€]/g,symbol);
 });
 document.querySelectorAll('input[type="text"][readonly]').forEach(input=>{
  if(/[£$€]/.test(input.value))input.value=input.value.replace(/[£$€]/g,symbol);
 });
}
function refreshCurrencyDisplay(){
 updateStaticCurrencyLabels();
 if(typeof renderFunds==='function')renderFunds();
 if(typeof updateFundDisplay==='function')updateFundDisplay();
 if(typeof renderDashboard==='function')renderDashboard();
 if(typeof renderSimulationHistory==='function')renderSimulationHistory();
 if(typeof renderComparison==='function')renderComparison();
 if(typeof renderAnnualReview==='function')renderAnnualReview();
 if(typeof drawRoadmapChart==='function')drawRoadmapChart();
 if(typeof drawPortfolioPie==='function')drawPortfolioPie();
 if(typeof renderAnnuities==='function')renderAnnuities();
 if(typeof renderAnnuityResults==='function'&&document.getElementById('chart')?._retireLabResult)renderAnnuityResults(document.getElementById('chart')._retireLabResult);
 if(typeof window.renderAccumulationCurrency==='function')window.renderAccumulationCurrency();
 document.querySelectorAll('.currency-option').forEach(button=>{
  const active=button.dataset.currency===retireLabCurrency;
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
 });
}
function setRetireLabCurrency(code,{save=true}={}){
 retireLabCurrency=RETIRELAB_CURRENCIES[code]?code:'GBP';
 refreshCurrencyDisplay();
 if(save&&typeof scheduleProjectSave==='function')scheduleProjectSave();
}
window.money=money;
window.gbp=gbp;
window.setRetireLabCurrency=setRetireLabCurrency;
window.getRetireLabCurrency=()=>retireLabCurrency;

document.addEventListener('click',event=>{
 const button=event.target.closest('.currency-option');
 if(button)setRetireLabCurrency(button.dataset.currency);
});

const pct=x=>(100*x).toFixed(1)+'%';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function totalCore(){return fundDefs.reduce((s,f)=>s+(+f.value||0),0)}

function fundConfidenceLabel(f){
  if(f.profile==='custom')return 'User Defined';
  if(f.assumptionOverride)return 'User Override';
  if(f.libraryId)return f.planningConfidence==='provisional'?'Provisional':'Library Default';
  return f.profile==='lg'?'Medium–High':'Medium';
}
function renderDistributionSettings(){
 const tbody=document.querySelector('#distributionFundTable tbody');
 if(!tbody)return;
 tbody.replaceChildren();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 fundDefs.forEach((f,i)=>{
   const d=distributionSettings(f),tr=document.createElement('tr');
   tr.innerHTML=`<td><strong>${esc(f.name)}</strong></td>
   <td><select class="distribution-mode" aria-label="Distribution treatment for ${esc(f.name)}"><option value="reinvest">Reinvest / accumulation</option><option value="cash">Fund living expenses first</option></select></td>
   <td><input class="distribution-yield" aria-label="Annual distribution yield" type="number" min="0" max="100" step=".1" value="${d.yield*100}"></td>
   <td><select class="distribution-frequency" aria-label="Payment frequency"><option value="weekly">Weekly (modelled monthly)</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="semiannual">Six-monthly</option><option value="annual">Annually</option></select></td>
   <td><input class="distribution-variability" aria-label="Relative payout variability percentage" type="number" min="0" max="100" step="1" value="${d.variability*100}"></td>
   <td><input class="distribution-end" aria-label="Stop cash distributions at age" type="number" min="0" max="120" step="1" placeholder="No end" value="${Number.isFinite(d.endAge)?d.endAge:''}"></td>`;
   const mode=tr.querySelector('.distribution-mode'),frequency=tr.querySelector('.distribution-frequency');
   mode.value=d.enabled?'cash':'reinvest';frequency.value=d.frequency;
   const updateDisabled=()=>tr.querySelectorAll('input,.distribution-frequency').forEach(el=>el.disabled=mode.value!=='cash');
   updateDisabled();
   const commitDistribution=event=>{
     const changedMode=distributionSettings(f).enabled!==(mode.value==='cash');
     f.distributionMode=mode.value;
     f.distributionYield=clamp(+tr.querySelector('.distribution-yield').value||0,0,100);
     f.distributionFrequency=frequency.value;
     f.distributionVariability=clamp(+tr.querySelector('.distribution-variability').value||0,0,100);
     const end=tr.querySelector('.distribution-end').value;f.distributionEndAge=end===''?null:clamp(+end,0,120);
     if(event.type==='change'){
       tr.querySelector('.distribution-yield').value=f.distributionYield;
       tr.querySelector('.distribution-variability').value=f.distributionVariability;
     }
     updateDisabled();
     if(typeof rememberUserDefinedFund==='function')rememberUserDefinedFund(f,{overwrite:true,fields:['distributionMode','distributionYield','distributionFrequency','distributionVariability','distributionEndAge']});
     if(changedMode&&typeof renderFundAllocationRows==='function')renderFundAllocationRows();
     if(typeof scheduleProjectSave==='function')scheduleProjectSave();
   };
   // Commit directly on the controls, before any document-level UI refresh.
   tr.querySelectorAll('input,select').forEach(el=>{
     el.addEventListener('input',commitDistribution);
     el.addEventListener('change',commitDistribution);
   });
   tbody.appendChild(tr);
 });
}
function resetFundAssumptionsToLibrary(f){
  const item=typeof libraryFundById==='function'?libraryFundById(f.libraryId):null;
  if(item){
    f.defaultRet=item.ret;f.defaultVol=item.vol;f.defaultCorr=item.corr;
    // Reset the assumptions, never the user's payout treatment, stop age or holding.
    if(item.distributionMode){
      f.distributionYield=item.distributionYield;
      f.distributionFrequency=item.distributionFrequency;
      f.distributionVariability=item.distributionVariability;
    }
  }
  f.ret=f.defaultRet;f.vol=f.defaultVol;f.corr=f.defaultCorr;f.assumptionOverride=false;
}
function renderAssumptionsTable(){
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const body=document.querySelector('#assumptionsFundTable tbody');
  if(!body)return;
  body.innerHTML='';
  fundDefs.forEach((f,i)=>{
    const tr=document.createElement('tr');
    const canReset=(typeof libraryFundById==='function'&&!!libraryFundById(f.libraryId))||(Number.isFinite(f.defaultRet)&&Number.isFinite(f.defaultVol)&&Number.isFinite(f.defaultCorr));
    tr.innerHTML=`<td><strong>${esc(f.name)}</strong><small class="assumption-fund-meta">${esc(f.category||'Custom fund')}${f.identifier?' · '+esc(f.identifier):''}</small></td>
      <td><input class="assumption-input assumption-ret" data-i="${i}" type="number" step="0.1" value="${f.ret}"></td>
      <td><input class="assumption-input assumption-vol" data-i="${i}" type="number" min="0" step="0.1" value="${f.vol}"></td>
      <td><input class="assumption-input assumption-corr" data-i="${i}" type="number" min="0" max="0.99" step="0.01" value="${f.corr??0.8}"></td>
      <td><span class="confidence-pill">${fundConfidenceLabel(f)}</span></td>
      <td>${canReset?`<button type="button" class="ghost small reset-fund-defaults" data-i="${i}" title="Restore current library return, volatility, correlation and payout defaults; keep the chosen payout treatment and stop age">Reset</button>`:'—'}</td>`;
    body.appendChild(tr);
  });
  const markOverride=(i,field)=>{fundDefs[i].assumptionOverride=true;if(typeof rememberUserDefinedFund==='function')rememberUserDefinedFund(fundDefs[i],{overwrite:true,fields:[field]})};
  document.querySelectorAll('.assumption-ret').forEach(el=>el.oninput=e=>{
    const i=+e.target.dataset.i;fundDefs[i].ret=+e.target.value||0;markOverride(i,'ret');
    if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();if(typeof renderActiveFundResearch==='function')renderActiveFundResearch();if(typeof scheduleProjectSave==='function')scheduleProjectSave();
  });
  document.querySelectorAll('.assumption-vol').forEach(el=>el.oninput=e=>{
    const i=+e.target.dataset.i;fundDefs[i].vol=Math.max(0,Number(e.target.value)||0);markOverride(i,'vol');
    if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();if(typeof renderActiveFundResearch==='function')renderActiveFundResearch();if(typeof scheduleProjectSave==='function')scheduleProjectSave();
  });
  document.querySelectorAll('.assumption-corr').forEach(el=>el.oninput=e=>{
    const i=+e.target.dataset.i;fundDefs[i].corr=Math.max(0,Math.min(.99,+e.target.value||0));markOverride(i,'corr');
    if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();if(typeof renderActiveFundResearch==='function')renderActiveFundResearch();if(typeof scheduleProjectSave==='function')scheduleProjectSave();
  });
  document.querySelectorAll('.reset-fund-defaults').forEach(el=>el.onclick=e=>{
    const f=fundDefs[+e.currentTarget.dataset.i];
    resetFundAssumptionsToLibrary(f);
    renderAssumptionsTable();if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();if(typeof scheduleProjectSave==='function')scheduleProjectSave();
  });
  if(typeof renderActiveFundResearch==='function')renderActiveFundResearch();
  if(typeof renderDistributionSettings==='function')renderDistributionSettings();
}
function renderActiveFundResearch(){
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const body=document.getElementById('activeFundResearchBody');if(!body)return;
  body.innerHTML=fundDefs.map(f=>`<tr><td><strong>${esc(f.name)}</strong></td><td>${esc(f.category||'Custom')}</td><td>${(+f.ret).toFixed(1)}%</td><td>${(+f.vol).toFixed(1)}%</td><td>${f.profile==='custom'?'User supplied':f.assumptionOverride?'User override':'Library default'}</td></tr>`).join('');
}
function portfolioPieColours(count){
 const palette=['#4b607d','#4f7058','#755f47','#66516f','#765055','#506c72','#706b4f','#5f5874','#566b5e','#74604e'];
 return Array.from({length:count},(_,i)=>palette[i%palette.length]);
}
function drawPortfolioPie(){
 const canvas=document.getElementById('portfolioPieChart');
 const legend=document.getElementById('portfolioPieLegend');
 if(!canvas||!legend)return;

 const cash=Math.max(0,+cashStart.value||0);
 const start=+currentAge.value;
 const items=[{name:'Cash',value:cash},...fundDefs.map(f=>({name:f.name,value:Math.max(0,+f.value||0)})),...annuityContracts.filter(a=>a.funding==='portfolio'&&annuityMonth(a.purchaseAge,start)===0).map(a=>({name:a.name+' (annuity purchase)',value:a.purchaseCost}))];
 const total=items.reduce((sum,item)=>sum+item.value,0);
 const colours=portfolioPieColours(items.length);
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
 ctx.clearRect(0,0,W,H);

 const cx=W*.48,cy=H*.5,r=Math.min(W,H)*.37,inner=r*.57;
 if(total<=0){
   ctx.fillStyle='#252b33';
   ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
 }else{
   let angle=-Math.PI/2;
   items.forEach((item,i)=>{
     const slice=item.value/total*Math.PI*2;
     ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,angle,angle+slice);ctx.closePath();
     ctx.fillStyle=colours[i];ctx.fill();
     ctx.strokeStyle='#0d0f13';ctx.lineWidth=3;ctx.stroke();
     angle+=slice;
   });
 }
 ctx.beginPath();ctx.arc(cx,cy,inner,0,Math.PI*2);ctx.fillStyle='#121419';ctx.fill();
 ctx.textAlign='center';
 ctx.fillStyle='#9aa3af';ctx.font='500 13px Raleway,system-ui';
 ctx.fillText('Total portfolio',cx,cy-8);
 ctx.fillStyle='#eef1f5';ctx.font='600 22px Inter,system-ui';
 ctx.fillText(compactGBP(total),cx,cy+20);
 ctx.textAlign='left';

 legend.innerHTML='';
 items.forEach((item,i)=>{
   const pctValue=total>0?item.value/total*100:0;
   const row=document.createElement('div');
   row.className='portfolio-pie-item';
   row.innerHTML=`<span class="portfolio-pie-swatch" style="background:${colours[i]}"></span>
     <span class="portfolio-pie-name" title="${annuityEsc(item.name)}">${annuityEsc(item.name)}</span>
     <span class="portfolio-pie-value">${pctValue.toFixed(1)}% · ${compactGBP(item.value)}</span>`;
   legend.appendChild(row);
 });

 const mirror=document.getElementById('sippBreakdownMirror');
 if(mirror){
   mirror.textContent=portfolioBreakdownText();
 }
}

function fundAllocationGroups(defs=fundDefs){
 const groups=[{label:'Accumulating / reinvesting',key:'reinvest',indexes:[]},{label:'Distributing',key:'cash',indexes:[]}];
 defs.forEach((f,i)=>groups[distributionSettings(f).enabled?1:0].indexes.push(i));
 return groups.filter(group=>group.indexes.length);
}
function renderFundAllocationRows(){
 const tb=document.querySelector('#fundTable tbody');if(!tb)return;
 tb.replaceChildren();
 const colours=portfolioPieColours(fundDefs.length+1);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 fundAllocationGroups().forEach(group=>{
  const heading=document.createElement('tr');
  heading.className='fund-allocation-group '+group.key;
  heading.innerHTML=`<th colspan="6">${group.label}</th>`;
  tb.appendChild(heading);
  group.indexes.forEach(i=>{
  const f=fundDefs[i],tr=document.createElement('tr');
  tr.className='fund-allocation-row';
  tr.setAttribute('style','--fund-row:'+colours[i+1]);
  tr.innerHTML=`<td><strong>${esc(f.name)}</strong></td>
  <td><input class="fund-value" data-i="${i}" type="number" min="0" step="1000" value="${f.value}"></td>
  <td><input class="fund-pct" data-i="${i}" type="number" min="0" max="100" step="0.1"></td>
  <td><label class="defensive-reserve-toggle" title="Use this fund before other CORE holdings when the defensive-reserve weak-year rule is selected"><input class="fund-defensive" data-i="${i}" type="checkbox" ${f.defensiveReserve?'checked':''}> <span>Reserve</span></label></td>
  <td><button type="button" class="ghost small fund-details-btn" data-i="${i}">Details</button></td>
  <td><button type="button" class="danger small remove-fund-btn" data-i="${i}" ${fundDefs.length<=1?'disabled':''}>Remove</button></td>`;
  tb.appendChild(tr);
  });
 });
 bindFunds();updateFundDisplay();
 if(typeof wireFundLinksV21==='function')wireFundLinksV21();
}
function renderFunds(){
 renderFundAllocationRows();
 renderSalePriorities();
 renderAssumptionsTable();
 if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();
}function salePriority(value){
 const n=Number(value);return Number.isInteger(n)&&n>=1&&n<=4?n:4;
}
function salePriorityGroups(strong,defs=fundDefs){
 const key=strong?'strongSalePriority':'weakSalePriority',groups=[[],[],[],[]];
 defs.forEach((f,i)=>groups[salePriority(f[key])-1].push(i));
 return groups;
}
function priorityModeEnabled(strong){
 return !!document.getElementById(strong?'strongPriorityEnabled':'weakPriorityEnabled')?.checked;
}
function renderSalePriorities(){
 const panel=document.getElementById('salePriorityPanel'),body=document.querySelector('#fundPriorityTable tbody');
 if(!panel||!body)return;
 const weak=priorityModeEnabled(false),strong=priorityModeEnabled(true);
 panel.classList.toggle('hidden',!weak&&!strong);
 body.replaceChildren();
 fundDefs.forEach(f=>{
   const row=document.createElement('tr'),name=document.createElement('td');
   name.textContent=f.name;row.appendChild(name);
   for(const [key,active,label] of [['weakSalePriority',weak,'Weak year'],['strongSalePriority',strong,'Strong year']]){
     const cell=document.createElement('td'),sel=document.createElement('select');
     sel.setAttribute('aria-label',label+' sale priority for '+f.name);
     for(let n=1;n<=4;n++){const option=document.createElement('option');option.value=n;option.textContent=String(n);sel.appendChild(option)}
     sel.value=String(salePriority(f[key]));sel.disabled=!active;
     const commit=()=>{f[key]=salePriority(sel.value);if(typeof scheduleProjectSave==='function')scheduleProjectSave()};
     sel.addEventListener('input',commit);sel.addEventListener('change',commit);cell.appendChild(sel);row.appendChild(cell);
   }
   body.appendChild(row);
 });
}
['weakPriorityEnabled','strongPriorityEnabled'].forEach(id=>document.getElementById(id)?.addEventListener('change',()=>{renderSalePriorities();if(typeof scheduleProjectSave==='function')scheduleProjectSave()}));
function salePolicyText(inp,strong,defs=fundDefs){
 const enabled=strong?inp.strongPriorityEnabled:inp.weakPriorityEnabled;
 if(!enabled)return ({equal:'Equal £ sales',proportional:'Proportional sales',overweight:'Most-overweight first'})[inp.saleMethod]||'Default sales';
 return 'Priority order: '+salePriorityGroups(strong,defs).map((indexes,i)=>indexes.length?(i+1)+': '+indexes.map(j=>defs[j].name).join(' / '):'').filter(Boolean).join('; ');
}
function targetCoreValue(){
 return Math.max(0,(+sippTotal.value||0)-(+cashStart.value||0)-startingAnnuityCost());
}
function allocationSum(){
 const core=targetCoreValue();
 if(core<=0)return totalCore()<=.005?100:0;
 return fundDefs.reduce((s,f)=>s+(f.value/core*100),0);
}
function updateAllocationWarning(){
 const totalPct=allocationSum();
 allocationTotal.textContent=totalPct.toFixed(1)+'%';
 const w=document.getElementById('allocationWarning');
 const difference=100-totalPct;
 if(Math.abs(difference)<0.05){
   w.classList.add('hidden');
 }else{
   const direction=difference>0?'under':'over';
   w.textContent=`Allocations total ${totalPct.toFixed(2)}%. They are ${Math.abs(difference).toFixed(2)} percentage points ${direction} 100%. Adjust the entries or use “Normalise to 100%” before running the simulation.`;
   w.classList.remove('hidden');
 }
}
function bindFunds(){
 document.querySelectorAll('.fund-value').forEach(el=>el.oninput=e=>{
   const i=+e.target.dataset.i;
   fundDefs[i].value=Math.max(0,+e.target.value||0);
   const core=targetCoreValue();
   const pctInput=document.querySelector(`.fund-pct[data-i="${i}"]`);
   pctInput.value=core>0?(100*fundDefs[i].value/core).toFixed(2):'0.00';
   updateFundDisplay(false);
 });
 document.querySelectorAll('.fund-pct').forEach(el=>el.oninput=e=>{
   const i=+e.target.dataset.i;
   const entered=Math.max(0,+e.target.value||0);
   const core=targetCoreValue();
   fundDefs[i].value=core*entered/100;
   document.querySelector(`.fund-value[data-i="${i}"]`).value=Math.round(fundDefs[i].value);
   updateFundDisplay(false);
 });
 document.querySelectorAll('.fund-defensive').forEach(el=>el.onchange=e=>{
   const i=+e.target.dataset.i; fundDefs[i].defensiveReserve=!!e.target.checked;
   if(typeof scheduleProjectSave==='function')scheduleProjectSave();
 });
 document.querySelectorAll('.fund-details-btn').forEach(el=>el.onclick=e=>openFundDrawerV21(+e.target.dataset.i));
 document.querySelectorAll('.remove-fund-btn').forEach(el=>el.onclick=e=>{
   const i=+e.target.dataset.i;
   if(fundDefs.length<=1)return;
   if(!confirm(`Remove ${fundDefs[i].name}?`))return;
   if(typeof rememberUserDefinedFund==='function')rememberUserDefinedFund(fundDefs[i]);
   fundDefs.splice(i,1);
   renderFunds();
   if(typeof renderFundLibrary==='function')renderFundLibrary();
   if(typeof scheduleProjectSave==='function')scheduleProjectSave();
 });
}function updateFundDisplay(refreshInputs=true){
 const actualTotal=totalCore(),core=targetCoreValue();
 if(core>0)coreWeights=new Map(fundDefs.map(f=>[f,Math.max(0,+f.value||0)/core]));
 else coreWeights=new Map(fundDefs.filter(f=>coreWeights.has(f)).map(f=>[f,coreWeights.get(f)]));
 if(refreshInputs){
   document.querySelectorAll('.fund-value').forEach(el=>el.value=Math.round(fundDefs[+el.dataset.i].value));
   document.querySelectorAll('.fund-pct').forEach(el=>el.value=core>0?(100*fundDefs[+el.dataset.i].value/core).toFixed(2):'0.00');
 }
 portfolioTotal.textContent=gbp(actualTotal);
 updateAllocationWarning();
 drawPortfolioPie();
 if(typeof updatePortfolioStatsV21==='function')updatePortfolioStatsV21();
 if(typeof renderDiversificationAnalysis==='function')renderDiversificationAnalysis();
}
equaliseBtn.textContent='Equalise funds';
equaliseBtn.onclick=()=>{
 const core=targetCoreValue();
 fundDefs.forEach(f=>f.value=core/fundDefs.length);
 updateFundDisplay();
};
normaliseBtn.onclick=()=>{
 const currentTotal=totalCore();
 const core=targetCoreValue();
 if(currentTotal<=0||core<=0)return;
 fundDefs.forEach(f=>f.value=f.value/currentTotal*core);
 updateFundDisplay();
};



function addIncomeRow(d={name:'State Pension',amount:12000,basis:'commencement',start:67,end:'',index:2.5}){
 const tr=document.createElement('tr');
 const basis=d.basis||'commencement';
 tr.innerHTML=`<td><input class="inc-name" value="${d.name}"></td>
 <td><input class="inc-amount" type="number" value="${d.amount}"></td>
 <td><select class="inc-basis">
   <option value="commencement"${basis==='commencement'?' selected':''}>Amount at commencement</option>
   <option value="today"${basis==='today'?' selected':''}>Today's money</option>
 </select></td>
 <td><input class="inc-start" type="number" step="0.1" value="${d.start}"></td>
 <td><input class="inc-end" type="number" step="0.1" value="${d.end}"></td>
 <td><input class="inc-index" type="number" step="0.1" value="${d.index}"></td>
 <td><button class="danger small remove-row">Remove</button></td>`;
 tr.querySelector('.remove-row').onclick=()=>tr.remove();document.querySelector('#incomeTable tbody').appendChild(tr);
}
function addExpenseRow(d={name:'New car',amount:25000,start:65,term:1,indexed:false}){
 const tr=document.createElement('tr');
 tr.innerHTML=`<td><input class="exp-name" value="${d.name}"></td><td><input class="exp-amount" type="number" value="${d.amount}"></td><td><input class="exp-start" type="number" step="0.1" value="${d.start}"></td><td><input class="exp-term" type="number" min="1" step="1" value="${d.term}"></td><td><select class="exp-indexed"><option value="no"${!d.indexed?' selected':''}>No</option><option value="yes"${d.indexed?' selected':''}>Yes</option></select></td><td><button class="danger small remove-row">Remove</button></td>`;
 tr.querySelector('.remove-row').onclick=()=>tr.remove();document.querySelector('#expenseTable tbody').appendChild(tr);
}
addIncome.onclick=()=>addIncomeRow({name:'Other income',amount:0,basis:'commencement',start:+currentAge.value,end:'',index:0});
addExpense.onclick=()=>addExpenseRow({name:'Large expenditure',amount:0,start:+currentAge.value+5,term:1,indexed:false});
function incomes(){return [...document.querySelectorAll('#incomeTable tbody tr')].map(tr=>({
 name:tr.querySelector('.inc-name')?.value||'Income',
 amount:+tr.querySelector('.inc-amount').value||0,
 basis:tr.querySelector('.inc-basis').value,
 start:+tr.querySelector('.inc-start').value||0,
 end:tr.querySelector('.inc-end').value===''?Infinity:(+tr.querySelector('.inc-end').value||0),
 index:+tr.querySelector('.inc-index').value||0
}))}
function expenses(){return [...document.querySelectorAll('#expenseTable tbody tr')].map(tr=>({
 name:tr.querySelector('.exp-name')?.value||'Expenditure',
 amount:+tr.querySelector('.exp-amount').value||0,
 start:+tr.querySelector('.exp-start').value||0,
 term:Math.max(1,+tr.querySelector('.exp-term').value||1),
 indexed:tr.querySelector('.exp-indexed').value==='yes'
}))}
function mulberry32(a){return function(){let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
function randn(rng){let u=0,v=0;while(u===0)u=rng();while(v===0)v=rng();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function cholesky(A){const n=A.length,L=Array.from({length:n},()=>Array(n).fill(0));for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=0;for(let k=0;k<j;k++)s+=L[i][k]*L[j][k];L[i][j]=i===j?Math.sqrt(Math.max(A[i][i]-s,1e-12)):(A[i][j]-s)/L[j][j]}return L}

function quantile(arr,q){const a=[...arr].sort((x,y)=>x-y);if(!a.length)return NaN;const p=(a.length-1)*q,b=Math.floor(p),r=p-b;return a[b+1]!==undefined?a[b]+r*(a[b+1]-a[b]):a[b]}
function getInputs(){return{
 currentAge:+currentAge.value,endAge:+endAge.value,objectiveAge:+objectiveAge.value,objectiveTarget:+objectiveTarget.value||0,spending:+annualSpending.value,spendingIndex:spendingIndex.value,
 sims:+simCount.value,seed:+seed.value||1,inflMean:+inflMean.value/100,inflVol:+inflVol.value/100,
 sippTotal:+sippTotal.value||0,cashStart:+cashStart.value||0,cashRate:+cashRate.value/100,trigger:+cashTrigger.value/100,
 reviewFrequency:reviewFrequency.value,badYearRule:badYearRule.value,goodYearRule:goodYearRule.value,
 distributionSurplusPolicy:distributionSurplusPolicy(),saleMethod:saleMethod.value,weakPriorityEnabled:priorityModeEnabled(false),strongPriorityEnabled:priorityModeEnabled(true),
 cashTargetMode:cashTargetMode.value,cashTargetValue:+cashTargetValue.value||0,
 cashRefillEnabled:cashRefillEnabled.checked,
 cashRefillMaxMode:cashRefillMaxMode.value,cashRefillMaxValue:+cashRefillMaxValue.value||0,
 cashFloorMode:cashFloorMode.value,cashFloor:+cashFloor.value||0,
 incomes:incomes(),expenses:expenses(),annuities:annuitySnapshot()
}}

function policyAmount(mode,value,portfolio,core){
 const numeric=Math.max(0,+value||0);
 return mode==='percent'?numeric/100*Math.max(0,mode==='percent'&&core!==undefined?portfolio:portfolio):numeric;
}
function bridgeCashTarget(inp,portfolio){
 return inp.cashTargetMode==='percent'
   ?Math.max(0,inp.cashTargetValue)/100*Math.max(0,portfolio)
   :Math.max(0,inp.cashTargetValue);
}
function bridgeCashFloor(inp,portfolio){
 return inp.cashFloorMode==='percent'
   ?Math.max(0,inp.cashFloor)/100*Math.max(0,portfolio)
   :Math.max(0,inp.cashFloor);
}
function bridgeCashRefillCap(inp,core){
 if(Math.max(0,inp.cashRefillMaxValue)<=0)return Infinity;
 return inp.cashRefillMaxMode==='percent'
   ?Math.max(0,inp.cashRefillMaxValue)/100*Math.max(0,core)
   :Math.max(0,inp.cashRefillMaxValue);
}

function successAge(inp){return inp.expenses.length?Math.min(inp.endAge,Math.max(...inp.expenses.map(e=>e.start+e.term))):inp.endAge}

function withdrawFromCore(funds,amount,method,targetWeights){
 amount=Math.max(0,amount);let taken=0;
 if(amount<=0)return 0;
 if(method==='equal'){
  let remaining=amount,active=funds.map((v,i)=>v>0?i:null).filter(i=>i!==null);
  while(remaining>0.01&&active.length){
   const each=remaining/active.length,newActive=[];
   active.forEach(i=>{const x=Math.min(each,funds[i]);funds[i]-=x;taken+=x;remaining-=x;if(funds[i]>0.01)newActive.push(i)});
   active=newActive;
  }
 }else if(method==='proportional'){
  const total=funds.reduce((a,b)=>a+b,0);if(total<=0)return 0;
  funds.forEach((v,i)=>{const x=Math.min(v,amount*v/total);funds[i]-=x;taken+=x});
 }else{
  let remaining=amount;
  while(remaining>0.01&&funds.reduce((a,b)=>a+b,0)>0.01){
   const total=funds.reduce((a,b)=>a+b,0);
   let best=0,bestOver=-Infinity;
   funds.forEach((v,i)=>{const over=v/total-targetWeights[i];if(over>bestOver&&v>0){bestOver=over;best=i}});
   const x=Math.min(remaining,funds[best]);funds[best]-=x;taken+=x;remaining-=x;
  }
 }
 return taken;
}

// Numbered sale tiers are exhausted in order; tied holdings share sales by current value.
function withdrawByPriority(funds,amount,groups){
 let remaining=Math.max(0,amount),taken=0;
 for(const indexes of groups){
   if(remaining<=0)break;
   const available=indexes.reduce((sum,i)=>sum+Math.max(0,funds[i]),0);
   if(available<=0)continue;
   const request=Math.min(remaining,available);
   for(const i of indexes){
     const sell=Math.min(Math.max(0,funds[i]),request*Math.max(0,funds[i])/available);
     funds[i]-=sell;taken+=sell;
   }
   remaining=Math.max(0,remaining-request);
 }
 return taken;
}
function withdrawForMarketYear(funds,amount,inp,weights,isGood,groups=null){
 const enabled=isGood?inp.strongPriorityEnabled:inp.weakPriorityEnabled;
 return enabled?withdrawByPriority(funds,amount,groups||salePriorityGroups(isGood)):withdrawFromCore(funds,amount,inp.saleMethod,weights);
}

function withdrawFromDefensiveReserve(funds,amount){
 amount=Math.max(0,amount);let taken=0;
 const indexes=fundDefs.map((f,i)=>f.defensiveReserve?i:null).filter(i=>i!==null&&funds[i]>0);
 const available=indexes.reduce((sum,i)=>sum+Math.max(0,funds[i]),0);
 const requested=Math.min(amount,available);
 if(available>0)indexes.forEach(i=>{
   const share=Math.min(funds[i],requested*funds[i]/available);
   funds[i]-=share;taken+=share;
 });
 return taken;
}

// The same monthly calendar and funding engine drives Monte Carlo and both Roadmap modes.
// Month 0 begins at the entered age; income ends on reaching its end age.
// Financed capital expenditures are paid in annual instalments after commencement.
function retirementMonthBudget(inp,month,inflation,incomeFactors,override=null){
 const age=inp.currentAge+month/12;
 let normal=Math.max(0,inp.spending/12)*(inp.spendingIndex==='inflation'?inflation:1);
 const incomes=inp.incomes.map((x,i)=>{
  if(age+1e-8<x.start||age>=x.end-1e-8)return 0;
  if(incomeFactors[i]===null)incomeFactors[i]=inflation;
  const amount=x.basis==='today'?x.amount*incomeFactors[i]:x.amount;
  return Math.max(0,amount*Math.pow(1+x.index/100,Math.max(0,age-x.start))/12);
 });
 const expenses=inp.expenses.map(e=>{
  const start=Math.round((e.start-inp.currentAge)*12),term=Math.max(12,Math.round(e.term*12)),elapsed=month-start;
  return elapsed>=0&&elapsed<term&&elapsed%12===0?Math.max(0,e.amount)*Math.min(12,term-elapsed)/term*(e.indexed?inflation:1):0;
 });
 if(override){
  normal=override.spending/12;
  if(month<12){
   // Actual annual review overrides planned totals. A separately named actual-income
   // column is supplied by the live-review caller rather than inventing a source split.
   return {normal,incomes:[override.income/12],expenses:month===0?[override.large]:[],cost:normal+(month===0?override.large:0),income:override.income/12};
  }
 }
 const large=expenses.reduce((a,b)=>a+b,0),income=incomes.reduce((a,b)=>a+b,0);
 return {normal,incomes,expenses,cost:normal+large,income};
}
function retirementSum(xs){return xs.reduce((a,b)=>a+b,0)}
function retirementReviewBudget(inp,isGood,priorReturn,priorCore){
 return !isGood?0:inp.goodYearRule==='trigger_amount'?Math.max(0,inp.trigger*priorCore):inp.goodYearRule==='actual_gain'?Math.max(0,priorReturn*priorCore):Infinity;
}
function retirementDraw(state,need,inp,weights,isGood,groups,sales=null){
 let remaining=Math.max(0,need),fromCore=0,fromCash=0;
 const takeCore=(amount,defensive=false)=>{
  const before=sales?state.funds.slice():null;
  const taken=defensive?withdrawFromDefensiveReserve(state.funds,amount):withdrawForMarketYear(state.funds,amount,inp,weights,isGood,groups);
  if(sales)before.forEach((v,i)=>sales[i]+=v-state.funds[i]);
  fromCore+=taken;remaining=Math.max(0,remaining-taken);return taken;
 };
 const takeCash=floor=>{
  const taken=Math.min(remaining,Math.max(0,state.cash-floor));
  state.cash-=taken;fromCash+=taken;remaining=Math.max(0,remaining-taken);
 };
 if(remaining>0){
  if(isGood){
   state.budget=Math.max(0,state.budget-takeCore(Math.min(remaining,state.budget)));
   takeCash(bridgeCashFloor(inp,retirementSum(state.funds)+state.cash));
   if(remaining>0){const extra=takeCore(remaining);state.budget=Math.max(0,state.budget-extra);}
  }else if(inp.badYearRule==='core_first'){
   takeCore(remaining);takeCash(0);
  }else{
   takeCash(0);
   if(remaining>0&&inp.badYearRule==='cash_defensive'&&!inp.weakPriorityEnabled)takeCore(remaining,true);
   if(remaining>0)takeCore(remaining);
  }
 }
 return {fromCore,fromCash,unfunded:remaining,total:fromCore+fromCash};
}
function retirementRefill(state,inp,weights,isGood,groups,sales=null){
 if(!isGood||!inp.cashRefillEnabled)return 0;
 const core=retirementSum(state.funds);
 const request=Math.min(Math.max(0,bridgeCashTarget(inp,core+state.cash)-state.cash),bridgeCashRefillCap(inp,core),state.budget);
 if(request<=0)return 0;
 const before=sales?state.funds.slice():null;
 const moved=withdrawForMarketYear(state.funds,request,inp,weights,true,groups);
 state.cash+=moved;state.budget=Math.max(0,state.budget-moved);
 if(sales)before.forEach((v,i)=>sales[i]+=v-state.funds[i]);
 return moved;
}
function retirementContext(inp,weights){
 const n=fundDefs.length,distributions=fundDefs.map(distributionSettings);
 const ctx={inp,weights,n,distributions,annuities:compileAnnuities(inp.annuities,inp.currentAge),track:distributions.some(d=>d.enabled&&d.yield>0),
  L:cholesky(buildCorrelationMatrix()),hasVol:fundDefs.some(f=>(+f.vol||0)>0),
  monthlyMeans:fundDefs.map(f=>((+f.ret||0)/100-.5*Math.pow(Math.max(0,+f.vol||0)/100,2))/12),
  monthlyVols:fundDefs.map(f=>Math.max(0,+f.vol||0)/100/Math.sqrt(12)),
  weakGroups:inp.weakPriorityEnabled?salePriorityGroups(false):null,strongGroups:inp.strongPriorityEnabled?salePriorityGroups(true):null,
  months:Math.max(1,Math.round((inp.endAge-inp.currentAge)*12)),cashGrowth:Math.pow(1+inp.cashRate,1/12),forecastRates:[]};
 // Project amounts per unit of each paying fund once per retirement year.
 // Payout estimates are linear in opening holdings, so this avoids repeating
 // a twelve-month forecast for every Monte Carlo path and optimiser candidate.
 if(ctx.track&&inp.reviewFrequency!=='monthly'){
  for(let m=0;m<ctx.months;m+=12){
   const unit=Array(n).fill(1),rates=[];
   for(let k=0;k<Math.min(12,ctx.months-m);k++){
    rates.push(unit.map((v,i)=>{
     const gross=v*Math.exp(ctx.monthlyMeans[i]),paid=distributionPayout(distributions[i],v,gross,0,inp.currentAge+(m+k)/12,m+k+1);
     unit[i]=gross-paid;return paid;
    }));
   }
   ctx.forecastRates[m/12]=rates;
  }
 }
 return ctx;
}
// Size a single year-start transfer using the known budget, not the realised future
// market path. Estimate payouts conservatively on holdings after funding the whole
// gross gap and any strong-year refill; a later sale cannot create forecast income.
// The peak cumulative monthly deficit ensures a late quarterly/annual payout is
// never counted as money available for an earlier bill.
function retirementPrefund(ctx,state,month,count,inflation,incomeFactors,spendingPot,isGood,groups,override=null,annState=[]){
 const {inp,weights,track}=ctx;
 const factors=incomeFactors.slice(),needs=[],budgets=[],maturities=[];
 let gross=0;
 let forecastStates=annState.map(s=>({...s}));
 for(let k=0;k<count;k++){
  const base=retirementMonthBudget(inp,month+k,inflation,factors,override);budgets.push(base);
  const at=month+k;
  if(ctx.annuities.length)forecastStates=forecastAnnuityStates(ctx,forecastStates,at,inflation);
  const b=override?base:annuityBudget(base,ctx,forecastStates,at,inflation);
  const need=Math.max(0,b.cost-b.income);needs.push(need);gross+=need;
  // A known maturity only offsets later bills, not earlier spending. Do not
  // anticipate the proceeds of a purchase not yet funded or an indexed amount.
  maturities.push(k===0||!ctx.annuities.length?0:ctx.annuities.reduce((sum,a,i)=>sum+(a.maturityMonth===at&&forecastStates[i].status==='active'&&a.maturityBasis==='nominal'?annuityMaturityCapital(a):0),0));
 }
 let paidForecast=0,peak=gross;
 if((track||maturities.some(v=>v>0))&&gross>0){
  const trial={funds:state.funds.slice(),cash:state.cash,budget:state.budget};
  const full=retirementDraw(trial,Math.max(0,gross-spendingPot),inp,weights,isGood,groups);
  if(full.unfunded<=.01)retirementRefill(trial,inp,weights,isGood,groups);
  let cumulative=0;peak=0;
  const rates=ctx.forecastRates[Math.floor(month/12)];
  for(let k=0;k<count;k++){
   const paid=track?rates[k].reduce((sum,rate,i)=>sum+rate*trial.funds[i],0):0;
   paidForecast+=paid;cumulative+=needs[k]-paid-maturities[k];peak=Math.max(peak,cumulative);
  }
 }
 return {requested:Math.max(0,peak-spendingPot),forecastPayout:paidForecast,forecastNeed:gross,forecastOffset:ctx.annuities.length?Math.min(paidForecast,Math.max(0,gross-peak)):Math.max(0,gross-peak),forecastMaturityOffset:Math.max(0,gross-peak-paidForecast),openingSpendingPot:spendingPot,budgets,incomeFactors:factors};
}
function retirementPath(ctx,rng,openingFunds,openingCash,{median=false,trace=false,onMonth=null,priorReturn=0,priorCore=null,initialInflation=1,incomeFactors=null,override=null,openingSpendingPot=0,annuityAnchored=false,onStart=null}={}){
 const {inp,weights,n,track,distributions,L,monthlyMeans,monthlyVols,hasVol,months,cashGrowth,weakGroups,strongGroups}=ctx;
 const annual=inp.reviewFrequency!=='monthly';
 const state={funds:openingFunds.slice(),cash:openingCash,budget:0};
 const ledger=track?createDistributionLedger(n):null;
 incomeFactors=incomeFactors?incomeFactors.slice():inp.incomes.map(()=>null);
 let spendingPot=Math.max(0,openingSpendingPot),inflation=initialInflation,yearInflation=inflation,arrears=0;
 let reviewStartCore=priorCore??retirementSum(state.funds),reviewFactor=1+priorReturn,isGood=false,groups=null;
 const rollingFactors=[],rollingStarts=[];
 // An actual annual review has only the previous annual return, not twelve monthly observations.
 // Use it for the first monthly decision; subsequent rolling history uses simulated months.
 let firstPayouts=0,firstNeed=0,firstCovered=0,rows=[],row=null,yearBudgets=null;
 const annState=initialAnnuityState(ctx,initialInflation,annuityAnchored);
 let annuityFirstYear=0,annuityMaturityReceived=0,annuityFailures=0;
 const initialAnnuityEvents=annuityAnchored?{maturity:0,purchase:0,purchaseCash:0,purchaseCore:0,failed:0,events:[]}:processAnnuityBoundary(ctx,annState,0,state,inflation);
 annuityMaturityReceived+=initialAnnuityEvents.maturity;annuityFailures+=initialAnnuityEvents.failed;
 if(onStart)onStart(retirementSum(state.funds)+state.cash,annuityFailures);
 const cashFlow=(need,surplus)=>{
  if(track)return routeDistributionIncome(ledger,need,surplus,arrears);
  const arrearsPaid=Math.min(surplus,arrears);
  return {used:0,shortfall:need,cashSurplus:surplus-arrearsPaid,arrears:arrears-arrearsPaid,arrearsFromDistributions:0};
 };
 for(let m=0;m<months;m++){
  const age=inp.currentAge+m/12,yearStart=m%12===0,yearEnd=m%12===11||m===months-1;
  if(yearStart){
   yearInflation=inflation;
   if(trace){
    const core=retirementSum(state.funds);
    row={age,monthly:!annual,staged:track,normal:0,large:0,totalSpend:0,income:0,withdrawal:0,openingCash:state.cash,openingCore:core,openingPortfolio:core+state.cash,openingUnfunded:arrears,
      openingSpendingPot:spendingPot,fromCash:0,fromCore:0,cashRefill:0,totalCoreSale:0,plannedCash:0,plannedCore:0,topupCash:0,topupCore:0,forecastPayout:0,forecastOffset:0,forecastNeed:0,requested:0,
      fundedCash:state.cash,fundedCore:core,fundedPortfolio:core+state.cash,coreBeforeReturn:core,
      cashTarget:0,cashFloor:0,sales:Array(n).fill(0),plannedSales:Array(n).fill(0),topupSales:Array(n).fill(0),unfunded:0,surplus:0,annualGain:0,cashInterest:0,distributions:0,distributionsUsed:0,distributionArrears:0,months:[],returnFactor:1,yearInflation,refillAfter:state.cash,reviewCount:0,strongMonths:0,annuityIncome:0,annuityMaturity:0,annuityMaturityArrears:0,annuityPurchase:0,annuityPurchaseCash:0,annuityPurchaseCore:0,annuityFailures:0,annuityEvents:m===0?initialAnnuityEvents.events.slice():[]};
   }
  }
  if(annual?yearStart:true){
   const lastReturn=(annual?reviewFactor:m===0&&priorCore!==null?1+priorReturn:rollingFactors.reduce((a,b)=>a*b,1))-1;
   const base=annual?reviewStartCore:m===0&&priorCore!==null?priorCore:(rollingStarts[0]??retirementSum(state.funds));
   isGood=lastReturn>inp.trigger;groups=isGood?strongGroups:weakGroups;
   state.budget=retirementReviewBudget(inp,isGood,lastReturn,base);
   if(trace){row.reviewCount++;if(isGood)row.strongMonths++;if(yearStart){row.priorReturn=lastReturn;row.priorGain=Math.max(0,lastReturn*base);row.isGood=isGood;row.cashFloor=bridgeCashFloor(inp,row.openingPortfolio);row.cashTarget=bridgeCashTarget(inp,row.openingPortfolio)}}
   let refill=0;
   if(annual){
    const forecast=retirementPrefund(ctx,state,m,Math.min(12,months-m),yearInflation,incomeFactors,spendingPot,isGood,groups,m<12?override:null,annState);
    yearBudgets=forecast.budgets;incomeFactors=forecast.incomeFactors;
    const planned=retirementDraw(state,forecast.requested,inp,weights,isGood,groups,row?.sales||null);
    spendingPot+=planned.total;
    if(trace){
     const snapshot=row.sales.slice();row.plannedCash=planned.fromCash;row.plannedCore=planned.fromCore;
     row.fromCash+=planned.fromCash;row.fromCore+=planned.fromCore;row.requested=forecast.requested;row.forecastPayout=forecast.forecastPayout;row.forecastOffset=forecast.forecastOffset;row.forecastNeed=forecast.forecastNeed;row.forecastMaturityOffset=forecast.forecastMaturityOffset;
     row.plannedSales=snapshot;
    }
    // Annual prefunding has first call on the permitted sales; refill only afterwards.
    if(trace)row.cashTarget=bridgeCashTarget(inp,retirementSum(state.funds)+state.cash);
    if(planned.unfunded<=.01)refill=retirementRefill(state,inp,weights,isGood,groups,row?.sales||null);
    if(trace){row.plannedSales=row.sales.slice();row.refillAfter=state.cash;}
   }else{
    refill=retirementRefill(state,inp,weights,isGood,groups,row?.sales||null);
    if(trace)row.refillAfter=state.cash;
   }
   if(trace){row.cashRefill+=refill;if(yearStart&&annual){row.fundedCash=state.cash;row.fundedFunds=state.funds.slice();row.fundedCore=retirementSum(state.funds);row.fundedPortfolio=row.fundedCash+row.fundedCore;row.coreBeforeReturn=row.fundedCore;}else if(yearStart)row.coreBeforeReturn=retirementSum(state.funds);}
   reviewStartCore=retirementSum(state.funds);reviewFactor=1;
  }
  const cz=Array(n).fill(0);
  if(!median&&hasVol){
   const z=Array.from({length:n},()=>randn(rng));
   for(let i=0;i<n;i++)for(let k=0;k<=i;k++)cz[i]+=L[i][k]*z[k];
  }
  const before=retirementSum(state.funds);let paid=0,marketGain=0;
  for(let i=0;i<n;i++){
   const opening=state.funds[i],gross=opening*Math.exp(monthlyMeans[i]+monthlyVols[i]*cz[i]);
   const payout=track?distributionPayout(distributions[i],opening,gross,cz[i],age,m+1):0;
   state.funds[i]=gross-payout;paid+=payout;marketGain+=gross-opening;
   if(payout>0)recordDistribution(ledger,i,payout);
  }
  const factor=before>0?(retirementSum(state.funds)+paid)/before:1;reviewFactor*=factor;
  if(!annual){rollingFactors.push(factor);rollingStarts.push(before);if(rollingFactors.length>12){rollingFactors.shift();rollingStarts.shift()}}
  const interest=state.cash*(cashGrowth-1);state.cash+=interest;
  const openingMonthInflation=inflation;
  const annualInflation=clamp(inp.inflMean+(!median&&inp.inflVol>0?inp.inflVol*randn(rng):0),-.02,.15);
  inflation*=Math.pow(1+annualInflation,1/12);
  // Annual spending is fixed for the year at the review; monthly mode adjusts
  // monthly. Today-basis income in annual mode is valued at the year review;
  // in monthly mode it is valued at commencement.
  const base=annual?yearBudgets[m%12]:retirementMonthBudget(inp,m,inflation,incomeFactors,m<12?override:null);
  const b=m<12&&override?base:annuityBudget(base,ctx,annState,m,openingMonthInflation);
  if(m<12)annuityFirstYear+=b.annuityIncome||0;
  const grossNeed=Math.max(0,b.cost-b.income),routed=cashFlow(grossNeed,Math.max(0,b.income-b.cost));
  arrears=routed.arrears;state.cash+=routed.cashSurplus;
  let need=routed.shortfall,potUsed=0;
  if(annual){
   potUsed=Math.min(need,spendingPot);spendingPot-=potUsed;need-=potUsed;
  }
  const beforeSales=trace&&annual?row.sales.slice():null;
  const draw=retirementDraw(state,need,inp,weights,isGood,groups,row?.sales||null);
  if(draw.unfunded>.01)arrears+=draw.unfunded;
  if(m<12&&track){firstPayouts+=paid;firstNeed+=grossNeed;firstCovered+=routed.used;}
  if(trace){
   const otherUsed=Math.min(b.income,b.cost);
   row.normal+=b.normal;row.large+=retirementSum(b.expenses);row.totalSpend+=b.cost;row.income+=b.income;row.annuityIncome+=b.annuityIncome||0;
   row.withdrawal+=draw.total;row.fromCash+=draw.fromCash;row.fromCore+=draw.fromCore;
   if(annual){row.topupCash+=draw.fromCash;row.topupCore+=draw.fromCore;beforeSales.forEach((v,i)=>row.topupSales[i]+=row.sales[i]-v);}
   row.unfunded+=draw.unfunded;row.surplus+=routed.cashSurplus;row.annualGain+=marketGain;row.cashInterest+=interest;
   row.distributions+=paid;row.distributionsUsed+=routed.used;row.distributionArrears+=routed.arrearsFromDistributions;row.returnFactor*=factor;
   row.months.push({month:m%12+1,normal:b.normal,expenses:b.expenses,incomes:b.incomes.map(x=>b.income>0?x*otherUsed/b.income:0),incomeReceived:b.incomes,cost:b.cost,paid,used:routed.used,potUsed,fromCash:draw.fromCash,fromCore:draw.fromCore,unfunded:draw.unfunded,available:ledger?.total||0,spendingPot,good:isGood,funded:b.cost-draw.unfunded});
  }
  if(track&&yearEnd){
   const settled=settleDistributionIncome(ledger,state.funds,inp.distributionSurplusPolicy);
   state.cash+=settled.bridge;
   if(trace){row.distributionBridge=settled.bridge;row.distributionReinvested=settled.reinvested}
  }
  // The annual spending cash has already left the investment portfolio; unused
  // amounts carry into next year's spending budget without interest or reinvestment.
  if(ctx.annuities.length){const annEvent=processAnnuityBoundary(ctx,annState,m+1,state,inflation,arrears);arrears-=annEvent.maturityArrears;
  annuityMaturityReceived+=annEvent.maturity;annuityFailures+=annEvent.failed;
  if(trace){row.annuityMaturity+=annEvent.maturity;row.annuityMaturityArrears+=annEvent.maturityArrears;row.annuityPurchase+=annEvent.purchase;row.annuityPurchaseCash+=annEvent.purchaseCash;row.annuityPurchaseCore+=annEvent.purchaseCore;row.annuityFailures+=annEvent.failed;row.annuityEvents.push(...annEvent.events);}}
  const total=retirementSum(state.funds)+state.cash+(ledger?.total||0),planBalance=total-arrears;
  if(onMonth)onMonth(m+1,planBalance,draw.unfunded,total,spendingPot,annuityFailures);
  if(trace&&yearEnd){
   row.distributionBridge??=0;row.distributionReinvested??=0;
   row.closingCash=state.cash;row.closingCore=retirementSum(state.funds);row.closingPortfolio=row.closingCash+row.closingCore;row.cumulativeUnfunded=arrears;row.planBalance=planBalance;
   row.closingSpendingPot=spendingPot;row.annuityOutstanding=annuityOutstanding(ctx,annState,inflation);row.annualReturn=row.returnFactor-1;row.portfolioReturn=row.annualReturn;row.inflationRate=inflation/row.yearInflation-1;
   row.totalCoreSale=row.fromCore+row.cashRefill;row.withdrawal=row.fromCash+row.fromCore;row.mode=median?'median':'example';
   rows.push(row);row=null;
  }
 }
 return {final:retirementSum(state.funds)+state.cash-arrears,finalCash:state.cash,spendingPot,rows,funds:state.funds,firstPayouts,firstNeed,firstCovered,arrears,annuityFirstYear,annuityMaturityReceived,annuityOutstanding:annuityOutstanding(ctx,annState,inflation),annuityIncomeAtEnd:annuityAnnualisedIncome(ctx,annState,months,inflation),annuityFailures};
}
function runSimulation(allocation=null,simsOverride=null,seedOffset=0,collectPaths=true,cashOverride=null){
 const inp=getInputs(),startingCore=targetCoreValue(),weights=allocation||fundDefs.map(f=>startingCore>0?f.value/startingCore:1/fundDefs.length),sims=simsOverride||inp.sims;
 const ctx=retirementContext(inp,weights),{months,track}=ctx,sAge=successAge(inp),sMonth=Math.max(0,Math.min(months,Math.round((sAge-inp.currentAge)*12)));
 const rng=mulberry32((inp.seed+seedOffset)>>>0),cash0=cashOverride===null?inp.cashStart:cashOverride,core0=Math.max(0,startingInvestablePot(inp)-cash0),opening=weights.map(w=>core0*w);
 const objectiveMonth=Math.max(0,Math.min(months,Math.round((inp.objectiveAge-inp.currentAge)*12)));
 let firstYearDistributions=[],firstYearCoverage=[],success=0,survive=0,objectiveMet=0,objectiveValues=[],finals=[],finalCash=[],annuityFirst=[],annuityMaturity=[],annuityRemaining=[],annuityEndIncome=[],annuityFunded=0,snapshots=collectPaths?Array.from({length:months+1},()=>[]):null,snapEvery=Math.max(1,Math.floor(sims/1000));
 for(let s=0;s<sims;s++){
  let aliveSuccess=true,aliveEnd=true;
  const record=collectPaths&&s%snapEvery===0;
  if(record)snapshots[0].push(core0+cash0);
  if(objectiveMonth===0){objectiveValues.push(core0+cash0);if(core0+cash0>=inp.objectiveTarget)objectiveMet++}
  const path=retirementPath(ctx,rng,opening,cash0,{onMonth:(m,balance,unfunded,total,spendingPot,annuityFailures)=>{
   if(m===objectiveMonth){objectiveValues.push(balance);if(balance>=inp.objectiveTarget&&!annuityFailures)objectiveMet++}
   if(unfunded>.01||annuityFailures||(!ctx.annuities.length&&total<=0&&spendingPot<=0)){if(m<=sMonth)aliveSuccess=false;aliveEnd=false}
   if(record)snapshots[m].push(balance);
  }});
  if(track){firstYearDistributions.push(path.firstPayouts);firstYearCoverage.push(path.firstNeed>0?path.firstCovered/path.firstNeed:0)}
  if(ctx.annuities.length){annuityFirst.push(path.annuityFirstYear);annuityMaturity.push(path.annuityMaturityReceived);annuityRemaining.push(path.annuityOutstanding);annuityEndIncome.push(path.annuityIncomeAtEnd);if(!path.annuityFailures)annuityFunded++;}
  if(aliveSuccess)success++;if(aliveEnd)survive++;finals.push(path.final);finalCash.push(Math.max(0,path.finalCash));
 }
 return {success:success/sims,survive:survive/sims,objectiveMet:objectiveMet/sims,objectiveMedian:quantile(objectiveValues,.5),
  objectiveP10:quantile(objectiveValues,.1),objectiveP90:quantile(objectiveValues,.9),objectiveTarget:inp.objectiveTarget,objectiveAge:inp.objectiveAge,
  p10:quantile(finals,.1),median:quantile(finals,.5),p90:quantile(finals,.9),medianCash:quantile(finalCash,.5),
  distributionFirstYear:track?quantile(firstYearDistributions,.5):null,distributionCoverage:track?quantile(firstYearCoverage,.5):null,annuityFirstYear:ctx.annuities.length?quantile(annuityFirst,.5):null,annuityMaturityReceived:ctx.annuities.length?quantile(annuityMaturity,.5):null,annuityOutstanding:ctx.annuities.length?quantile(annuityRemaining,.5):null,annuityEndIncome:ctx.annuities.length?quantile(annuityEndIncome,.5):null,annuityPurchaseSuccess:ctx.annuities.length?annuityFunded/sims:null,snapshots,months,currentAge:inp.currentAge,endAge:inp.endAge,weights,objectiveMonth};
}

function compactGBP(value){
 const abs=Math.abs(value);
 if(abs>=1000000)return `${value<0?'-':''}£${(abs/1000000).toFixed(abs>=10000000?1:2)}m`;
 if(abs>=1000)return `${value<0?'-':''}£${Math.round(abs/1000)}k`;
 return gbp(value);
}

function renderSimulationCanvas(canvas,res,hoverMonth=null){
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
 ctx.clearRect(0,0,W,H);ctx.fillStyle='#0d0f13';ctx.fillRect(0,0,W,H);

 const step=Math.max(1,Math.floor(res.months/120)),pts=[];
 for(let m=0;m<=res.months;m+=step){
   const a=res.snapshots[m]||[0];
   pts.push({m,p10:quantile(a,.1),p50:quantile(a,.5),p90:quantile(a,.9)});
 }
 const exactObjectiveMonth=res.objectiveMonth??Math.max(0,Math.min(res.months,Math.round((res.objectiveAge-res.currentAge)*12)));
 const exactObjectivePoint={m:exactObjectiveMonth,p10:res.objectiveP10,p50:res.objectiveMedian,p90:res.objectiveP90};
 const existingObjectiveIndex=pts.findIndex(p=>p.m===exactObjectiveMonth);
 if(existingObjectiveIndex>=0)pts[existingObjectiveIndex]=exactObjectivePoint;
 else pts.push(exactObjectivePoint);
 pts.sort((a,b)=>a.m-b.m);
 if(!pts.length)return;

 const target=Math.max(0,res.objectiveTarget||0);
 const rawMax=Math.max(...pts.map(p=>p.p90),target,1);
 const rawMin=Math.min(...pts.map(p=>p.p10),0);
 const padRange=Math.max(1,rawMax-rawMin);
 const ymax=rawMax+padRange*.08;
 const ymin=rawMin-padRange*.08;
 const expanded=canvas.id==='expandedChart';
 const Lm=expanded?96:84,Rm=expanded?130:96,Tm=expanded?34:24,Bm=expanded?58:44;
 const axisFont=expanded?'600 18px Inter, system-ui':'600 14px Inter, system-ui';
 const valueFont=expanded?'600 18px Inter, system-ui':'600 13px Inter, system-ui';

 ctx.strokeStyle='#252b34';ctx.lineWidth=1;ctx.font=axisFont;ctx.fillStyle='#aeb6c1';
 for(let i=0;i<=5;i++){
   const yy=Tm+(H-Tm-Bm)*i/5;
   ctx.beginPath();ctx.moveTo(Lm,yy);ctx.lineTo(W-Rm,yy);ctx.stroke();
   const tickValue=ymax-(ymax-ymin)*i/5;
   ctx.fillText(compactGBP(tickValue),8,yy+5);
 }

 const x=m=>Lm+(W-Lm-Rm)*m/Math.max(res.months,1);
 const y=v=>Tm+(H-Tm-Bm)*(ymax-v)/(ymax-ymin);

 const zeroY=y(0);
 ctx.save();ctx.strokeStyle='rgba(190,93,101,.72)';ctx.lineWidth=1.5;ctx.setLineDash([6,5]);
 ctx.beginPath();ctx.moveTo(Lm,zeroY);ctx.lineTo(W-Rm,zeroY);ctx.stroke();ctx.restore();

 [['p90','#8f99aa'],['p50','#5f91df'],['p10','#a75e65']].forEach(([k,col])=>{
   ctx.lineWidth=k==='p50'?(expanded?4:3):(expanded?3:2);
   for(let i=1;i<pts.length;i++){
     const a=pts[i-1],b=pts[i];
     const negative=a[k]<0||b[k]<0;
     ctx.strokeStyle=negative?'#d45f68':col;
     ctx.beginPath();ctx.moveTo(x(a.m),y(a[k]));ctx.lineTo(x(b.m),y(b[k]));ctx.stroke();
   }
 });

 const ageStep=expanded?1:5;
 for(let age=Math.ceil(res.currentAge/ageStep)*ageStep;age<=res.endAge;age+=ageStep){
   if(!expanded && age%5!==0)continue;
   const xx=x((age-res.currentAge)*12);
   ctx.fillStyle='#aeb6c1';ctx.font=axisFont;
   ctx.fillText(age.toString(),xx-(expanded?10:8),H-(expanded?20:14));
 }

 // Permanent objective crosshair.
 const objectiveMonth=Math.max(0,Math.min(res.months,Math.round((res.objectiveAge-res.currentAge)*12)));
 const objectiveX=x(objectiveMonth),targetY=y(target);
 ctx.save();ctx.setLineDash([5,5]);ctx.strokeStyle='rgba(176,149,103,.7)';ctx.lineWidth=1;
 ctx.beginPath();ctx.moveTo(objectiveX,Tm);ctx.lineTo(objectiveX,H-Bm);ctx.stroke();
 ctx.beginPath();ctx.moveTo(Lm,targetY);ctx.lineTo(W-Rm,targetY);ctx.stroke();ctx.restore();

 // Hover/pinned inspection line, snapped to whole years.
 const inspectMonth=hoverMonth===null?objectiveMonth:Math.max(0,Math.min(res.months,Math.round(hoverMonth/12)*12));
 const inspectAge=res.currentAge+inspectMonth/12;
 const inspectX=x(inspectMonth);
 const point=pts.reduce((best,p)=>Math.abs(p.m-inspectMonth)<Math.abs(best.m-inspectMonth)?p:best,pts[0]);

 if(inspectMonth!==objectiveMonth){
   ctx.save();ctx.setLineDash([3,5]);ctx.strokeStyle='rgba(167,176,190,.45)';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(inspectX,Tm);ctx.lineTo(inspectX,H-Bm);ctx.stroke();ctx.restore();
 }

 ctx.font=valueFont;
 ctx.fillStyle='rgba(210,216,225,.72)';
 ctx.fillText(`Age ${Number.isInteger(inspectAge)?inspectAge:inspectAge.toFixed(1)}`,Math.min(inspectX+7,W-Rm-60),Tm+18);

 const vals=[
   {key:'p90',colour:'#8f99aa'},
   {key:'p50',colour:'#5f91df'},
   {key:'p10',colour:'#a75e65'}
 ];
 vals.forEach((item,idx)=>{
   const val=point[item.key],yy=y(val);
   ctx.fillStyle=item.colour;ctx.beginPath();ctx.arc(inspectX,yy,expanded?6:4,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='rgba(226,231,238,.78)';
   const label=compactGBP(val);
   const labelY=Math.max(Tm+18,Math.min(H-Bm-5,yy+(idx-1)*(expanded?24:18)));
   ctx.fillText(label,Math.min(inspectX+(expanded?12:8),W-Rm+8),labelY);
 });
}

function attachInteractiveChart(canvas,resProvider){
 let pinnedMonth=null;
 const redraw=month=>renderSimulationCanvas(canvas,resProvider(),month===undefined?pinnedMonth:month);
 const getMonth=event=>{
   const rect=canvas.getBoundingClientRect();
   const clientX=event.touches?.[0]?.clientX??event.clientX;
   const scaleX=canvas.width/rect.width;
   const xpx=(clientX-rect.left)*scaleX;
   const expanded=canvas.id==='expandedChart';
   const Lm=expanded?96:84,Rm=expanded?130:96;
   const res=resProvider();
   return (xpx-Lm)/(canvas.width-Lm-Rm)*res.months;
 };
 canvas.onmousemove=e=>{if(pinnedMonth===null)redraw(getMonth(e))};
 canvas.onmouseleave=()=>{if(pinnedMonth===null)redraw(null)};
 canvas.onclick=e=>{pinnedMonth=Math.max(0,Math.min(resProvider().months,Math.round(getMonth(e)/12)*12));redraw(pinnedMonth)};
 canvas.ontouchmove=e=>{e.preventDefault();redraw(getMonth(e))};
 canvas.ontouchend=e=>{
   const touch=e.changedTouches?.[0];
   if(!touch)return;
   const fake={clientX:touch.clientX};
   pinnedMonth=Math.max(0,Math.min(resProvider().months,Math.round(getMonth(fake)/12)*12));
   redraw(pinnedMonth);
 };
 canvas.dataset.interactive='1';
}

function drawChart(res){
 chart._retireLabResult=res;
 renderSimulationCanvas(chart,res,null);
 if(!chart.dataset.interactive)attachInteractiveChart(chart,()=>chart._retireLabResult);
}
function setMetricClass(el,p){el.className='value '+(p>=.85?'good':p>=.65?'warn':'bad')}
function allocationIsValid(){
 return Math.abs(allocationSum()-100)<0.05;
}


function setRunFeedbackState(state,message){
 document.querySelectorAll('.run-feedback').forEach(el=>{
   el.classList.remove('running','complete','error');
   if(state)el.classList.add(state);
   const status=el.querySelector('.run-status');
   if(status)status.textContent=message;
 });
 document.querySelectorAll('.view-results-btn').forEach(btn=>{
   const ready=state==='complete';
   btn.disabled=!ready;
   btn.classList.toggle('results-ready',ready);
 });
}

function renderDistributionResults(r){
 const host=document.getElementById('distributionResults');
 if(!host)return;
 host.classList.toggle('hidden',r.distributionFirstYear==null);
 document.getElementById('distributionYearOne').textContent=gbp(r.distributionFirstYear);
 document.getElementById('distributionCoverage').textContent=r.distributionCoverage==null?'—':pct(r.distributionCoverage);
}
runBtn.onclick=()=>{
 if(!validateAnnuitiesForRun())return;
 if(totalCore()<=0&&!annuityContracts.length){alert('Enter a CORE portfolio value first.');return}
 if(!allocationIsValid()){alert(`Fund allocations currently total ${allocationSum().toFixed(2)}%. Please make them add to 100% before running the simulation.`);return}
 runBtn.disabled=true;runBtn.textContent='Running…';setRunFeedbackState('running','Running Monte Carlo…');
 setTimeout(()=>{
   const r=runSimulation();
   objectiveProb.textContent=pct(r.objectiveMet);
   objectiveGap.textContent=gbp(r.objectiveMedian-r.objectiveTarget);
   setMetricClass(objectiveProb,r.objectiveMet);
   successProb.textContent=pct(r.success);
   survivalProb.textContent=pct(r.survive);
   setMetricClass(successProb,r.success);
   setMetricClass(survivalProb,r.survive);
   p10.textContent=gbp(r.p10);
   median.textContent=gbp(r.median);
   p90.textContent=gbp(r.p90);
   medianCash.textContent=gbp(r.medianCash);
   renderDistributionResults(r);
   renderAnnuityResults(r);
   drawChart(r);
   const objectiveChartValues=r.snapshots?.[r.objectiveMonth]||[];
   const sampledObjectiveMedian=objectiveChartValues.length?quantile(objectiveChartValues,.5):r.objectiveMedian;
   if(Math.abs((r.objectiveMedian-r.objectiveTarget)-(+String(objectiveGap.textContent).replace(/[^0-9.-]/g,'')||0))>2){
     console.warn('RetireLab validation: objective gap display did not reconcile.');
   }
   if(Math.abs(sampledObjectiveMedian-r.objectiveMedian)>Math.max(100,r.objectiveMedian*.02)){
     console.info('RetireLab validation: sampled chart median differs from the full objective median; the exact objective point is displayed on the chart.');
   }
   resultsCard.classList.remove('hidden');
   snapshotSimulationResult(r);
   setRunFeedbackState('complete','Results ready');
   runBtn.disabled=false;runBtn.textContent='Analyse My Retirement Plan';
 },30)
};
function randomAllocation(rng){let a=Array.from({length:4},()=>-Math.log(Math.max(rng(),1e-9))),s=a.reduce((x,y)=>x+y,0);return a.map(x=>x/s)}


function setOptimiserProgress(percent,text){
  optimiserProgressWrap.classList.remove('hidden');
  optimiserProgressBar.style.width=`${Math.max(0,Math.min(100,percent))}%`;
  optimiserProgressText.textContent=text;
}
function yieldToBrowser(){
  return new Promise(resolve=>setTimeout(resolve,0));
}
function constrainedAllocation(weights,maxWeight){
  let w=[...weights];
  for(let pass=0;pass<20;pass++){
    let excess=0,free=[];
    w=w.map((x,i)=>{
      if(x>maxWeight){excess+=x-maxWeight;return maxWeight}
      free.push(i);return Math.max(0,x)
    });
    const total=w.reduce((a,b)=>a+b,0);
    const deficit=1-total;
    if(Math.abs(deficit)<1e-10)break;
    if(deficit>0){
      const capacity=free.reduce((s,i)=>s+Math.max(0,maxWeight-w[i]),0);
      if(capacity<=0)break;
      free.forEach(i=>w[i]+=deficit*Math.max(0,maxWeight-w[i])/capacity);
    }else{
      const positive=w.map((x,i)=>x>0?i:null).filter(i=>i!==null);
      const posTotal=positive.reduce((s,i)=>s+w[i],0);
      positive.forEach(i=>w[i]+=deficit*w[i]/posTotal);
    }
  }
  const total=w.reduce((a,b)=>a+b,0);
  return total>0?w.map(x=>x/total):Array.from({length:w.length},()=>1/w.length);
}
function localAllocationCandidates(base,maxWeight,step){
  const out=[[...base]];
  for(let from=0;from<base.length;from++){
    for(let to=0;to<base.length;to++){
      if(from===to)continue;
      if(base[from]>=step && base[to]+step<=maxWeight+1e-12){
        const w=[...base];w[from]-=step;w[to]+=step;out.push(w);
      }
    }
  }
  return out;
}

rebalanceBtn.onclick=async()=>{
 if(!validateAnnuitiesForRun())return;
 if(totalCore()<=0){alert('Enter a CORE portfolio value first.');return}
 if(!allocationIsValid()){alert(`Fund allocations currently total ${allocationSum().toFixed(2)}%. Please make them add to 100% before comparing allocations.`);return}

 openTab('optimiser');
 rebalanceBtn.disabled=true;
 rebalanceBtn.textContent='Optimising…';
 setOptimiserProgress(2,'Preparing common market scenarios…');
 await yieldToBrowser();

 try{

 const inp=getInputs();
 const currentCash=inp.cashStart;
 const investable=startingInvestablePot(inp);
 const currentCore=Math.max(0,investable-currentCash);
 const current=fundDefs.map(f=>f.value/currentCore);
 const comparisonSims=900;
 const comparisonSeedOffset=7000;
 const minimumFeasible=1/fundDefs.length;
 const maxWeight=Math.max(minimumFeasible,Math.min(1,(+maxFundAllocation.value||40)/100));
 let cashMin=Math.max(0,+optimiserCashMin.value||0);
 let cashMax=Math.max(cashMin,+optimiserCashMax.value||cashMin);
 const cashStep=Math.max(1000,+optimiserCashStep.value||5000);
 cashMax=Math.min(cashMax,investable);
 cashMin=Math.min(cashMin,cashMax);

 const scoreOf=r=>r.objectiveMet*.72+r.success*.18+r.survive*.05+
   Math.log1p(Math.max(0,r.objectiveMedian-r.objectiveTarget)/Math.max(inp.sippTotal,1))*.05;

 const base=runSimulation(current,comparisonSims,comparisonSeedOffset,false,currentCash);

 // The current portfolio is the comparison benchmark, even if it breaches a newly
 // entered concentration cap. Optimiser candidates, however, must always be feasible.
 // Starting `best` from the unconstrained current mix allowed an invalid incumbent
 // (for example 75% in one fund with a 40% cap) to survive when it scored better than
 // every constrained candidate.
 const feasibleCurrent=constrainedAllocation(current,maxWeight);
 const feasibleBase=runSimulation(feasibleCurrent,comparisonSims,comparisonSeedOffset,false,currentCash);
 let best={w:[...feasibleCurrent],cash:currentCash,r:feasibleBase};

 // Stage 1: optimise cash while keeping a constraint-compliant allocation.
 const cashCandidates=[];
 for(let c=cashMin;c<=cashMax+0.01;c+=cashStep)cashCandidates.push(Math.min(c,investable));
 if(!cashCandidates.some(c=>Math.abs(c-currentCash)<1))cashCandidates.push(currentCash);

 for(let i=0;i<cashCandidates.length;i++){
   const c=cashCandidates[i];
   const r=runSimulation(feasibleCurrent,comparisonSims,comparisonSeedOffset,false,c);
   if(scoreOf(r)>scoreOf(best.r)+1e-12)best={w:[...feasibleCurrent],cash:c,r};
   setOptimiserProgress(5+25*(i+1)/cashCandidates.length,`Testing cash bucket ${i+1} of ${cashCandidates.length}…`);
   await yieldToBrowser();
 }

 // Stage 2: coarse allocation search around the best cash level.
 let centre=[...feasibleCurrent];
 const coarseSteps=[.10,.05];
 let completed=0;
 const totalPasses=coarseSteps.length*3;
 for(const step of coarseSteps){
   for(let pass=0;pass<3;pass++){
     const candidates=localAllocationCandidates(centre,maxWeight,step);
     let passBest={w:[...centre],r:runSimulation(centre,comparisonSims,comparisonSeedOffset,false,best.cash)};
     for(let i=0;i<candidates.length;i++){
       const w=candidates[i];
       const r=runSimulation(w,comparisonSims,comparisonSeedOffset,false,best.cash);
       if(scoreOf(r)>scoreOf(passBest.r)+1e-12)passBest={w:[...w],r};
       const pctDone=30+50*((completed+i/candidates.length)/totalPasses);
       setOptimiserProgress(pctDone,`Refining fund allocation (${Math.round(pctDone)}%)…`);
       await yieldToBrowser();
     }
     centre=passBest.w;
     if(scoreOf(passBest.r)>scoreOf(best.r)+1e-12)best={w:[...passBest.w],cash:best.cash,r:passBest.r};
     completed++;
   }
 }

 // Stage 3: retest nearby cash levels using the improved allocation.
 const nearbyCash=[best.cash-cashStep,best.cash,best.cash+cashStep]
   .map(c=>Math.max(cashMin,Math.min(cashMax,c)))
   .filter((c,i,a)=>a.indexOf(c)===i);
 for(let i=0;i<nearbyCash.length;i++){
   const c=nearbyCash[i];
   const r=runSimulation(best.w,comparisonSims,comparisonSeedOffset,false,c);
   if(scoreOf(r)>scoreOf(best.r)+1e-12)best={w:[...best.w],cash:c,r};
   setOptimiserProgress(82+12*(i+1)/nearbyCash.length,`Final cash check ${i+1} of ${nearbyCash.length}…`);
   await yieldToBrowser();
 }

 setOptimiserProgress(97,'Preparing recommendation…');
 await yieldToBrowser();

 // Defensive invariant: a suggested allocation must satisfy the concentration cap.
 // Re-normalise through the constraint helper if numerical drift or a future search
 // change ever produces a weight above the permitted maximum.
 if(best.w.some(w=>w>maxWeight+1e-9||w<0)){
   const safeWeights=constrainedAllocation(best.w,maxWeight);
   best={w:safeWeights,cash:best.cash,r:runSimulation(safeWeights,comparisonSims,comparisonSeedOffset,false,best.cash)};
 }

 const maxWeightDifference=Math.max(...best.w.map((w,i)=>Math.abs(w-current[i])));
 const cashDifference=Math.abs(best.cash-currentCash);
 const materiallyDifferent=maxWeightDifference>=0.001||cashDifference>=1;
 suggestedAllocation=materiallyDifferent?best.w:null;
 window.suggestedCashAmount=materiallyDifferent?best.cash:null;

 rebalBody.innerHTML='';
 const suggestedCore=Math.max(0,investable-best.cash);
 fundDefs.forEach((f,i)=>{
   const shownWeight=materiallyDifferent?best.w[i]:current[i];
   const target=shownWeight*suggestedCore;
   const diff=target-f.value;
   const tr=document.createElement('tr');
   tr.innerHTML=`<td>${f.name}</td><td>${pct(current[i])}</td><td>${pct(shownWeight)}</td><td>${gbp(target)}</td><td>${gbp(diff)}</td>`;
   rebalBody.appendChild(tr);
 });

 optCurrentCash.textContent=gbp(currentCash);
 optSuggestedCash.textContent=gbp(materiallyDifferent?best.cash:currentCash);
 optCurrentCore.textContent=gbp(currentCore);
 optSuggestedCore.textContent=gbp(materiallyDifferent?suggestedCore:currentCore);

 if(materiallyDifferent){
   rebalSummary.textContent=
     `Using the same simulated market paths, estimated objective success is ${pct(best.r.objectiveMet)} for the suggested mix versus ${pct(base.objectiveMet)} for the current plan. Maximum fund allocation was capped at ${(maxWeight*100).toFixed(0)}%.`;
   applySuggested.disabled=false;
   applySuggested.style.display='';
 }else{
   rebalSummary.textContent=
     `No materially different cash-and-fund combination improved the result within the constraints entered. Current objective success was ${pct(base.objectiveMet)}.`;
   applySuggested.disabled=true;
   applySuggested.style.display='none';
 }

 setOptimiserProgress(100,'Optimisation complete.');
 rebalCard.classList.remove('hidden');
 }catch(error){
   console.error(error);
   setOptimiserProgress(100,'Optimiser stopped because of an error. Please check the inputs and try again.');
   alert('The optimiser could not complete. Your saved inputs have not been damaged.');
 }finally{
   rebalanceBtn.disabled=false;
   rebalanceBtn.textContent='Find a better CORE allocation';
 }
};
applySuggested.onclick=()=>{
 if(!suggestedAllocation)return;
 if(window.suggestedCashAmount!==null&&window.suggestedCashAmount!==undefined){
   cashStart.value=Math.round(window.suggestedCashAmount);
   syncSippToCore();
 }
 const total=targetCoreValue();
 fundDefs.forEach((f,i)=>f.value=total*suggestedAllocation[i]);
 updateFundDisplay();
};
function serialise(){return{
 basics:{currentAge:currentAge.value,endAge:endAge.value,objectiveAge:objectiveAge.value,objectiveTarget:objectiveTarget.value,annualSpending:annualSpending.value,spendingIndex:spendingIndex.value,expenditureMode:(document.getElementById('expenditureMode')?.value||document.querySelector('input[name="expenditureMode"]:checked')?.value||'manual'),expenditureSuccessTarget:(document.getElementById('expenditureSuccessTarget')?.value||'95'),simCount:simCount.value,seed:seed.value,inflMean:inflMean.value,inflVol:inflVol.value,sippTotal:sippTotal.value,cashStart:cashStart.value,cashRate:cashRate.value,cashTrigger:cashTrigger.value,reviewFrequency:reviewFrequency.value,badYearRule:badYearRule.value,goodYearRule:goodYearRule.value,saleMethod:saleMethod.value,distributionSurplusPolicy:distributionSurplusPolicy(),weakPriorityEnabled:priorityModeEnabled(false),strongPriorityEnabled:priorityModeEnabled(true),
 cashTargetMode:cashTargetMode.value,cashTargetValue:cashTargetValue.value,cashRefillEnabled:cashRefillEnabled.checked,
 cashRefillMaxMode:cashRefillMaxMode.value,cashRefillMaxValue:cashRefillMaxValue.value,
 cashFloorMode:cashFloorMode.value,cashFloor:cashFloor.value},
 funds:fundDefs,incomes:incomes(),expenses:expenses(),annuities:annuitySnapshot(),accumulation:window.captureAccumulationState?window.captureAccumulationState():null
}}
saveBtn.onclick=()=>{localStorage.setItem('retirelab-simple-v2',JSON.stringify(serialise()));alert('Saved on this device.')};
loadBtn.onclick=()=>{const raw=localStorage.getItem('retirelab-simple-v2');if(!raw){alert('No saved v2 inputs found.');return}applyPlanSnapshot(JSON.parse(raw));if(typeof scheduleProjectSave==='function')scheduleProjectSave()};
resetBtn.onclick=()=>{if(confirm('Reset all inputs?')){localStorage.removeItem('retirelab-simple-v2');location.reload()}};
function currentEnteredFundPercentages(){
 // Use the previous valid CORE basis, not rounded input percentages or the new SIPP total.
 if(fundDefs.every(f=>coreWeights.has(f)))return fundDefs.map(f=>coreWeights.get(f));
 const actualTotal=totalCore();
 if(actualTotal>0)return fundDefs.map(f=>f.value/actualTotal);
 return fundDefs.map(()=>1/fundDefs.length);
}
function portfolioBreakdownText(){
 const cost=startingAnnuityCost();return `Total SIPP ${gbp(+sippTotal.value||0)} = CORE ${gbp(targetCoreValue())} + cash ${gbp(+cashStart.value||0)}${cost>0?' + annuity purchases '+gbp(cost):''}.`;
}
function refreshSippSummary(){
 const total=Math.max(0,+sippTotal.value||0);
 const cash=Math.max(0,+cashStart.value||0),targetCore=targetCoreValue();
 calculatedCore.value=gbp(targetCore);
 const breakdown=document.getElementById('sippBreakdownMirror');
 if(breakdown)breakdown.textContent=portfolioBreakdownText();
 renderAnnuitySummary();
 if(window.refreshAccumulationHandoff)window.refreshAccumulationHandoff();
}
function syncSippToCore(event){
 const total=Math.max(0,+sippTotal.value||0),cash=Math.max(0,+cashStart.value||0);
 // Typing a new total often passes through an empty or temporarily too-small number.
 // Wait for the committed value instead of clipping the existing cash bucket mid-edit.
 if(event?.type==='input'&&(sippTotal.value===''||cashStart.value===''||cash>total))return;
 if(cash>total)cashStart.value=total;
 const targetCore=targetCoreValue(),pcts=currentEnteredFundPercentages();
 fundDefs.forEach((f,i)=>f.value=targetCore*pcts[i]);
 if(event?.target===sippTotal&&window.useManualRetirementPot)window.useManualRetirementPot();
 updateFundDisplay();
 refreshSippSummary();
}
sippTotal.addEventListener('input',syncSippToCore);
sippTotal.addEventListener('change',syncSippToCore);
cashStart.addEventListener('input',syncSippToCore);
cashStart.addEventListener('change',syncSippToCore);

renderFunds();refreshSippSummary();
addIncomeRow({name:'State Pension',amount:12000,basis:'commencement',start:67,end:'',index:2.5});
addIncomeRow({name:'Other pension',amount:0,basis:'commencement',start:60,end:'',index:0});
addExpenseRow({name:'New car',amount:25000,start:65,term:1,indexed:false});

function openTab(name){
  document.querySelectorAll('.tabbtn').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
  document.querySelectorAll('.tabpanel').forEach(p=>p.classList.toggle('active',p.dataset.panel===name));
  window.scrollTo({top:0,behavior:'smooth'});
}
document.querySelectorAll('.tabbtn').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.tab)));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>openTab(b.dataset.goto)));
const dashboardRunButton=document.getElementById('dashboardRun');
if(dashboardRunButton){
  dashboardRunButton.addEventListener('click',()=>{
    const runButton=document.getElementById('runBtn');
    if(runButton)runButton.click();
  });
}



function strategyHelpText(kind){
 const trigger=(+cashTrigger.value||0).toFixed(1);
 const portfolio=Math.max(0,+sippTotal.value||0);
 const core=targetCoreValue();
 const floor=cashFloorMode.value==='percent'
   ?`${(+cashFloor.value||0).toFixed(1)}% of remaining portfolio`
   :gbp(Math.max(0,+cashFloor.value||0));
 if(kind==='weak'){
   const rule=badYearRule.value==='core_first'
     ?'the model sells CORE first and uses Bridge Cash only if CORE cannot meet the full shortfall'
     :badYearRule.value==='cash_defensive'&&!priorityModeEnabled(false)
       ?'the model spends Bridge Cash, then designated defensive reserves, then other CORE holdings'
       :'the model spends available Bridge Cash first and then sells CORE for any remaining shortfall';

   return `<strong>Example using your settings</strong><br>If CORE returns ${trigger}% or less, ${rule}. The ${floor} reserve does not block essential spending in a weak year. ${priorityModeEnabled(false)?'CORE sales follow the numbered weak-year tiers.':''}`;
 }
 const target=cashTargetMode.value==='percent'
   ?`${(+cashTargetValue.value||0).toFixed(1)}% of remaining portfolio`
   :gbp(Math.max(0,+cashTargetValue.value||0));
 const cap=(+cashRefillMaxValue.value||0)<=0?'no annual cap'
   :cashRefillMaxMode.value==='percent'
     ?`${(+cashRefillMaxValue.value||0).toFixed(1)}% of CORE`
     :gbp(+cashRefillMaxValue.value||0);
 const rule=goodYearRule.value==='actual_gain'?'uses up to the actual annual CORE gain':goodYearRule.value==='all_core'?'uses CORE for the full permitted amount':`uses up to ${trigger}% of start-of-year CORE`;
 const refill=cashRefillEnabled.checked
   ?`After funding spending, it refills Bridge Cash towards ${target}, subject to ${cap} and the remaining permitted CORE amount.`
   :'Bridge Cash refill is switched off.';
 return `<strong>Example using your settings</strong><br>In a strong year, the model ${rule}. It protects a minimum Bridge Cash reserve of ${floor}. ${refill} ${priorityModeEnabled(true)?'CORE sales and refills follow the numbered strong-year tiers.':''}`;
}
function showStrategyHelp(button,forceOpen=false){
 const kind=button.dataset.help;
 const panel=document.getElementById(`strategyHelp-${kind}`);
 if(!panel)return;
 const shouldOpen=forceOpen||panel.classList.contains('hidden');
 document.querySelectorAll('.strategy-help-popover').forEach(p=>p.classList.add('hidden'));
 document.querySelectorAll('.strategy-help').forEach(b=>b.setAttribute('aria-expanded','false'));
 if(shouldOpen){
   panel.innerHTML=strategyHelpText(kind);
   panel.classList.remove('hidden');
   button.setAttribute('aria-expanded','true');
 }
}
document.querySelectorAll('.strategy-help').forEach(button=>{
 button.setAttribute('aria-expanded','false');
 button.addEventListener('mouseenter',()=>showStrategyHelp(button,true));
 button.addEventListener('focus',()=>showStrategyHelp(button,true));
 button.addEventListener('click',event=>{
   event.preventDefault();
   const panel=document.getElementById(`strategyHelp-${button.dataset.help}`);
   const wasOpen=panel&&!panel.classList.contains('hidden');
   showStrategyHelp(button,!wasOpen);
 });
});

(function(){
 const enabled=document.getElementById('cashRefillEnabled');
 const controls=document.getElementById('cashRefillControls');
 function updateCashRefillControls(){
   if(!enabled||!controls)return;
   controls.classList.toggle('policy-disabled',!enabled.checked);
   controls.querySelectorAll('input,select').forEach(el=>el.disabled=!enabled.checked);
 }
 enabled?.addEventListener('change',updateCashRefillControls);
 updateCashRefillControls();
})();
