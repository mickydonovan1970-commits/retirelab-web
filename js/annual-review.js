(function(){
  let selectedAge = null;
  let roadmap = null;
  let roadmapMode = 'median';
  let exampleNumber = 1;
  let roadmapChartPoints = [];
  let roadmapChartHoverIndex = null;

  // Shared path, same review frequency, market shocks, expenses and income timing
  // as the Monte Carlo. Median uses zero shocks; Example uses a complete seeded path.
  function buildRoadmap(mode='median',example=1,anchor=null){
    const original=getInputs(),start=anchor?anchor.age:original.currentAge;
    const startingCore=Math.max(0,startingInvestablePot(original)-original.cashStart);
    const rawWeights=startingCore>0?fundDefs.map(f=>Math.max(0,+f.value||0)/startingCore):fundDefs.map(()=>1/fundDefs.length);
    const weightSum=retirementSum(rawWeights)||1,targetWeights=rawWeights.map(w=>w/weightSum);
    const initialInflation=anchor?Math.pow(1+original.inflMean,Math.max(0,start-original.currentAge)):1;
    const inp={...original,currentAge:start};
    if(anchor)inp.spending=anchor.spending/(inp.spendingIndex==='inflation'?initialInflation:1);
    const ctx=retirementContext(inp,targetWeights),rng=mulberry32(((inp.seed||1)+(Math.max(1,example)-1)*100003+620000)>>>0);
    const path=retirementPath(ctx,rng,anchor?anchor.funds:targetWeights.map(w=>startingCore*w),anchor?anchor.cash:Math.max(0,inp.cashStart),{
      median:mode==='median',trace:true,initialInflation,
      priorReturn:anchor?anchor.priorReturn:0,priorCore:anchor?anchor.priorCore:null,
      incomeFactors:anchor?inp.incomes.map(x=>x.start<start?Math.pow(1+inp.inflMean,Math.max(0,x.start-original.currentAge)):null):null,
      openingSpendingPot:anchor?.spendingPot||0,annuityAnchored:!!anchor,
      override:anchor?{spending:anchor.spending,large:anchor.large,income:anchor.income}:null
    });
    path.rows.forEach((row,i)=>{
      row.example=example;row.endAge=+(row.age+row.months.length/12).toFixed(8);
      row.incomeNames=anchor&&i===0?['Actual income']:[...inp.incomes.map(x=>x.name),...(inp.annuities||[]).map(a=>a.name+' (annuity)')];
      row.expenseNames=anchor&&i===0?['Reported planned and unexpected expenditures']:inp.expenses.map(x=>x.name);
    });
    return path.rows;
  }

  window.retireLabPlannedYear=age=>{
    const inp=getInputs(),month=Math.max(0,Math.round((age-inp.currentAge)*12));
    const inflation=Math.pow(1+inp.inflMean,month/12),factors=inp.incomes.map(x=>x.start<age?Math.pow(1+inp.inflMean,Math.max(0,x.start-inp.currentAge)):null);
    let normal=0,large=0,income=0;
    for(let k=0;k<Math.min(12,Math.max(0,Math.round((inp.endAge-age)*12)));k++){
      const b=retirementMonthBudget(inp,month+k,inflation,factors);
      normal+=b.normal;large+=retirementSum(b.expenses);income+=b.income+plannedAnnuityIncome(inp,month+k);
    }
    return {spend:{normal,large,total:normal+large},income};
  };
  window.retireLabRoadmapFromActuals=anchor=>buildRoadmap('median',1,anchor);

  function saleMethodText(isGood){
    const inp=getInputs();
    if(isGood===undefined){
      if(!inp.strongPriorityEnabled&&!inp.weakPriorityEnabled)return salePolicyText(inp,false);
      return 'Weak years: '+salePolicyText(inp,false)+'; strong years: '+salePolicyText(inp,true);
    }
    return salePolicyText(inp,isGood);
  }


  function roadmapEventsAtAge(row){
    const inp=getInputs(),events=[];
    row.expenseNames.forEach((name,i)=>{
      const amount=retirementSum(row.months.map(m=>m.expenses[i]||0));
      if(amount>.005)events.push({type:'expenditure',label:name,amount});
    });
    inp.incomes.forEach(income=>{
      if(income.start>=row.age-1e-8&&income.start<row.endAge-1e-8)events.push({type:'income',label:income.name||'Guaranteed income begins',amount:income.amount});
    });
    for(const ev of row.annuityEvents||[])events.push({type:ev.type==='maturity'?'income':'expenditure',label:ev.name+(ev.type==='maturity'?' — maturity':ev.type==='purchase'?' — purchase':' — purchase not funded'),amount:ev.amount});
    return events;
  }

  function chartCurrency(value){
    return typeof money==='function'?money(value):gbp(value);
  }

  function drawRoadmapChart(){
    const canvas=document.getElementById('roadmapWealthChart');
    const wrap=document.getElementById('roadmapChartWrap');
    const description=document.getElementById('roadmapJourneyDescription');
    if(!canvas||!wrap||!description)return;
    const rows=Array.isArray(roadmap)?roadmap:[];
    description.textContent=roadmapMode==='median'
      ?'Median Market — the zero-shock planning path. Each point is the end of the year beginning at the displayed age.'
      :`Example Lifetime ${exampleNumber} — a complete seeded monthly market and inflation sequence. Each point is the end of the displayed age-year.`;

    const cssWidth=Math.max(320,wrap.clientWidth);
    const cssHeight=Math.max(220,wrap.clientHeight);
    const dpr=Math.max(1,window.devicePixelRatio||1);
    canvas.width=Math.round(cssWidth*dpr);
    canvas.height=Math.round(cssHeight*dpr);
    const ctx=canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,cssWidth,cssHeight);

    if(!rows.length){
      ctx.fillStyle='#7d8795';ctx.font='12px Inter, system-ui, sans-serif';ctx.textAlign='center';
      ctx.fillText('Refresh the Roadmap to display the wealth journey.',cssWidth/2,cssHeight/2);
      roadmapChartPoints=[];return;
    }

    const pad={left:61,right:20,top:24,bottom:42};
    const plotW=cssWidth-pad.left-pad.right,plotH=cssHeight-pad.top-pad.bottom;
    const values=rows.map(row=>row.planBalance);
    const maximum=Math.max(...values,1),minimum=Math.min(...values,0),range=Math.max(1,maximum-minimum);
    const yMax=maximum+range*.12,yMin=minimum-range*.08,yRange=Math.max(1,yMax-yMin);
    const xFor=index=>pad.left+(rows.length<=1?plotW/2:index/(rows.length-1)*plotW);
    const yFor=value=>pad.top+(yMax-value)/yRange*plotH;

    ctx.lineWidth=1;ctx.font='10px Inter, system-ui, sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    for(let tick=0;tick<=4;tick++){
      const ratio=tick/4,y=pad.top+ratio*plotH,value=yMax-ratio*yRange;
      ctx.strokeStyle='rgba(119,130,145,.16)';ctx.beginPath();ctx.moveTo(pad.left,y);ctx.lineTo(cssWidth-pad.right,y);ctx.stroke();
      ctx.fillStyle=value<0?'#d45f68':'#778291';ctx.fillText(`${value<0?'-':''}£${Math.round(Math.abs(value)/1000)}k`,pad.left-8,y);
    }
    const zeroY=yFor(0);
    ctx.save();ctx.strokeStyle='rgba(190,93,101,.72)';ctx.lineWidth=1.3;ctx.setLineDash([6,5]);
    ctx.beginPath();ctx.moveTo(pad.left,zeroY);ctx.lineTo(cssWidth-pad.right,zeroY);ctx.stroke();ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='top';
    const labelEvery=rows.length>28?5:rows.length>18?3:rows.length>12?2:1;
    rows.forEach((row,index)=>{
      if(index%labelEvery!==0&&index!==rows.length-1)return;
      ctx.fillStyle='#778291';ctx.fillText(String(row.age),xFor(index),cssHeight-pad.bottom+12);
    });

    const gradient=ctx.createLinearGradient(0,pad.top,0,pad.top+plotH);
    gradient.addColorStop(0,'rgba(95,145,223,.20)');gradient.addColorStop(1,'rgba(95,145,223,0)');
    ctx.beginPath();
    rows.forEach((row,index)=>{const x=xFor(index),y=yFor(Math.max(0,row.planBalance));index===0?ctx.moveTo(x,y):ctx.lineTo(x,y)});
    ctx.lineTo(xFor(rows.length-1),zeroY);ctx.lineTo(xFor(0),zeroY);ctx.closePath();
    ctx.fillStyle=gradient;ctx.fill();

    ctx.lineWidth=2;ctx.lineJoin='round';ctx.lineCap='round';
    for(let index=1;index<rows.length;index++){
      const a=rows[index-1],b=rows[index];
      ctx.strokeStyle=(a.planBalance<0||b.planBalance<0)?'#d45f68':'#6f9ce0';
      ctx.beginPath();ctx.moveTo(xFor(index-1),yFor(a.planBalance));ctx.lineTo(xFor(index),yFor(b.planBalance));ctx.stroke();
    }

    roadmapChartPoints=rows.map((row,index)=>({x:xFor(index),y:yFor(row.planBalance),row,events:roadmapEventsAtAge(row)}));

    roadmapChartPoints.forEach(point=>{
      point.events.forEach((event,eventIndex)=>{
        const markerY=Math.max(pad.top+7,point.y-12-eventIndex*12);
        ctx.strokeStyle=event.type==='expenditure'?'rgba(179,154,120,.62)':'rgba(143,190,161,.62)';
        ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(point.x,point.y);ctx.lineTo(point.x,markerY);ctx.stroke();
        ctx.beginPath();ctx.arc(point.x,markerY,4.5,0,Math.PI*2);
        ctx.fillStyle=event.type==='expenditure'?'#b39a78':'#8fbea1';ctx.fill();
        ctx.strokeStyle='#101217';ctx.lineWidth=1.5;ctx.stroke();
      });
    });

    const selectedIndex=rows.findIndex(row=>row.age===selectedAge);
    if(selectedIndex>=0){
      const point=roadmapChartPoints[selectedIndex];
      ctx.strokeStyle='rgba(137,169,216,.32)';ctx.lineWidth=1;ctx.setLineDash([4,4]);
      ctx.beginPath();ctx.moveTo(point.x,pad.top);ctx.lineTo(point.x,pad.top+plotH);ctx.stroke();ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(point.x,point.y,5.5,0,Math.PI*2);ctx.fillStyle='#89a9d8';ctx.fill();
      ctx.strokeStyle='#dbe6f5';ctx.lineWidth=1.5;ctx.stroke();
    }
    if(Number.isInteger(roadmapChartHoverIndex)&&roadmapChartPoints[roadmapChartHoverIndex]){
      const point=roadmapChartPoints[roadmapChartHoverIndex];
      ctx.beginPath();ctx.arc(point.x,point.y,4.5,0,Math.PI*2);ctx.fillStyle='#dbe6f5';ctx.fill();
      ctx.strokeStyle='#6f9ce0';ctx.lineWidth=2;ctx.stroke();
    }
  }

  function chartPointFromEvent(event){
    const canvas=document.getElementById('roadmapWealthChart');
    if(!canvas||!roadmapChartPoints.length)return null;
    const rect=canvas.getBoundingClientRect();
    const clientX=event.touches?.[0]?.clientX??event.clientX;
    const x=clientX-rect.left;
    let best=null,bestDistance=Infinity;
    roadmapChartPoints.forEach((point,index)=>{
      const distance=Math.abs(point.x-x);
      if(distance<bestDistance){bestDistance=distance;best={...point,index}}
    });
    return best;
  }

  function showRoadmapTooltip(point){
    const tooltip=document.getElementById('roadmapChartTooltip');
    const wrap=document.getElementById('roadmapChartWrap');
    if(!tooltip||!wrap||!point)return;
    const eventLines=point.events.map(event=>
      `<span class="roadmap-tooltip-event">${event.type==='expenditure'?'Planned expenditure':'Income begins'}: ${escapeRoadmap(event.label)}${Number.isFinite(event.amount)?` · ${chartCurrency(event.amount)}`:''}</span>`
    ).join('');
    const shortfallLine=point.row.cumulativeUnfunded>0
      ?`<span class="roadmap-tooltip-event roadmap-tooltip-shortfall">Cumulative unfunded expenditure: ${chartCurrency(point.row.cumulativeUnfunded)}</span>`
      :'';
    tooltip.innerHTML=`<strong>Age ${point.row.age}–${point.row.endAge}</strong><span class="roadmap-tooltip-value">${chartCurrency(point.row.planBalance)}</span><span class="roadmap-tooltip-event">Plan balance at end of this year</span><span class="roadmap-tooltip-event">Remaining investment portfolio: ${chartCurrency(point.row.closingPortfolio)}</span>${shortfallLine}${eventLines}`;
    tooltip.classList.remove('hidden');
    const left=Math.min(wrap.clientWidth-tooltip.offsetWidth-8,Math.max(8,point.x+12));
    const top=Math.min(wrap.clientHeight-tooltip.offsetHeight-8,Math.max(8,point.y-18));
    tooltip.style.left=`${left}px`;tooltip.style.top=`${top}px`;
  }

  function hideRoadmapTooltip(){
    document.getElementById('roadmapChartTooltip')?.classList.add('hidden');
    roadmapChartHoverIndex=null;drawRoadmapChart();
  }

  function setMode(mode){
    roadmapMode=mode;
    roadmapModeMedian.classList.toggle('active',mode==='median');
    roadmapModeExample.classList.toggle('active',mode==='example');
    roadmapExampleControls.classList.toggle('hidden',mode!=='example');
    refreshAnnualReview.textContent=mode==='median'?'Refresh median roadmap':'Refresh example lifetime';
    roadmap=null;
    refreshRoadmap();
  }

  function renderAgeStrip(){
    const inp=getInputs(),months=Math.max(1,Math.round((inp.endAge-inp.currentAge)*12));
    const ages=Array.from({length:Math.ceil(months/12)},(_,i)=>inp.currentAge+i);
    if(selectedAge===null||!ages.includes(selectedAge))selectedAge=ages[0];
    annualAgeStrip.innerHTML='';
    for(const age of ages){
      const button=document.createElement('button');button.type='button';
      button.className='annual-age-button'+(age===selectedAge?' active':'');
      button.textContent=Number(age.toFixed(2));
      button.addEventListener('click',()=>{selectedAge=age;renderAgeStrip();renderAnnualReview()});
      annualAgeStrip.appendChild(button);
    }
  }

  function setDistributionRoadmapLabels(row){
    const monthly=!!row?.monthly,staged=!!row?.staged;
    document.getElementById('arDistributionFundingRow').classList.toggle('hidden',!staged);
    document.getElementById('arDistributionFundingLabel').textContent=monthly?'Received payouts used for spending':'Expected payout funding at review';
    document.getElementById('arWithdrawalLabel').textContent=monthly?'Portfolio withdrawals during year':'Planned year-start withdrawal';
    document.getElementById('arActionsTitle').textContent=monthly?'Financial actions during the year':'Year Start Financial Actions';
    document.getElementById('arActionsIntro').textContent=monthly?'Each month uses the rolling 12-month strategy review.':'Transfer the planned spending cash once, using the preceding CORE return.';
    document.getElementById('arSalesTitle').textContent=monthly?'Projected CORE sales during year':'Projected CORE sales (initial + any top-ups)';
    document.getElementById('arOpeningHeader').textContent=monthly?'Start of year':'After annual funding';
    document.getElementById('arMovementHeader').textContent='Movement during year';
    arPortfolioExplanation.textContent=monthly?'Withdrawals take place monthly, following the selected rules. Only remaining invested assets carry forward.':'Prefunded spending cash has left the investment portfolio. Any unused amount carries into next year’s spending budget without interest; it is not Bridge Cash or invested wealth.';
    document.getElementById('arMonthlyFunding').classList.add('hidden');
    document.getElementById('arOpeningSpendingRow').classList.toggle('hidden',!row||monthly||row.openingSpendingPot<=.005);
    document.getElementById('arOpeningSpending').textContent=gbp(row?.openingSpendingPot||0);
  }

  function resetRoadmapDisplay(age){
    setDistributionRoadmapLabels(null);
    const {spend,income}=window.retireLabPlannedYear(age);
    arNormalSpend.textContent=gbp(spend.normal);
    arLargeSpend.textContent=gbp(spend.large);
    arTotalSpend.textContent=gbp(spend.total);
    arIncome.textContent=gbp(income);
    arWithdrawal.textContent=gbp(Math.max(0,spend.total-income));
    arPortfolio.textContent='Refresh roadmap';
    arCash.textContent=arCore.textContent=arCashTarget.textContent=arCoreSale.textContent=arClosingPortfolio.textContent='—';
    arClosingCash.textContent=arClosingCore.textContent='—';
    arShortfallRow?.classList.add('hidden');
    if(window.arOpeningShortfall)arOpeningShortfall.textContent=arShortfallMovement.textContent=arClosingShortfall.textContent=arShortfallChange.textContent='—';
    arPortfolioMovement.textContent=arCashMovement.textContent=arCoreMovement.textContent='—';
    arPortfolioChange.textContent=arCashChange.textContent=arCoreChange.textContent='—';
    arCashPct.textContent=arCorePct.textContent='—';
    arCashBar.style.width=arCoreBar.style.width='0%';
    arYearBadge.classList.remove('good-year','weak-year');
    arYearBadge.textContent='—';
    arPriorReturn.textContent='Previous CORE return —';
    arModeSource.textContent=roadmapMode==='median'?'Median assumptions':`Example Lifetime ${exampleNumber}`;
    document.getElementById('arDistributionNote')?.classList.add('hidden');
    arPlanExplanation.textContent='Refresh the roadmap to apply the withdrawal strategy year by year.';
    arActionExplanation.textContent='The roadmap will decide how much comes from cash and CORE using the selected trigger and funding rules.';
    arActionStatus.className='roadmap-action-status';
    arActionStatus.textContent='Waiting for roadmap';
    arFinancialActions.innerHTML='<div class="roadmap-action-row"><span class="roadmap-action-check">—</span><span>Refresh the roadmap to calculate this year\'s actions.</span></div>';
    arCoreSalesToggle.classList.add('hidden');
    arCoreSalesToggle.setAttribute('aria-expanded','false');
    arCoreSalesPanel.classList.add('hidden');
    arTotalCoreSale.textContent=arCoreForSpending.textContent=arCoreForRefill.textContent=arCoreSaleTotalDetail.textContent='—';
    arFundSales.innerHTML='<div class="annual-empty">Refresh the roadmap to calculate fund sales.</div>';
    arSalesExplanation.textContent=`Fund instructions will follow the Strategy setting: ${saleMethodText()}.`;
    drawRoadmapChart();
  }

  function signedGBP(value){
    if(Math.abs(value)<.005)return gbp(0);
    return `${value>0?'+':'−'}${gbp(Math.abs(value))}`;
  }

  function changeClass(value){
    if(Math.abs(value)<.005)return 'roadmap-neutral';
    return value>0?'roadmap-positive':'roadmap-negative';
  }

  function movementLines(items){
    return items.filter(item=>Math.abs(item.value)>.005).map(item=>
      `<div class="roadmap-movement-line"><span>${item.label}</span><strong class="${changeClass(item.value)}">${signedGBP(item.value)}</strong></div>`
    ).join('')||'<span class="roadmap-neutral">No movement</span>';
  }

  function renderChange(element,value,opening){
    const percentage=opening>0?value/opening:0;
    element.className=`roadmap-change ${changeClass(value)}`;
    element.innerHTML=`<strong>${signedGBP(value)}</strong><small>${percentage>0?'+':''}${(percentage*100).toFixed(1)}%</small>`;
  }

  function escapeRoadmap(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function renderFundingSchedule(row){
    const months=row.months,activeIncomes=row.incomeNames.map((name,i)=>({name,i})).filter(x=>months.some(m=>(m.incomeReceived[x.i]||0)>.005));
    const expenseItems=row.expenseNames.map((name,i)=>({name,values:months.map(m=>m.expenses[i]||0)})).filter(x=>retirementSum(x.values)>.005);
    const detail=document.getElementById('arMonthlyFunding');detail.classList.remove('hidden');
    const oneOff=document.getElementById('arNamedExpenses');
    oneOff.innerHTML=expenseItems.length?'<h4>One-off / planned expenditure</h4>'+expenseItems.map(e=>`<div class="roadmap-movement-line"><span>${escapeRoadmap(e.name)} <small class="note">· ${e.values.map((v,i)=>v>.005?'Month '+(i+1):'').filter(Boolean).join(', ')}</small></span><strong>${gbp(retirementSum(e.values))}</strong></div>`).join(''):'';
    oneOff.classList.toggle('hidden',!expenseItems.length);
    const cols=[];
    if(row.staged)cols.push({name:'Dividend income',v:m=>m.used});
    activeIncomes.forEach(x=>cols.push({name:x.name,v:m=>m.incomes[x.i]||0}));
    if(!row.monthly)cols.push({name:'Annual spending cash',v:m=>m.potUsed});
    if(row.monthly||row.topupCore>.005)cols.push({name:row.monthly?'CORE drawdown':'Extra CORE',v:m=>m.fromCore});
    if(row.monthly||row.topupCash>.005)cols.push({name:row.monthly?'Bridge Cash drawdown':'Extra Bridge Cash',v:m=>m.fromCash});
    cols.push({name:'Total funded',v:m=>m.funded});
    if(months.some(m=>m.unfunded>.005))cols.push({name:'Shortfall',v:m=>m.unfunded,warning:true});
    const header=document.getElementById('arMonthlyFundingHead');
    header.innerHTML='<tr><th>Month</th>'+cols.map(c=>`<th>${escapeRoadmap(c.name)}</th>`).join('')+'</tr>';
    const cells=m=>cols.map(c=>`<td${c.warning&&c.v(m)>.005?' class="roadmap-negative"':''}>${gbp(c.v(m))}</td>`).join('');
    document.getElementById('arMonthlyFundingRows').innerHTML=months.map(m=>`<tr><td>Month ${m.month}${retirementSum(m.expenses)>.005?'<small class="note"> · '+gbp(retirementSum(m.expenses))+' planned</small>':''}</td>${cells(m)}</tr>`).join('');
    document.getElementById('arMonthlyFundingFoot').innerHTML='<tr><th>Annual total</th>'+cols.map(c=>`<th${c.warning?' class="roadmap-negative"':''}>${gbp(retirementSum(months.map(c.v)))}</th>`).join('')+'</tr>';
    document.getElementById('arMonthlyFundingNote').textContent=row.monthly?'Figures are the amounts used for lifestyle and planned expenditure. The CORE and Bridge Cash columns represent actual projected monthly withdrawals.':'Figures are amounts used for spending. Annual spending cash comes from the one transfer above; only exceptional additional withdrawals appear as extra CORE or Bridge Cash.';
    document.getElementById('arSpendingCashNote').textContent=row.monthly?'':`Spending cash transferred at review: ${gbp(row.plannedCash+row.plannedCore)}. Unused spending cash carried forward: ${gbp(row.closingSpendingPot)} (outside invested wealth).`;
    document.getElementById('arPayoutDetail').classList.toggle('hidden',!row.staged);
    document.getElementById('arPayoutRows').innerHTML=row.staged?months.map(m=>`<tr><td>Month ${m.month}</td><td>${gbp(m.paid)}</td><td>${gbp(m.used)}</td><td>${gbp(m.available)}</td></tr>`).join(''):'';
  }

  function renderAnnualReview(){
    const age=selectedAge??getInputs().currentAge;
    annualReviewAgeDisplay.textContent=`Age ${age}`;
    const row=roadmap?.find(item=>item.age===age);
    const annEvents=document.getElementById('annuityRoadmapEvents');
    if(annEvents){annEvents.classList.toggle('hidden',!row||!(row.annuityEvents?.length||row.annuityIncome>0||row.annuityOutstanding>0));annEvents.innerHTML=row?'<strong>Annuity contracts</strong><div class="note">Income '+gbp(row.annuityIncome||0)+' · remaining maturity capital '+gbp(row.annuityOutstanding||0)+'</div>'+((row.annuityEvents||[]).map(e=>'<div class="roadmap-movement-line"><span>'+escapeRoadmap(e.name)+' · age '+Number(e.age.toFixed(2))+' · '+(e.type==='maturity'?'maturity received':e.type==='purchase'?'purchase':'purchase failed — no contract payments')+'</span><strong>'+gbp(e.amount)+'</strong></div>').join('')):'';}
    if(!row){resetRoadmapDisplay(age);return}

    arNormalSpend.textContent=gbp(row.normal);
    arLargeSpend.textContent=gbp(row.large);
    arTotalSpend.textContent=gbp(row.totalSpend);
    arIncome.textContent=gbp(row.income);
    setDistributionRoadmapLabels(row);
    arWithdrawal.textContent=gbp(row.monthly?row.withdrawal:row.requested);
    document.getElementById('arDistributionFunding').textContent=gbp(row.monthly?row.distributionsUsed:row.forecastOffset);
    arPortfolio.textContent=gbp(row.fundedPortfolio);
    arCash.textContent=gbp(row.fundedCash);
    arCore.textContent=gbp(row.fundedCore);
    arCashTarget.textContent=gbp(row.monthly?row.fromCash:row.plannedCash);
    arCoreSale.textContent=gbp(row.monthly?row.fromCore:row.plannedCore);
    arClosingPortfolio.textContent=gbp(row.closingPortfolio);
    arClosingCash.textContent=gbp(row.closingCash);
    arClosingCore.textContent=gbp(row.closingCore);
    if(row.cumulativeUnfunded>.005||row.openingUnfunded>.005){
      arShortfallRow.classList.remove('hidden');
      arOpeningShortfall.textContent=row.openingUnfunded>0?`−${gbp(row.openingUnfunded)}`:gbp(0);
      arShortfallMovement.innerHTML=movementLines([{label:'New unmet spending',value:-row.unfunded},{label:'Arrears repaid',value:Math.max(0,row.openingUnfunded+row.unfunded-row.cumulativeUnfunded)}]);
      arClosingShortfall.textContent=`−${gbp(row.cumulativeUnfunded)}`;
      renderChange(arShortfallChange,-(row.cumulativeUnfunded-row.openingUnfunded),Math.max(1,row.openingUnfunded));
    }else{
      arShortfallRow.classList.add('hidden');
    }

    const portfolioChange=row.closingPortfolio-row.fundedPortfolio;
    const cashChange=row.closingCash-row.fundedCash;
    const coreChange=row.closingCore-row.fundedCore;
    const spendingCore=row.monthly?row.fromCore:row.topupCore,spendingCash=row.monthly?row.fromCash:row.topupCash;
    arPortfolioMovement.innerHTML=movementLines([
      {label:'Investment & cash return',value:row.annualGain+row.cashInterest},
      {label:'Payouts used for spending',value:-row.distributionsUsed},
      {label:'Payouts used for arrears',value:-row.distributionArrears},
      {label:row.monthly?'Portfolio withdrawals':'Extra withdrawals',value:-(spendingCore+spendingCash)},
      {label:'Other income surplus',value:row.surplus},
      {label:'Annuity maturity cash received',value:row.annuityMaturity||0},
      {label:'Arrears paid from maturity cash',value:-(row.annuityMaturityArrears||0)},
      {label:'Annuity capital purchased',value:-(row.annuityPurchase||0)}
    ]);
    arCashMovement.innerHTML=movementLines([
      {label:'Cash interest',value:row.cashInterest},
      {label:'Annuity maturity cash received',value:row.annuityMaturity||0},
      {label:'Arrears paid from maturity cash',value:-(row.annuityMaturityArrears||0)},
      {label:'Annuity purchase from cash',value:-(row.annuityPurchaseCash||0)},
      {label:row.monthly?'Spending withdrawals':'Extra withdrawals',value:-spendingCash},
      {label:'Other income surplus',value:row.surplus},
      {label:'Unused payouts at year end',value:row.distributionBridge},
      {label:'Bridge Cash refills',value:row.monthly?row.cashRefill:0}
    ]);
    arCoreMovement.innerHTML=movementLines([
      {label:'Annuity purchase from CORE',value:-(row.annuityPurchaseCore||0)},
      {label:'Investment return',value:row.annualGain},
      {label:'Distributions paid out',value:-row.distributions},
      {label:row.monthly?'Sales for spending':'Extra sales',value:-spendingCore},
      {label:'Surplus payouts reinvested',value:row.distributionReinvested},
      {label:'Bridge Cash refills',value:row.monthly?-row.cashRefill:0}
    ]);
    renderChange(arPortfolioChange,portfolioChange,row.fundedPortfolio);
    renderChange(arCashChange,cashChange,row.fundedCash);
    renderChange(arCoreChange,coreChange,row.fundedCore);

    const reviewCash=row.monthly?row.fromCash:row.plannedCash,reviewCore=row.monthly?row.fromCore:row.plannedCore;
    const fundingTotal=Math.max(0,reviewCash+reviewCore);
    const cashPct=fundingTotal>0?reviewCash/fundingTotal*100:0;
    const corePct=fundingTotal>0?reviewCore/fundingTotal*100:0;
    arCashPct.textContent=`${cashPct.toFixed(0)}% of portfolio funding`;
    arCorePct.textContent=`${corePct.toFixed(0)}% of portfolio funding`;
    arCashBar.style.width=`${cashPct}%`;
    arCoreBar.style.width=`${corePct}%`;

    arYearBadge.classList.remove('good-year','weak-year');
    arYearBadge.classList.add(row.isGood?'good-year':'weak-year');
    arYearBadge.textContent=row.monthly?'Monthly reviews':row.isGood?'Good year rule':'Weak year rule';
    arPriorReturn.textContent=row.monthly?`${row.strongMonths} strong / ${row.reviewCount-row.strongMonths} weak months`:`Previous CORE return ${pct(row.priorReturn)}`;
    arModeSource.textContent=roadmapMode==='median'? `Median year return ${pct(row.annualReturn)}`:`Example ${exampleNumber} · this year ${pct(row.annualReturn)} · inflation ${pct(row.inflationRate)}`;
    arPlanExplanation.textContent=row.monthly?'Each month uses received income and payouts first, then the rolling review determines withdrawals.':'At the review, forecast income and payout timing determine how much spending cash to transfer. Future payments are not guaranteed; extra withdrawals are only made if that cash runs short.';
    const dNote=document.getElementById('arDistributionNote');
    dNote.classList.toggle('hidden',!row.staged);
    dNote.textContent=row.staged?'Projected payouts: '+gbp(row.distributions)+' received · '+gbp(row.distributionsUsed)+' used for expenditure'+(row.distributionArrears>.005?' · '+gbp(row.distributionArrears)+' used for arrears':'')+' · '+gbp(row.distributionBridge+row.distributionReinvested)+' unused at year end ('+(getInputs().distributionSurplusPolicy==='reinvest'?'reinvested':'added to Bridge Cash')+'). Payouts are not guaranteed.':'';
    renderFundingSchedule(row);
    const triggerText=`${(getInputs().trigger*100).toFixed(1)}%`;
    let actionText=row.monthly?`The rolling 12-month return is checked each month against the ${triggerText} trigger. The schedule uses ${row.strongMonths} strong and ${row.reviewCount-row.strongMonths} weak reviews.`:`The preceding CORE return is ${pct(row.priorReturn)}, ${row.isGood?'above':'at or below'} the ${triggerText} trigger. Transfer ${gbp(row.plannedCash+row.plannedCore)} at the review using the selected rules.`;
    if(row.topupCash+row.topupCore>.005)actionText+=` Projected extra withdrawals total ${gbp(row.topupCash+row.topupCore)} if receipts fall short.`;
    if(row.unfunded>.005)actionText+=` ${gbp(row.unfunded)} of expenditure could not be funded when due.`;
    arActionExplanation.textContent=actionText;

    arActionStatus.className=`roadmap-action-status ${row.cumulativeUnfunded>.005||row.topupCash+row.topupCore>.005?'shortfall-year':(row.isGood?'good-year':'weak-year')}`;
    arActionStatus.textContent=row.cumulativeUnfunded>.005?`Plan shortfall · ${gbp(row.cumulativeUnfunded)} unfunded`:row.monthly?`${row.reviewCount} monthly reviews`:row.topupCash+row.topupCore>.005?'Potential in-year top-up':row.isGood?'Strong year':'Weak year';
    const actionRows=[];
    if(!row.monthly){
      actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Transfer annual spending cash</b><small>${gbp(row.plannedCash)} from Bridge Cash and ${gbp(row.plannedCore)} from CORE${row.openingSpendingPot>.005?' · '+gbp(row.openingSpendingPot)+' already available':''}</small></span><strong>${gbp(row.plannedCash+row.plannedCore)}</strong></div>`);
      if(row.requested-row.plannedCash-row.plannedCore>.01)actionRows.push(`<div class="roadmap-action-row roadmap-action-shortfall"><span class="roadmap-action-check">!</span><span><b>Initial funding target not fully met</b><small>Later income may cover part of the gap.</small></span><strong>${gbp(row.requested-row.plannedCash-row.plannedCore)}</strong></div>`);
      if(row.topupCash+row.topupCore>.005)actionRows.push(`<div class="roadmap-action-row roadmap-action-shortfall"><span class="roadmap-action-check">!</span><span><b>Possible extra withdrawal during year</b><small>${gbp(row.topupCash)} from Bridge Cash · ${gbp(row.topupCore)} from CORE. Not part of the initial transfer.</small></span><strong>${gbp(row.topupCash+row.topupCore)}</strong></div>`);
    }else actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Fund monthly needs</b><small>${gbp(row.fromCash)} from Bridge Cash and ${gbp(row.fromCore)} from CORE</small></span><strong>${gbp(row.fromCash+row.fromCore)}</strong></div>`);
    if(row.cashRefill>.005)actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Refill Bridge Cash</b><small>${row.monthly?'Refills across monthly reviews':'At the year-start review'}</small></span><strong>${gbp(row.cashRefill)}</strong></div>`);
    if(row.unfunded>.005)actionRows.push(`<div class="roadmap-action-row roadmap-action-shortfall"><span class="roadmap-action-check">!</span><span><b>Unable to fund expenditure when due</b><small>Cumulative unfunded balance ${gbp(row.cumulativeUnfunded)}</small></span><strong>−${gbp(row.unfunded)}</strong></div>`);
    if(row.distributionBridge+row.distributionReinvested>.005)actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>${row.distributionReinvested>.005?'Reinvest unused payouts':'Add unused payouts to Bridge Cash'}</b><small>At year end only</small></span><strong>${gbp(row.distributionBridge+row.distributionReinvested)}</strong></div>`);
    arFinancialActions.innerHTML=actionRows.join('');

    arTotalCoreSale.textContent=gbp(row.totalCoreSale);
    document.getElementById('arCoreSpendingLabel').textContent=row.monthly?'For monthly spending':'Initial spending sale';
    document.getElementById('arCoreExtraRow').classList.toggle('hidden',row.monthly||row.topupCore<=.005);
    document.getElementById('arCoreExtra').textContent=gbp(row.topupCore);
    arCoreForSpending.textContent=gbp(row.monthly?row.fromCore:row.plannedCore);
    arCoreForRefill.textContent=gbp(row.cashRefill);
    arCoreSaleTotalDetail.textContent=gbp(row.totalCoreSale);
    arFundSales.innerHTML='';
    if(row.totalCoreSale<=.005){
      arCoreSalesToggle.classList.add('hidden');
      arCoreSalesPanel.classList.add('hidden');
      arCoreSalesToggle.setAttribute('aria-expanded','false');
      arFundSales.innerHTML='<div class="annual-empty">No CORE sale indicated for this year.</div>';
    }else{
      arCoreSalesToggle.classList.remove('hidden');
      const colours=typeof portfolioPieColours==='function'?portfolioPieColours(fundDefs.length+1).slice(1):fundDefs.map(()=> '#5f91df');
      fundDefs.forEach((fund,index)=>{
        const saleRow=document.createElement('div');
        saleRow.className='annual-sale-row';
        saleRow.innerHTML=`<span class="annual-sale-dot" style="background:${colours[index%colours.length]}"></span><span class="annual-sale-name">${escapeRoadmap(fund.name)}${!row.monthly&&row.topupSales[index]>.005?'<small class="note"> · extra during year '+gbp(row.topupSales[index])+'</small>':''}</span><span class="annual-sale-value">${gbp(row.monthly?row.sales[index]:row.plannedSales[index])}</span>`;
        arFundSales.appendChild(saleRow);
      });
    }
    arSalesExplanation.textContent=row.monthly?`Sales follow the applicable monthly review rules. Total fund sales: ${gbp(row.totalCoreSale)}.`:`Initial sales (including any refill) total ${gbp(row.plannedCore+row.cashRefill)}; projected extra sales total ${gbp(row.topupCore)}. They follow the locked annual strategy: ${saleMethodText(row.isGood)}.`;
    drawRoadmapChart();
  }

  function refreshRoadmap(){
    if(!validateAnnuitiesForRun())return;
    if(!allocationIsValid()){alert('Adjust or normalise the CORE allocation before generating the Roadmap.');return;}
    refreshAnnualReview.disabled=true;
    refreshAnnualReview.textContent=roadmapMode==='median'?'Calculating median path…':'Generating example lifetime…';
    setTimeout(()=>{
      try{
        roadmap=buildRoadmap(roadmapMode,exampleNumber);
        renderAgeStrip();
        renderAnnualReview();
      }catch(error){
        console.error(error);
        alert('The Roadmap could not be calculated. Please check the model inputs.');
      }finally{
        refreshAnnualReview.disabled=false;
        refreshAnnualReview.textContent=roadmapMode==='median'?'Refresh median roadmap':'Refresh example lifetime';
      }
    },30);
  }

  arWhyButton.addEventListener('click',()=>{
    arWhyPanel.classList.toggle('hidden');
    arWhyButton.textContent=arWhyPanel.classList.contains('hidden')?'Why?':'Hide why';
  });
  roadmapModeMedian.addEventListener('click',()=>setMode('median'));
  roadmapModeExample.addEventListener('click',()=>setMode('example'));
  previousRoadmapSeed.addEventListener('click',()=>{
    exampleNumber=Math.max(1,exampleNumber-1);
    roadmapSeedNumber.value=exampleNumber;
    if(roadmapMode!=='example')setMode('example');else refreshRoadmap();
  });
  nextRoadmapSeed.addEventListener('click',()=>{
    exampleNumber+=1;
    roadmapSeedNumber.value=exampleNumber;
    if(roadmapMode!=='example')setMode('example');else refreshRoadmap();
  });
  roadmapSeedNumber.addEventListener('change',()=>{
    exampleNumber=Math.max(1,Math.floor(+roadmapSeedNumber.value||1));
    roadmapSeedNumber.value=exampleNumber;
    if(roadmapMode!=='example')setMode('example');else refreshRoadmap();
  });
  arCoreSalesToggle?.addEventListener('click',()=>{
    const open=arCoreSalesToggle.getAttribute('aria-expanded')==='true';
    arCoreSalesToggle.setAttribute('aria-expanded',String(!open));
    arCoreSalesPanel.classList.toggle('hidden',open);
  });

  refreshAnnualReview.addEventListener('click',refreshRoadmap);

  const roadmapCanvas=document.getElementById('roadmapWealthChart');
  roadmapCanvas?.addEventListener('mousemove',event=>{
    const point=chartPointFromEvent(event);if(!point)return;
    roadmapChartHoverIndex=point.index;drawRoadmapChart();showRoadmapTooltip(point);
  });
  roadmapCanvas?.addEventListener('mouseleave',hideRoadmapTooltip);
  roadmapCanvas?.addEventListener('click',event=>{
    const point=chartPointFromEvent(event);if(!point)return;
    selectedAge=point.row.age;renderAgeStrip();renderAnnualReview();showRoadmapTooltip(point);
  });
  roadmapCanvas?.addEventListener('touchstart',event=>{
    const point=chartPointFromEvent(event);if(!point)return;
    event.preventDefault();roadmapChartHoverIndex=point.index;selectedAge=point.row.age;
    renderAgeStrip();renderAnnualReview();showRoadmapTooltip(point);
  },{passive:false});
  window.addEventListener('resize',()=>requestAnimationFrame(drawRoadmapChart));

  window.invalidateAnnuityRoadmap=()=>{roadmap=null;renderAgeStrip();renderAnnualReview();};
  document.addEventListener('input',event=>{
    if(event.target.closest('[data-panel="annual-review"]'))return;
    roadmap=null;renderAgeStrip();renderAnnualReview();
  });
  document.addEventListener('change',event=>{
    if(event.target.closest('[data-panel="annual-review"]'))return;
    roadmap=null;renderAgeStrip();renderAnnualReview();
  });

  setTimeout(()=>{renderAgeStrip();renderAnnualReview()},400);
})();
