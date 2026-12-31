(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const details=$('liveReviewDetails');
 if(!details)return;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const sum=xs=>xs.reduce((a,b)=>a+b,0);
 const amount=id=>{const e=$(id),v=Number(e.value);if(e.value===''||!Number.isFinite(v)||v<0)throw new Error('Enter valid non-negative amounts for all fields.');return v};
 const m=v=>Number.isFinite(v)?money(v,2):'—', pctLocal=v=>(100*v).toFixed(1)+'%';
 const project=()=>typeof currentProject==='function'?currentProject():null;
 const records=()=>Array.isArray(project()?.liveReviews)?project().liveReviews:[];
 let draft=null,context=null;
 function strategySignature(){
   const p=serialise();
   return JSON.stringify({basics:p.basics,funds:p.funds,incomes:p.incomes,expenses:p.expenses,currency:window.getRetireLabCurrency()});
 }
 function policySummary(){
   const inp=getInputs();
   const weak={cash_first:'Cash → CORE',cash_defensive:'Cash → designated defensive reserve → CORE',core_first:'CORE → cash'};
   const strong={trigger_amount:'Sell up to trigger-sized gain',actual_gain:'Sell up to actual gain',all_core:'CORE first for full shortfall'};
   $('livePolicySummary').textContent='Loaded strategy: '+(inp.weakPriorityEnabled&&inp.badYearRule==='cash_defensive'?'Cash → CORE by priority':weak[inp.badYearRule])+' after a weak year ('+salePolicyText(inp,false)+'); '+strong[inp.goodYearRule]+' after a strong year ('+salePolicyText(inp,true)+'). Trigger '+pctLocal(inp.trigger)+' · Bridge Cash refill '+(inp.cashRefillEnabled?'on':'off')+'. Confirmed reviews retain a snapshot of these rules.';
   if(fundDefs.some(f=>distributionSettings(f).enabled&&distributionSettings(f).yield>0))$('livePolicySummary').textContent+=' This live tool calculates optional full-year prefunding without assuming future distributions. The planning Roadmap instead projects monthly payout-funded spending.';
   if(inp.reviewFrequency!=='annual')$('livePolicySummary').textContent+=' Annual Review is a year-start calculation, even when the simulation review frequency is monthly.';
 }
 function updateYearFields(){
   const age=Number($('liveAge').value);
   if(!Number.isInteger(age))return;
   const y=window.retireLabPlannedYear(age);
   $('liveSpend').value=Math.round(y.spend.normal*100)/100;
   $('liveLarge').value=Math.round(y.spend.large*100)/100;
   $('liveIncome').value=Math.round(y.income*100)/100;
 }
 function renderHistory(){
   const list=records().slice().sort((a,b)=>b.age-a.age);
   const host=$('liveReviewHistory');host.replaceChildren();
   if(!list.length){host.textContent='No annual reviews confirmed for this project.';return;}
   for(const r of list){
     const el=document.createElement('details');el.className='live-review-record';
     const title=document.createElement('summary');
     const format=Number.isFinite(r.remaining)?new Intl.NumberFormat('en-GB',{style:'currency',currency:r.currency||'GBP',maximumFractionDigits:0}).format(r.remaining):'—';
     title.textContent='Age '+r.age+' · '+format+' remaining after funding · '+new Date(r.confirmedAt).toLocaleDateString('en-GB');
     el.append(title);
     const info=document.createElement('div');info.className='note';
     const fmt=v=>new Intl.NumberFormat('en-GB',{style:'currency',currency:r.currency||'GBP',maximumFractionDigits:2}).format(v);
     info.textContent='Prior CORE return '+pctLocal(r.priorReturn)+' · Spending '+fmt(r.spending+r.large)+' · Income '+fmt(r.income)+' · Bridge Cash used '+fmt(r.funding.fromCash)+' · Refill '+fmt(r.funding.cashRefill)+' · Unfunded '+fmt(r.funding.unfunded);
     el.append(info);
     const ul=document.createElement('ul');
     (r.holdings||[]).forEach((f,i)=>{const li=document.createElement('li');li.textContent=f.name+': opening '+fmt(f.value)+'; sale '+fmt(r.funding.sales[i]||0)+'; remaining '+fmt(r.funding.funds[i]||0);ul.append(li)});
     el.append(ul);host.append(el);
   }
 }
 function invalidate(){draft=null;$('liveReviewOutput').classList.add('hidden');$('liveReviewError').textContent='';}
 function reset(){
   invalidate();
   const inp=getInputs(),last=records().slice().sort((a,b)=>b.age-a.age)[0];
   $('liveAge').value=last?Math.min(Math.floor(inp.endAge),last.age+1):Math.ceil(inp.currentAge);
   $('liveCash').value=inp.cashStart;
   $('livePrevCore').value=last?sum(last.funding.funds):0;
   $('liveDistributions').value='0';$('liveUnexpected').value='0';$('livePractice').checked=true;
   updateYearFields();
   const core=totalCore(),tbody=$('liveHoldings').querySelector('tbody');tbody.replaceChildren();
   fundDefs.forEach(f=>{
     const row=document.createElement('tr'),name=document.createElement('td'),val=document.createElement('td'),weight=document.createElement('td'),input=document.createElement('input');
     name.textContent=f.name;input.type='number';input.min='0';input.step='.01';input.value=f.value.toFixed(2);input.setAttribute('aria-label','Actual '+f.name+' value');input.className='live-fund-value';val.append(input);weight.textContent=core>0?pctLocal(f.value/core):'—';row.append(name,val,weight);tbody.append(row);
   });
   context={id:project()?.id,signature:strategySignature()};
   policySummary();renderHistory();
 }
 window.refreshLiveReview=()=>{context=null;invalidate();if(details.open)reset()};
 function calculate(){
   try{
     if(!context||context.id!==project()?.id||context.signature!==strategySignature()){
       throw new Error('The loaded strategy changed. Reset inputs from plan before calculating.');
     }
     const inp=getInputs(),age=amount('liveAge');
     if(!Number.isInteger(age)||age<Math.ceil(inp.currentAge)||age>Math.floor(inp.endAge))throw new Error('Review age must be a whole age within the retirement plan.');
     if(!allocationIsValid())throw new Error('The target CORE fund allocation must total 100%.');
     const funds=[...$('liveHoldings').querySelectorAll('input')].map(e=>{const v=Number(e.value);if(e.value===''||!Number.isFinite(v)||v<0)throw new Error('Enter a valid value for every holding.');return v});
     const cash=amount('liveCash'),priorCore=amount('livePrevCore'),distributions=amount('liveDistributions');
     const spending=amount('liveSpend'),planned=amount('liveLarge'),unexpected=amount('liveUnexpected'),income=amount('liveIncome'),large=planned+unexpected;
     const openingCore=sum(funds),gain=priorCore>0?openingCore+distributions-priorCore:0,priorReturn=priorCore>0?gain/priorCore:0;
     const targetWeights=fundDefs.map(f=>f.value/totalCore());
     const funding=window.retireLabAnnualFunding(inp,funds,cash,{normal:spending,large,total:spending+large},income,priorReturn,gain,priorCore,targetWeights);
     const remaining=sum(funding.funds)+funding.cash;
     const holdings=fundDefs.map((f,i)=>({id:f.id,name:f.name,value:funds[i],target:targetWeights[i]}));
     const anchor={age,funds,cash,priorCore,priorReturn,priorGain:gain,spending,large,income};
     const projection=window.retireLabRoadmapFromActuals(anchor);
     draft={age,holdings,cash,priorCore,distributions,priorReturn,spending,planned,unexpected,large,income,funding,remaining,currency:window.getRetireLabCurrency(),strategy:cloneSimple(serialise()),projection};
     $('liveReviewError').textContent='';
     renderOutput();
   }catch(e){invalidate();$('liveReviewError').textContent=e.message;}
 }
 function renderOutput(){
   const d=draft;if(!d)return;
   const f=d.funding,inp=getInputs(),fundTotal=sum(f.funds),required=Math.max(0,d.spending+d.large-d.income),funded=required-f.unfunded;
   const objective=d.projection.find(r=>r.age===inp.objectiveAge);
   const max=Math.max(0,Math.min(100,Number($('maxFundAllocation')?.value)||100))/100;
   const concentration=d.holdings.filter((h,i)=>fundTotal>0&&f.funds[i]/fundTotal>max+.0001).map(h=>h.name);
   const host=$('liveReviewOutput');host.classList.remove('hidden');
   const staged=d.projection.some(r=>r.staged);
   host.innerHTML='<h3>'+(staged?'Optional full-year prefunding (without future payouts)':'Year-start financial actions')+'</h3><p class="note">'+(staged?'This is a separate prefunding option. No unreceived distributions reduce this year-start amount. Do not execute these sales as well as the projected monthly Roadmap sales. ':'')+(d.priorCore>0?'Previous CORE total return: '+pctLocal(d.priorReturn):'First review: no previous CORE baseline; no strong-year gain assumed.')+' · '+(f.isGood?'Strong-year rule':'Weak-year rule')+'. Withdrawal is treated as spent at the start of the year.</p>'+
    '<div class="summary"><div class="metric"><div class="label">Funding required</div><div class="value">'+m(required)+'</div></div><div class="metric"><div class="label">Withdraw from Bridge Cash</div><div class="value">'+m(f.fromCash)+'</div></div><div class="metric"><div class="label">CORE sales for spending</div><div class="value">'+m(f.fromCore)+'</div></div><div class="metric"><div class="label">Refill Bridge Cash</div><div class="value">'+m(f.cashRefill)+'</div></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Holding</th><th>Before funding</th><th>Sell</th><th>After funding</th></tr></thead><tbody>'+d.holdings.map((h,i)=>'<tr><td>'+esc(h.name)+'</td><td>'+m(h.value)+'</td><td>'+m(f.sales[i])+'</td><td>'+m(f.funds[i])+'</td></tr>').join('')+'<tr><td>Bridge Cash</td><td>'+m(d.cash)+'</td><td>Withdraw '+m(f.fromCash)+'</td><td>'+m(f.cash)+'</td></tr></tbody></table></div>'+
    '<p><strong>Remaining investment portfolio: '+m(d.remaining)+'</strong> · Funded '+m(funded)+' of '+m(required)+'</p>'+
    (f.unfunded>.005?'<p class="live-review-warning">Unfunded expenditure: '+m(f.unfunded)+'</p>':'')+
    (concentration.length?'<p class="live-review-warning">After funding, these CORE holdings exceed the optimiser maximum allocation ('+pctLocal(max)+'): '+concentration.map(esc).join(', ')+'. No automatic rebalancing applied.</p>':'')+
    '<details open><summary>'+(staged?'Alternative payout-funded monthly roadmap':'Updated median-market roadmap from actual opening balances')+'</summary><p class="note">'+(staged?'This alternative starts from the actual opening holdings before the optional prefunding above. It is not a projection of the full-year prefunding actions. ':'')+'Annual planning projection (not a new Monte Carlo). Future planned incomes and expenditures are retained; living expenses start from your confirmed current-year amount. Year-end balances include projected market changes.</p>'+
    '<div class="summary"><div class="metric"><div class="label">End of review year</div><div class="value">'+m(d.projection[0]?.planBalance)+'</div></div><div class="metric"><div class="label">At end of objective-age year</div><div class="value">'+m(objective?.planBalance)+'</div></div><div class="metric"><div class="label">End of plan</div><div class="value">'+m(d.projection.at(-1)?.planBalance)+'</div></div></div>'+
    '<div class="table-wrap"><table><thead><tr><th>Age</th><th>CORE</th><th>Bridge Cash</th><th>Plan balance</th></tr></thead><tbody>'+d.projection.map(r=>'<tr><td>'+r.age+'</td><td>'+m(r.closingCore)+'</td><td>'+m(r.closingCash)+'</td><td>'+m(r.planBalance)+'</td></tr>').join('')+'</tbody></table></div></details>'+
    '<p class="note">Modelled instructions, gross before tax. Verify against your actual account before executing. Confirming saves the calculated actions, not an executed transaction.</p>'+
    '<button class="primary" id="confirmLiveReview" type="button" '+($('livePractice').checked?'disabled':'')+'>Confirm &amp; save annual review</button>'+
    ($('livePractice').checked?' <span class="note">Practice mode — nothing will be recorded.</span>':'');
   $('confirmLiveReview').addEventListener('click',saveReview);
 }
 function saveReview(){
   if(!draft||$('livePractice').checked||context?.signature!==strategySignature()||context?.id!==project()?.id)return;
   const p=project();if(!p)return;
   if(records().some(r=>r.age===draft.age)){$('liveReviewError').textContent='A confirmed review already exists for this age. It will not be overwritten.';return;}
   const last=records().slice().sort((a,b)=>b.age-a.age)[0];
   if(last&&draft.age!==last.age+1){$('liveReviewError').textContent='Confirm reviews in consecutive age order; practice mode can be used for any year.';return;}
   if(last&&last.currency!==draft.currency){$('liveReviewError').textContent='The display currency differs from the previous confirmed review. Restore the previous currency before confirming.';return;}
   const prev=last?.strategy;
   const policyKey=p=>JSON.stringify({basics:Object.fromEntries(['cashTrigger','badYearRule','goodYearRule','saleMethod','weakPriorityEnabled','strongPriorityEnabled','cashTargetMode','cashTargetValue','cashRefillEnabled','cashRefillMaxMode','cashRefillMaxValue','cashFloorMode','cashFloor','distributionSurplusPolicy'].map(k=>[k,p?.basics?.[k]])),funds:(p?.funds||[]).map(f=>[f.id,f.value,!!f.defensiveReserve,salePriority(f.weakSalePriority),salePriority(f.strongSalePriority),f.distributionMode,f.distributionYield,f.distributionFrequency,f.distributionVariability,f.distributionEndAge])});
   const changed=prev&&policyKey(prev)!==policyKey(draft.strategy);
   if(!confirm((changed?'The loaded retirement strategy differs from your last confirmed review. Confirm this intentional strategy change.\n\n':'')+'Save the annual review at age '+draft.age+'? Verify that all actual opening balances and spending are correct. This records the proposed funding actions in this project.'))return;
   const record=cloneSimple(draft);record.confirmedAt=new Date().toISOString();
   p.liveReviews=[...records(),record];
   persistProjectStore(true);
   renderHistory();draft=null;$('confirmLiveReview').disabled=true;$('confirmLiveReview').textContent='Annual review saved';
 }
 details.addEventListener('toggle',()=>{if(details.open&&(!context||context.id!==project()?.id||context.signature!==strategySignature()))reset()});
 $('resetLiveReview').addEventListener('click',reset);
 $('calculateLiveReview').addEventListener('click',calculate);
 $('liveAge').addEventListener('change',updateYearFields);
 details.addEventListener('input',e=>{if(e.target.id!=='livePractice')invalidate()});
 $('livePractice').addEventListener('change',()=>{if(draft)renderOutput()});
 // Invalidate without silently overwriting a draft if the planned strategy changes.
 document.addEventListener('change',e=>{if(!details.contains(e.target)&&context&&context.signature!==strategySignature()){context=null;invalidate();}});
})();
