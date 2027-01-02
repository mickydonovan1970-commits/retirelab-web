/* User-entered contracts, kept outside the market-fund allocation and sale engine. */
const annuityContracts=[];
const ANNUITY_STORAGE_KEY='retirelab-user-annuities-v1';
const annuityLibrary=[];
const annuityId=()=> 'annuity-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
const annuityEsc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const annuityNum=(v,d=0)=>v!==null&&v!==''&&Number.isFinite(Number(v))?Number(v):d;
function normaliseAnnuity(raw={}){
 raw=raw||{};
 const purchaseAge=annuityNum(raw.purchaseAge,59),incomeAge=annuityNum(raw.incomeAge,purchaseAge);
 return {id:typeof raw.id==='string'&&/^annuity-[a-zA-Z0-9-]+$/.test(raw.id)?raw.id:annuityId(),
  libraryId:typeof raw.libraryId==='string'&&/^annuity-[a-zA-Z0-9-]+$/.test(raw.libraryId)?raw.libraryId:null,
  name:String(raw.name||'Annuity').trim().slice(0,120),funding:raw.funding==='external'?'external':'portfolio',
  purchaseAge, incomeAge, purchaseCost:Math.max(0,annuityNum(raw.purchaseCost)),
  type:raw.type==='lifetime'?'lifetime':'fixed',termYears:Math.max(1/12,annuityNum(raw.termYears,6)),
  annualIncome:Math.max(0,annuityNum(raw.annualIncome)),frequency:['monthly','quarterly','semiannual','annual'].includes(raw.frequency)?raw.frequency:'monthly',
  escalation:['fixed','inflation'].includes(raw.escalation)?raw.escalation:'none',escalationPct:Math.max(0,annuityNum(raw.escalationPct)),
  maturityCapital:Math.max(0,annuityNum(raw.maturityCapital)),maturityBasis:raw.maturityBasis==='inflation'?'inflation':'nominal'};
}
function annuityMaturityAge(a){return a.type==='lifetime'?Infinity:a.incomeAge+a.termYears}
function annuityMaturityCapital(a){return a.type==='lifetime'?0:a.maturityCapital}
function annuitySnapshot(){return annuityContracts.map(a=>({...a}))}
function annuityLibrarySnapshot(){return annuityLibrary.map(a=>({...a}))}
function saveAnnuityLibrary(){
 try{localStorage.setItem(ANNUITY_STORAGE_KEY,JSON.stringify(annuityLibrarySnapshot()));}
 catch(e){console.error('Annuity library save failed',e);alert('The annuity library could not be saved on this device. Export your project to retain it.');}
}
function rememberAnnuity(raw,replace=false,persist=true){
 const a=normaliseAnnuity(raw),id=a.libraryId||a.id;
 const old=annuityLibrary.findIndex(x=>x.id===id);
 if(old>=0&&!replace)return annuityLibrary[old];
 const entry={...a,id,libraryId:id};
 if(old>=0)annuityLibrary[old]=entry;else annuityLibrary.push(entry);
 if(persist)saveAnnuityLibrary();
 return entry;
}
function importAnnuityLibrary(entries){
 if(!Array.isArray(entries))return;
 entries.forEach(a=>rememberAnnuity(a,false,false));saveAnnuityLibrary();
}
function recoverAnnuityLibrary(projects){
 for(const p of projects||[]){
  for(const a of p.plan?.annuities||[])rememberAnnuity(a,false,false);
  for(const r of p.history||[])for(const a of r.plan?.annuities||[])rememberAnnuity(a,false,false);
 }
 if(annuityLibrary.length)saveAnnuityLibrary();
}
try{const entries=JSON.parse(localStorage.getItem(ANNUITY_STORAGE_KEY)||'[]');if(Array.isArray(entries))entries.forEach(a=>rememberAnnuity(a,false,false));}
catch(e){console.error('Annuity library read failed',e);}
function applyAnnuitySnapshot(entries){
 const builder=document.getElementById('annuityBuilder');if(builder)builder.classList.add('hidden');editingAnnuityId=null;currentAnnuityDraft=null;
 annuityContracts.splice(0,annuityContracts.length,...(Array.isArray(entries)?entries.map(normaliseAnnuity):[]));
 annuityContracts.forEach(a=>{const entry=rememberAnnuity(a,false,false);a.libraryId=entry.id;});
 if(annuityContracts.length)saveAnnuityLibrary();
 renderAnnuities();
}
function annuityMonth(age,start){return Math.round((age-start)*12)}
function startingAnnuityCost(contracts=annuityContracts,start=Number(document.getElementById('currentAge')?.value)){
 return contracts.reduce((sum,a)=>sum+(a.funding==='portfolio'&&annuityMonth(a.purchaseAge,start)===0?a.purchaseCost:0),0);
}
function annuityValidation(contracts,start,total,cash){
 const errors=[];
 for(const a of contracts){
  if(!a.name||a.purchaseAge<18||a.purchaseAge>120||a.incomeAge<a.purchaseAge||a.incomeAge>120)errors.push(a.name+': enter valid purchase and commencement ages (18–120; income cannot precede purchase).');
  if(a.type==='fixed'&&(annuityMonth(annuityMaturityAge(a),start)<=annuityMonth(a.incomeAge,start)||annuityMaturityAge(a)>150))errors.push(a.name+': enter a positive fixed term within the supported age range.');
  if(a.funding==='portfolio'&&annuityMonth(a.purchaseAge,start)<0)errors.push(a.name+': a portfolio-funded purchase cannot precede retirement. Use “Outside starting portfolio” for an existing contract.');
  if(a.funding==='portfolio'&&a.purchaseCost<=0)errors.push(a.name+': enter the contract purchase cost.');
 }
 const initial=startingAnnuityCost(contracts,start);
 if(initial+cash>total+.005)errors.push('Starting Bridge Cash plus annuity purchases exceed the retirement starting portfolio. Reduce one of these amounts or increase the starting pot.');
 return errors;
}
function currentAnnuityErrors(){
 return annuityValidation(annuityContracts,+document.getElementById('currentAge').value,+document.getElementById('sippTotal').value||0,+document.getElementById('cashStart').value||0);
}
function validateAnnuitiesForRun(){
 const errors=currentAnnuityErrors();
 if(errors.length){alert(errors.join('\n'));return false;}
 return true;
}
function startingInvestablePot(inp){return Math.max(0,inp.sippTotal-startingAnnuityCost(inp.annuities||[],inp.currentAge));}
function compileAnnuities(contracts,start){
 return (contracts||[]).map(a=>({...a,purchaseMonth:annuityMonth(a.purchaseAge,start),incomeMonth:annuityMonth(a.incomeAge,start),maturityMonth:a.type==='lifetime'?Infinity:annuityMonth(annuityMaturityAge(a),start),periodMonths:{monthly:1,quarterly:3,semiannual:6,annual:12}[a.frequency]||1}));
}
// A live actuals anchor is AFTER all transactions due at its age. Earlier
// portfolio purchases are assumed completed; actual liquid balances already reflect them.
function initialAnnuityState(ctx,inflation,anchored=false){
 return ctx.annuities.map(a=>{
  const mature=anchored?a.maturityMonth<=0:a.maturityMonth<0;
  const active=!mature&&(a.purchaseMonth<0||a.purchaseMonth===0&&(anchored||a.funding==='portfolio'));
  const priorFactor=m=>inflation/Math.pow(1+ctx.inp.inflMean,Math.max(0,-m)/12);
  const priorIncome=a.incomeMonth<0?priorFactor(a.incomeMonth):null;
  const years=Math.max(0,Math.floor(-a.incomeMonth/12));
  return {status:mature?'matured':active?'active':'pending',purchaseInflation:active?priorFactor(a.purchaseMonth):null,
   incomeInflation:priorIncome,lastAnniversary:priorIncome!==null?years:-1,
   escalationFactor:priorIncome!==null?Math.pow(1+ctx.inp.inflMean,years):1};
 });
}
function annuityPayment(a,s,month,inflation){
 if(s.status!=='active'||month<a.incomeMonth||month>=a.maturityMonth)return 0;
 const elapsed=month-a.incomeMonth,year=Math.floor(elapsed/12);
 if(s.incomeInflation==null)s.incomeInflation=inflation;
 if(a.escalation==='inflation'&&s.lastAnniversary!==year){
  s.escalationFactor=inflation/s.incomeInflation;s.lastAnniversary=year;
 }
 if((elapsed+1)%a.periodMonths!==0&&month+1!==a.maturityMonth)return 0;
 // Partial final instalment, if a non-whole-year term ends mid payment period.
 const months=(elapsed+1)%a.periodMonths||a.periodMonths;
 const factor=a.escalation==='fixed'?Math.pow(1+a.escalationPct/100,year):a.escalation==='inflation'?s.escalationFactor:1;
 return a.annualIncome*factor*months/12;
}
function annuityBudget(base,ctx,states,month,inflation){
 if(!ctx.annuities.length)return base;
 const paid=ctx.annuities.map((a,i)=>annuityPayment(a,states[i],month,inflation));
 const income=paid.reduce((s,v)=>s+v,0);
 return {...base,incomes:[...base.incomes,...paid],income:base.income+income,annuityIncome:income};
}
function maturityValue(a,s,inflation){
 return annuityMaturityCapital(a)*(a.maturityBasis==='inflation'?inflation/(s.purchaseInflation||inflation):1);
}
function annuityOutstanding(ctx,states,inflation){
 return ctx.annuities.reduce((sum,a,i)=>sum+(states[i].status==='active'?maturityValue(a,states[i],inflation):0),0);
}
function annuityAnnualisedIncome(ctx,states,month,inflation){
 return ctx.annuities.reduce((sum,a,i)=>{
  const s=states[i];if(s.status!=='active'||month<a.incomeMonth||month>=a.maturityMonth)return sum;
  const year=Math.floor((month-a.incomeMonth)/12);
  const factor=a.escalation==='fixed'?Math.pow(1+a.escalationPct/100,year):a.escalation==='inflation'?(month-a.incomeMonth)%12===0?inflation/(s.incomeInflation||inflation):s.escalationFactor:1;
  return sum+a.annualIncome*factor;
 },0);
}
// Exactly at each age boundary: return maturity cash first, then execute any
// scheduled purchases. Purchases are all-or-nothing; no fictitious income from
// a purchase which cannot be funded. Initial SIPP purchases were carved out
// of CORE before the path began, not withdrawn a second time.
function processAnnuityBoundary(ctx,states,month,state,inflation,arrears=0){
 let maturity=0,purchase=0,purchaseCash=0,purchaseCore=0,failed=0;const events=[];
 ctx.annuities.forEach((a,i)=>{
  const s=states[i];if(s.status!=='active'||a.maturityMonth!==month)return;
  const amount=maturityValue(a,s,inflation);state.cash+=amount;maturity+=amount;s.status='matured';
  events.push({type:'maturity',name:a.name,age:ctx.inp.currentAge+month/12,amount});
 });
 // Settle already-unfunded expenditure from maturity proceeds before any new purchase.
 const maturityArrears=Math.min(maturity,Math.max(0,arrears));state.cash-=maturityArrears;
 ctx.annuities.forEach((a,i)=>{
  const s=states[i];if(s.status!=='pending'||a.purchaseMonth!==month)return;
  if(a.funding==='portfolio'){
   const available=state.cash+state.funds.reduce((sum,x)=>sum+x,0);
   if(available+.000001<a.purchaseCost){s.status='failed';failed++;events.push({type:'failed',name:a.name,age:ctx.inp.currentAge+month/12,amount:a.purchaseCost});return;}
   const cash=Math.min(state.cash,a.purchaseCost),core=Math.max(0,a.purchaseCost-cash);
   state.cash-=cash;
   if(core>0){const total=state.funds.reduce((sum,x)=>sum+x,0);if(total>0)state.funds=state.funds.map(x=>Math.max(0,x*(1-core/total)));}
   purchase+=a.purchaseCost;purchaseCash+=cash;purchaseCore+=core;
   events.push({type:'purchase',name:a.name,age:ctx.inp.currentAge+month/12,amount:a.purchaseCost,cash,core});
  }
  s.status='active';s.purchaseInflation=inflation;
 });
 return {maturity,maturityArrears,purchase,purchaseCash,purchaseCore,failed,events};
}
function forecastAnnuityStates(ctx,states,month,inflation){
 const copy=states.map(s=>({...s}));
 // External purchases are already financed and can be forecast. A future
 // portfolio-financed purchase is not credited before it actually succeeds.
 ctx.annuities.forEach((a,i)=>{if(copy[i].status==='pending'&&a.funding==='external'&&a.purchaseMonth<=month){copy[i].status='active';copy[i].purchaseInflation=inflation;}});
 return copy;
}

let editingAnnuityId=null;
const aEl=id=>document.getElementById(id);
function renderAnnuitySummary(){
 const initial=startingAnnuityCost(),cash=+aEl('cashStart')?.value||0,total=+aEl('sippTotal')?.value||0;
 const display=aEl('startingAnnuityCost');if(display){display.value=typeof gbp==='function'?gbp(initial):String(initial);aEl('startingAnnuityCostField').classList.toggle('hidden',initial<=0);}
 const errors=aEl('annuityWarning');if(errors){const list=currentAnnuityErrors();errors.textContent=list.join(' ');errors.classList.toggle('hidden',!list.length);}
 const overview=aEl('annuityOverview');if(overview)overview.textContent=annuityContracts.length?gbp(initial)+' committed at retirement · '+gbp(annuityContracts.filter(a=>a.funding==='portfolio'&&annuityMonth(a.purchaseAge,+aEl('currentAge').value)>0).reduce((s,a)=>s+a.purchaseCost,0))+' scheduled future purchases · '+gbp(Math.max(0,total-initial))+' initially accessible.':'No annuities in this plan.';
}
function renderAnnuities(){
 const body=aEl('annuityContractRows');if(!body)return;
 const start=+aEl('currentAge').value;
 body.innerHTML=annuityContracts.map(a=>'<tr><td><strong>'+annuityEsc(a.name)+'</strong><small class="assumption-fund-meta">'+(a.funding==='external'?'Outside starting portfolio':annuityMonth(a.purchaseAge,start)===0?'Funded at retirement':'Scheduled portfolio purchase')+'</small></td><td>'+gbp(a.purchaseCost)+'<small class="assumption-fund-meta">Age '+a.purchaseAge+'</small></td><td>'+gbp(a.annualIncome)+' / yr<small class="assumption-fund-meta">'+a.frequency+' · starts '+a.incomeAge+(a.escalation==='fixed'?' · +'+a.escalationPct+'%/yr':a.escalation==='inflation'?' · inflation-linked':' · level')+'</small></td><td>'+(a.type==='lifetime'?'Lifetime':gbp(annuityMaturityCapital(a))+'<small class="assumption-fund-meta">Age '+Number(annuityMaturityAge(a).toFixed(2))+(a.maturityBasis==='inflation'?' · inflation-linked':'')+'</small>')+'</td><td><button type="button" class="ghost small annuity-edit" data-id="'+a.id+'">Edit</button> <button type="button" class="danger small annuity-remove" data-id="'+a.id+'">Remove</button></td></tr>').join('');
 aEl('annuityEmpty').classList.toggle('hidden',!!annuityContracts.length);
 aEl('annuityTableWrap').classList.toggle('hidden',!annuityContracts.length);
 body.querySelectorAll('.annuity-edit').forEach(b=>b.onclick=()=>openAnnuityBuilder(annuityContracts.find(a=>a.id===b.dataset.id),true));
 body.querySelectorAll('.annuity-remove').forEach(b=>b.onclick=()=>{const i=annuityContracts.findIndex(a=>a.id===b.dataset.id);if(i>=0&&confirm('Remove this annuity from the plan? Its library definition will remain.')){annuityContracts.splice(i,1);annuityChanged();}});
 const library=aEl('annuityLibraryList');if(library){
  library.innerHTML=annuityLibrary.length?annuityLibrary.map(a=>'<article class="fund-library-card"><div class="fund-library-card-top"><h4>'+annuityEsc(a.name)+'</h4><span class="fund-type-chip">User Defined</span></div><p>'+gbp(a.purchaseCost)+' purchase · '+gbp(a.annualIncome)+' / yr · '+(a.type==='lifetime'?'lifetime':a.termYears+' years · '+gbp(a.maturityCapital)+' maturity')+'</p><div class="toolbar"><button class="primary small annuity-reuse" data-id="'+a.id+'" type="button">Use contract</button></div></article>').join(''):'<p class="note">Your saved contract templates will appear here.</p>';
  library.querySelectorAll('.annuity-reuse').forEach(b=>b.onclick=()=>{const entry=annuityLibrary.find(a=>a.id===b.dataset.id);if(entry)openAnnuityBuilder({...entry,id:annuityId(),libraryId:entry.id});});
 }
 renderAnnuitySummary();
}
function annuityChanged(){
 // Preserve CORE weights on initial-cost changes. Never silently reduce Bridge Cash;
 // the plan is invalid until the user resolves any overcommitment.
 const weights=currentEnteredFundPercentages(),core=targetCoreValue();
 fundDefs.forEach((f,i)=>f.value=core*weights[i]);
 renderFunds();refreshSippSummary();renderAnnuities();
 if(typeof window.invalidateAnnuityRoadmap==='function')window.invalidateAnnuityRoadmap();
 if(typeof scheduleProjectSave==='function')scheduleProjectSave();
}
const annuityFormFields={name:'annuityName',funding:'annuityFunding',purchaseCost:'annuityCost',purchaseAge:'annuityPurchaseAge',incomeAge:'annuityIncomeAge',annualIncome:'annuityIncome',type:'annuityType',termYears:'annuityTerm',frequency:'annuityFrequency',escalation:'annuityEscalation',escalationPct:'annuityEscalationPct',maturityCapital:'annuityMaturity',maturityBasis:'annuityMaturityBasis'};
let currentAnnuityDraft=null;
function openAnnuityBuilder(raw=null,edit=false){
 const age=+aEl('currentAge').value;
 currentAnnuityDraft=normaliseAnnuity(raw||{id:annuityId(),name:'',purchaseAge:age,incomeAge:age,purchaseCost:0,annualIncome:0,termYears:6,maturityCapital:0});
 editingAnnuityId=edit?currentAnnuityDraft.id:null;
 Object.entries(annuityFormFields).forEach(([k,id])=>aEl(id).value=k==='name'&&!raw?'':currentAnnuityDraft[k]);
 aEl('annuityBuilderTitle').textContent=edit?'Edit annuity':'Add annuity';
 aEl('annuityBuilder').classList.remove('hidden');
 aEl('annuityFormError').textContent='';
 refreshAnnuityForm();aEl('annuityName').focus();
}
function readAnnuityForm(){
 const a={...currentAnnuityDraft};Object.entries(annuityFormFields).forEach(([k,id])=>a[k]=aEl(id).value);
 return normaliseAnnuity(a);
}
function refreshAnnuityForm(){
 const a=readAnnuityForm(),fixed=a.type==='fixed';
 aEl('annuityTermFields').classList.toggle('hidden',!fixed);aEl('annuityEscalationField').classList.toggle('hidden',a.escalation!=='fixed');
 aEl('annuityPreview').textContent=(a.purchaseCost>0?'Initial payout rate '+(100*a.annualIncome/a.purchaseCost).toFixed(2)+'% · ':'')+gbp(a.annualIncome)+' initial annual income'+(fixed?' · '+gbp(a.maturityCapital)+' at age '+Number(annuityMaturityAge(a).toFixed(2)):' · lifetime (through model end)');
}
function saveAnnuityForm(){
 const a=readAnnuityForm();
 for(const [k,id] of Object.entries(annuityFormFields)){const input=aEl(id);if((k==='escalationPct'&&a.escalation!=='fixed')||(['termYears','maturityCapital','maturityBasis'].includes(k)&&a.type==='lifetime'))continue;if(input.type==='number'&&(input.value===''||!Number.isFinite(Number(input.value))||Number(input.value)<0||!input.checkValidity())){aEl('annuityFormError').textContent='Enter a valid amount or age for '+(input.previousElementSibling?.textContent||k)+'.';return;}}
 if(!aEl('annuityName').value.trim()){aEl('annuityFormError').textContent='Enter a name for the contract.';return;}
 const proposed=annuityContracts.filter(x=>x.id!==editingAnnuityId).concat(a);
 const errors=annuityValidation(proposed,+aEl('currentAge').value,+aEl('sippTotal').value||0,+aEl('cashStart').value||0);
 if(errors.length){aEl('annuityFormError').textContent=errors.join(' ');return;}
 a.libraryId=a.libraryId||a.id;rememberAnnuity(a,true);
 const i=annuityContracts.findIndex(x=>x.id===editingAnnuityId);
 if(i>=0)annuityContracts[i]=a;else annuityContracts.push(a);
 aEl('annuityBuilder').classList.add('hidden');annuityChanged();
}
function initialiseAnnuities(){
 if(!aEl('addAnnuityBtn'))return;
 aEl('addAnnuityBtn').onclick=()=>openAnnuityBuilder();
 aEl('cancelAnnuityBtn').onclick=()=>aEl('annuityBuilder').classList.add('hidden');
 aEl('saveAnnuityBtn').onclick=saveAnnuityForm;
 aEl('openAnnuityLibrary').onclick=()=>{aEl('annuityLibrary').classList.toggle('hidden');renderAnnuities();};
 Object.values(annuityFormFields).forEach(id=>aEl(id).addEventListener('input',refreshAnnuityForm));
 aEl('currentAge').addEventListener('change',()=>{if(annuityContracts.length)annuityChanged();});
 renderAnnuities();
}
document.addEventListener('DOMContentLoaded',initialiseAnnuities);
function renderAnnuityResults(r){
 const host=aEl('annuityResults');if(!host)return;
 host.classList.toggle('hidden',r.annuityFirstYear==null);
 if(r.annuityFirstYear==null)return;
 aEl('annuityResultFirst').textContent=gbp(r.annuityFirstYear);
 aEl('annuityResultReceived').textContent=gbp(r.annuityMaturityReceived);
 aEl('annuityResultRemaining').textContent=gbp(r.annuityOutstanding);
 aEl('annuityResultEndIncome').textContent=gbp(r.annuityEndIncome);
 aEl('annuityResultFunded').textContent=pct(r.annuityPurchaseSuccess);
}
// Planned-year defaults assume scheduled purchases actually take place. The
// Monte Carlo and projected Roadmap verify funding on each path instead.
function plannedAnnuityIncome(inp,month){
 if(!inp.annuities?.length)return 0;
 return compileAnnuities(inp.annuities,inp.currentAge).reduce((sum,a)=>{
  if(month<a.purchaseMonth||month<a.incomeMonth||month>=a.maturityMonth)return sum;
  const elapsed=month-a.incomeMonth,year=Math.floor(elapsed/12);
  if((elapsed+1)%a.periodMonths!==0&&month+1!==a.maturityMonth)return sum;
  const factor=a.escalation==='fixed'?Math.pow(1+a.escalationPct/100,year):a.escalation==='inflation'?Math.pow(1+inp.inflMean,year):1;
  return sum+a.annualIncome*factor*((elapsed+1)%a.periodMonths||a.periodMonths)/12;
 },0);
}
