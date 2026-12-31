(function(){
  let selectedAge = null;
  let roadmap = null;
  let roadmapMode = 'median';
  let exampleNumber = 1;
  let roadmapChartPoints = [];
  let roadmapChartHoverIndex = null;

  function clampLocal(value,min,max){return Math.min(max,Math.max(min,value))}

  function applyFundSale(funds,amount,method,targetWeights){
    const sales=funds.map(()=>0);
    let remaining=Math.max(0,amount);
    if(remaining<=.005)return sales;

    if(method==='equal'){
      let active=funds.map((value,index)=>value>.005?index:null).filter(index=>index!==null);
      while(remaining>.005&&active.length){
        const each=remaining/active.length;
        const next=[];
        active.forEach(index=>{
          const take=Math.min(each,funds[index]);
          funds[index]-=take;
          sales[index]+=take;
          remaining-=take;
          if(funds[index]>.005)next.push(index);
        });
        active=next;
      }
      return sales;
    }

    if(method==='proportional'){
      const total=funds.reduce((sum,value)=>sum+value,0);
      if(total<=0)return sales;
      const requested=Math.min(amount,total);
      funds.forEach((value,index)=>{
        const take=Math.min(value,requested*value/total);
        funds[index]-=take;
        sales[index]+=take;
        remaining-=take;
      });
      return sales;
    }

    while(remaining>.005&&funds.reduce((sum,value)=>sum+value,0)>.005){
      const total=funds.reduce((sum,value)=>sum+value,0);
      let best=0,bestOver=-Infinity;
      funds.forEach((value,index)=>{
        const overweight=value/total-targetWeights[index];
        if(value>.005&&overweight>bestOver){best=index;bestOver=overweight}
      });
      const take=Math.min(remaining,funds[best]);
      funds[best]-=take;
      sales[best]+=take;
      remaining-=take;
    }
    return sales;
  }

  function fundWithdrawal(funds,requested,method,targetWeights){
    const available=funds.reduce((sum,value)=>sum+value,0);
    const amount=Math.min(Math.max(0,requested),available);
    return {amount,sales:applyFundSale(funds,amount,method,targetWeights)};
  }

  function defensiveWithdrawal(funds,requested){
    const sales=funds.map(()=>0);
    const indexes=fundDefs.map((fund,index)=>fund.defensiveReserve?index:null).filter(index=>index!==null&&funds[index]>.005);
    const available=indexes.reduce((sum,index)=>sum+funds[index],0);
    const amount=Math.min(Math.max(0,requested),available);
    if(amount<=.005)return {amount:0,sales};
    indexes.forEach(index=>{const take=Math.min(funds[index],amount*funds[index]/available);funds[index]-=take;sales[index]+=take});
    return {amount,sales};
  }

  function correlatedAnnualNormals(rng,count){
    const L=cholesky(buildCorrelationMatrix());
    const z=Array.from({length:count},()=>randn(rng));
    const correlated=Array(count).fill(0);
    for(let i=0;i<count;i++)for(let k=0;k<=i;k++)correlated[i]+=L[i][k]*z[k];
    return correlated;
  }

  function yearlyFundReturns(mode,rng){
    if(mode==='median'){
      return fundDefs.map(fund=>{
        const mu=(+fund.ret||0)/100;
        const vol=Math.max(0,(+fund.vol||0)/100);
        return Math.exp(mu-.5*vol*vol)-1;
      });
    }
    const shocks=correlatedAnnualNormals(rng,fundDefs.length);
    return fundDefs.map((fund,index)=>{
      const mu=(+fund.ret||0)/100;
      const vol=Math.max(0,(+fund.vol||0)/100);
      return Math.exp(mu-.5*vol*vol+vol*shocks[index])-1;
    });
  }

  function spendingForYear(inp,age,inflationIndex){
    const normal=inp.spending*(inp.spendingIndex==='inflation'?inflationIndex:1);
    const large=inp.expenses.reduce((sum,e)=>{
      if(age+1e-9<e.start||age>=e.start+e.term-1e-9)return sum;
      const annual=e.term<=1?e.amount:e.amount/e.term;
      return sum+annual*(e.indexed?inflationIndex:1);
    },0);
    return {normal,large,total:normal+large};
  }

  function incomeForYear(inp,age,inflationIndex,incomeStartFactors){
    return inp.incomes.reduce((sum,x,index)=>{
      if(age+1e-9<x.start||age>x.end)return sum;
      if(incomeStartFactors[index]===null)incomeStartFactors[index]=inflationIndex;
      const startingAmount=x.basis==='today'?x.amount*incomeStartFactors[index]:x.amount;
      const indexed=Math.pow(1+x.index/100,Math.max(0,age-x.start));
      return sum+startingAmount*indexed;
    },0);
  }

  // Shared annual funding calculation: planning roadmaps and actual annual reviews.
  function calculateAnnualFunding(inp,openingFunds,openingCash,spend,income,priorReturn,priorGain,priorReviewCore,targetWeights,openingUnfunded=0){
    let funds=openingFunds.slice(),cash=openingCash,cumulativeUnfunded=openingUnfunded;
      let need=Math.max(0,spend.total-income);
      let surplus=Math.max(0,income-spend.total);
      if(surplus>0&&cumulativeUnfunded>0){
        const arrearsPaid=Math.min(surplus,cumulativeUnfunded);
        cumulativeUnfunded-=arrearsPaid;
        surplus-=arrearsPaid;
      }
      cash+=surplus;

      const isGood=priorReturn>inp.trigger;
      let fromCash=0;
      let fromCore=0;
      let cashRefill=0;
      const sales=funds.map(()=>0);
      const portfolioBeforeFunding=funds.reduce((sum,value)=>sum+value,0)+cash;
      const floor=bridgeCashFloor(inp,portfolioBeforeFunding);
      let coreBudget=0;
      if(isGood){
        if(inp.goodYearRule==='trigger_amount')coreBudget=Math.max(0,inp.trigger*priorReviewCore);
        else if(inp.goodYearRule==='actual_gain')coreBudget=Math.max(0,priorGain);
        else coreBudget=Infinity;
      }

      const takeCash=(requested,respectFloor=true)=>{
        const available=respectFloor?Math.max(0,cash-floor):Math.max(0,cash);
        const taken=Math.min(Math.max(0,requested),available);
        cash-=taken;
        return taken;
      };
      const takeCore=(requested,purpose='spending')=>{
        const usePriority=isGood?inp.strongPriorityEnabled:inp.weakPriorityEnabled;
        let result;
        if(usePriority){
          const before=funds.slice(),amount=withdrawByPriority(funds,requested,salePriorityGroups(isGood));
          result={amount,sales:before.map((v,i)=>v-funds[i])};
        }else result=fundWithdrawal(funds,requested,inp.saleMethod,targetWeights);
        if(purpose==='spending')fromCore+=result.amount;
        result.sales.forEach((value,index)=>sales[index]+=value);
        return result.amount;
      };

      if(isGood){
        const coreForSpending=takeCore(Math.min(need,coreBudget),'spending');
        need-=coreForSpending;
        coreBudget-=coreForSpending;
        if(need>.005){const taken=takeCash(need,true);fromCash+=taken;need-=taken}
        if(need>.005){
          const extra=takeCore(need,'spending');
          need-=extra;
          if(Number.isFinite(coreBudget))coreBudget=Math.max(0,coreBudget-extra);
        }
      }else if(inp.badYearRule==='core_first'){
        need-=takeCore(need,'spending');
        if(need>.005){const taken=takeCash(need,false);fromCash+=taken;need-=taken}
      }else{
        const taken=takeCash(need,false);fromCash+=taken;need-=taken;
        if(need>.005&&inp.badYearRule==='cash_defensive'&&!inp.weakPriorityEnabled){
          const defensive=defensiveWithdrawal(funds,need);
          defensive.sales.forEach((value,index)=>sales[index]+=value);
          fromCore+=defensive.amount;need-=defensive.amount;
        }
        if(need>.005)need-=takeCore(need,'spending');
      }

      const unfunded=Math.max(0,need);
      cumulativeUnfunded+=unfunded;

      if(isGood&&inp.cashRefillEnabled&&unfunded<=.005&&cumulativeUnfunded<=.005){
        const coreNow=funds.reduce((sum,value)=>sum+value,0);
        const remainingPortfolio=coreNow+cash;
        const target=bridgeCashTarget(inp,remainingPortfolio);
        const targetShortfall=Math.max(0,target-cash);
        const cap=bridgeCashRefillCap(inp,coreNow);
        const refillRequest=Math.min(targetShortfall,cap,coreBudget);
        cashRefill=takeCore(refillRequest,'refill');
        cash+=cashRefill;
        if(Number.isFinite(coreBudget))coreBudget=Math.max(0,coreBudget-cashRefill);
      }
      return {funds,cash,fromCash,fromCore,cashRefill,sales,floor,unfunded,cumulativeUnfunded,surplus,isGood};
  }
  window.retireLabAnnualFunding=calculateAnnualFunding;

  // Distribution-funded plans use monthly receipts and withdrawals, never anticipated payouts.
  // Annual returns are smoothed over 12 months; fund sales follow the annual review decision.
  function calculateDistributionYear(inp,openingFunds,openingCash,spend,income,priorReturn,priorGain,priorReviewCore,targetWeights,openingUnfunded,age,mode,fundReturns,configs){
    const funds=openingFunds.slice(),sales=funds.map(()=>0),ledger=createDistributionLedger(funds.length),months=[];
    let cash=openingCash,arrears=openingUnfunded,fromCash=0,fromCore=0,cashRefill=0,unfunded=0,surplus=0;
    let distributions=0,distributionsUsed=0,distributionArrears=0,annualGain=0,cashInterest=0,returnFactor=1,withdrawal=0;
    const sum=xs=>xs.reduce((a,b)=>a+b,0);
    const isGood=priorReturn>inp.trigger,groups=(isGood?inp.strongPriorityEnabled:inp.weakPriorityEnabled)?salePriorityGroups(isGood):null;
    let budget=isGood?(inp.goodYearRule==='trigger_amount'?Math.max(0,inp.trigger*priorReviewCore):inp.goodYearRule==='actual_gain'?Math.max(0,priorGain):Infinity):0;
    const takeCore=(request,defensive=false)=>{
      const before=funds.slice();
      const taken=defensive?withdrawFromDefensiveReserve(funds,request):withdrawForMarketYear(funds,request,inp,targetWeights,isGood,groups);
      before.forEach((b,i)=>sales[i]+=b-funds[i]);
      return taken;
    };
    const cashTarget=bridgeCashTarget(inp,sum(funds)+cash),floor=bridgeCashFloor(inp,sum(funds)+cash);
    if(isGood&&inp.cashRefillEnabled){
      cashRefill=takeCore(Math.min(Math.max(0,cashTarget-cash),bridgeCashRefillCap(inp,sum(funds)),budget));
      cash+=cashRefill;budget=Math.max(0,budget-cashRefill);
    }
    const fundedCash=cash,fundedCore=sum(funds);
    const growth=fundReturns.map(r=>Math.pow(1+r,1/12));
    const shocks=fundReturns.map((r,i)=>{
      const vol=Math.max(0,+fundDefs[i].vol||0)/100;
      return vol>0&&mode==='example'?(Math.log1p(r)-(fundDefs[i].ret/100-.5*vol*vol))/vol:0;
    });
    for(let m=1;m<=12;m++){
      const before=sum(funds);let paid=0;
      funds.forEach((v,i)=>{
        const gross=v*growth[i],payout=distributionPayout(configs[i],v,gross,shocks[i],age,m);
        funds[i]=gross-payout;annualGain+=gross-v;paid+=payout;recordDistribution(ledger,i,payout);
      });
      distributions+=paid;
      returnFactor*=before>0?(sum(funds)+paid)/before:1;
      const interest=cash*(Math.pow(1+inp.cashRate,1/12)-1);cash+=interest;cashInterest+=interest;
      // Planned annual large expenses fall in the first month; subsequent receipts cannot fund them retroactively.
      const cost=spend.normal/12+(m===1?spend.large:0),external=income/12;
      const routed=routeDistributionIncome(ledger,Math.max(0,cost-external),Math.max(0,external-cost),arrears);
      arrears=routed.arrears;distributionArrears+=routed.arrearsFromDistributions;distributionsUsed+=routed.used;
      cash+=routed.cashSurplus;surplus+=routed.cashSurplus;withdrawal+=routed.shortfall;
      let need=routed.shortfall,monthCash=0,monthCore=0;
      const spendCore=(request,defensive=false)=>{const t=takeCore(request,defensive);monthCore+=t;need=Math.max(0,need-t);return t};
      const spendCash=minimum=>{const t=Math.min(need,Math.max(0,cash-minimum));cash-=t;monthCash+=t;need=Math.max(0,need-t)};
      if(isGood){
        budget=Math.max(0,budget-spendCore(Math.min(need,budget)));
        spendCash(bridgeCashFloor(inp,sum(funds)+cash));
        if(need>0)spendCore(need);
      }else if(inp.badYearRule==='core_first'){
        spendCore(need);spendCash(0);
      }else{
        spendCash(0);
        if(need>0&&inp.badYearRule==='cash_defensive'&&!inp.weakPriorityEnabled)spendCore(need,true);
        if(need>0)spendCore(need);
      }
      fromCash+=monthCash;fromCore+=monthCore;
      if(need>.01){unfunded+=need;arrears+=need;}
      months.push({month:m,paid,used:routed.used,fromCash:monthCash,fromCore:monthCore,unfunded:need,available:ledger.total});
    }
    const settled=settleDistributionIncome(ledger,funds,inp.distributionSurplusPolicy);cash+=settled.bridge;
    const closingCore=sum(funds);
    return {funds,cash,age,staged:true,normal:spend.normal,large:spend.large,totalSpend:spend.total,income,withdrawal,
      openingCash,openingCore:sum(openingFunds),openingPortfolio:openingCash+sum(openingFunds),
      fundedCash,fundedCore,fundedPortfolio:fundedCash+fundedCore,fromCash,fromCore,cashRefill,totalCoreSale:fromCore+cashRefill,cashTarget,cashFloor:floor,
      unfunded,sales,priorReturn,priorGain,isGood,closingCash:cash,closingCore,closingPortfolio:cash+closingCore,openingUnfunded,
      cumulativeUnfunded:arrears,planBalance:cash+closingCore-arrears,surplus,annualGain,cashInterest,distributions,distributionsUsed,
      distributionArrears,distributionBridge:settled.bridge,distributionReinvested:settled.reinvested,months,
      coreBeforeReturn:fundedCore,annualReturn:returnFactor-1,portfolioReturn:returnFactor-1,fundReturns,mode};
  }
  window.retireLabDistributionYear=calculateDistributionYear;

  function buildRoadmap(mode='median',example=1,anchor=null){
    const inp=getInputs();
    const start=anchor?anchor.age:Math.ceil(inp.currentAge);
    const end=Math.floor(inp.endAge);
    const startingCore=Math.max(0,inp.sippTotal-inp.cashStart);
    const rawWeights=startingCore>0?fundDefs.map(f=>Math.max(0,+f.value||0)/startingCore):fundDefs.map(()=>1/fundDefs.length);
    const weightSum=rawWeights.reduce((a,b)=>a+b,0)||1;
    const targetWeights=rawWeights.map(w=>w/weightSum);
    let funds=anchor?anchor.funds.slice():targetWeights.map(weight=>startingCore*weight);
    let cash=anchor?anchor.cash:Math.max(0,inp.cashStart);
    let inflationIndex=anchor?Math.pow(1+inp.inflMean,Math.max(0,start-inp.currentAge)):1;
    let priorReturn=anchor?anchor.priorReturn:0;
    let priorGain=anchor?anchor.priorGain:0;
    let priorReviewCore=anchor?anchor.priorCore:startingCore;
    const incomeStartFactors=inp.incomes.map(x=>anchor&&x.start<start?Math.pow(1+inp.inflMean,Math.max(0,x.start-inp.currentAge)):null);
    const distributionConfigs=fundDefs.map(distributionSettings);
    const staged=distributionConfigs.some(d=>d.enabled&&d.yield>0);
    const rng=mulberry32(((inp.seed||1)+(Math.max(1,example)-1)*100003+620000)>>>0);
    const rows=[];
    let cumulativeUnfunded=0;

    for(let age=start;age<=end;age++){
      const openingFunds=[...funds];
      const openingCore=openingFunds.reduce((sum,value)=>sum+value,0);
      const openingCash=cash;
      const spend=spendingForYear(inp,age,inflationIndex);
      let income=incomeForYear(inp,age,inflationIndex,incomeStartFactors);
      if(anchor){
        spend.normal=anchor.spending*(inp.spendingIndex==='inflation'?inflationIndex/Math.pow(1+inp.inflMean,Math.max(0,start-inp.currentAge)):1);
        if(age===start){spend.large=anchor.large;income=anchor.income;}
        spend.total=spend.normal+spend.large;
      }
      const openingUnfunded=cumulativeUnfunded;
      if(staged){
        const fundReturns=yearlyFundReturns(mode,rng);
        const result=calculateDistributionYear(inp,funds,cash,spend,income,priorReturn,priorGain,priorReviewCore,targetWeights,cumulativeUnfunded,age,mode,fundReturns,distributionConfigs);
        funds=result.funds;cash=result.cash;cumulativeUnfunded=result.cumulativeUnfunded;
        const {funds:unusedFunds,cash:unusedCash,...row}=result;
        row.example=example;
        row.inflationRate=mode==='median'?inp.inflMean:clampLocal(inp.inflMean+inp.inflVol*randn(rng),-.02,.15);
        rows.push(row);
        priorReturn=row.annualReturn;priorGain=Math.max(0,priorReturn*row.coreBeforeReturn);priorReviewCore=row.coreBeforeReturn;
        inflationIndex*=1+row.inflationRate;
        continue;
      }
      const funding=calculateAnnualFunding(inp,funds,cash,spend,income,priorReturn,priorGain,priorReviewCore,targetWeights,cumulativeUnfunded);
      funds=funding.funds;cash=funding.cash;cumulativeUnfunded=funding.cumulativeUnfunded;
      const {fromCash,fromCore,cashRefill,sales,floor,unfunded,surplus,isGood}=funding;
      const coreBeforeReturn=funds.reduce((sum,value)=>sum+value,0);
      const fundReturns=yearlyFundReturns(mode,rng);
      const distributions=0;
      let annualGain=0;
      funds=funds.map((value,index)=>{
        const gross=value*(1+fundReturns[index]);annualGain+=gross-value;return gross;
      });
      const cashBeforeInterest=cash;
      cash*=1+inp.cashRate;
      const cashInterest=cash-cashBeforeInterest;
      cash+=distributions;
      const closingCore=funds.reduce((sum,value)=>sum+value,0);
      // Total return inclusive of distributions, before withdrawals.
      const annualReturn=coreBeforeReturn>0?annualGain/coreBeforeReturn:0;
      annualGain=closingCore+distributions-coreBeforeReturn;
      const portfolioReturn=annualReturn;

      rows.push({
        age,
        normal:spend.normal,
        large:spend.large,
        totalSpend:spend.total,
        income,
        withdrawal:Math.max(0,spend.total-income),
        openingCash,
        openingCore,
        openingPortfolio:openingCash+openingCore,
        fundedCash:cashBeforeInterest,
        fundedCore:coreBeforeReturn,
        fundedPortfolio:cashBeforeInterest+coreBeforeReturn,
        fromCash,
        fromCore,
        cashRefill,
        totalCoreSale:fromCore+cashRefill,
        cashTarget:bridgeCashTarget(inp,coreBeforeReturn+cashBeforeInterest),
        cashFloor:floor,
        unfunded,
        sales,
        priorReturn,
        priorGain,
        isGood,
        closingCash:cash,
        closingCore,
        closingPortfolio:cash+closingCore,
        openingUnfunded,
        cumulativeUnfunded,
        planBalance:cash+closingCore-cumulativeUnfunded,
        surplus,
        annualGain,
        cashInterest,
        distributions,
        coreBeforeReturn,
        annualReturn,
        portfolioReturn,
        fundReturns,
        inflationRate:mode==='median'?inp.inflMean:clampLocal(inp.inflMean+inp.inflVol*randn(rng),-.02,.15),
        mode,
        example
      });

      priorReturn=annualReturn;
      priorGain=Math.max(0,annualReturn*coreBeforeReturn);
      priorReviewCore=coreBeforeReturn;
      const nextInflation=rows[rows.length-1].inflationRate;
      inflationIndex*=1+nextInflation;
    }
    return rows;
  }

  window.retireLabPlannedYear=age=>{
    const inp=getInputs(),inflationIndex=Math.pow(1+inp.inflMean,Math.max(0,age-inp.currentAge));
    const factors=inp.incomes.map(x=>Math.pow(1+inp.inflMean,Math.max(0,x.start-inp.currentAge)));
    return {spend:spendingForYear(inp,age,inflationIndex),income:incomeForYear(inp,age,inflationIndex,factors)};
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


  function roadmapEventsAtAge(age){
    const inp=getInputs();
    const events=[];
    inp.expenses.forEach(expense=>{
      if(age+1e-9<expense.start||age>=expense.start+expense.term-1e-9)return;
      const annual=expense.term<=1?expense.amount:expense.amount/expense.term;
      events.push({type:'expenditure',label:expense.name||'Planned expenditure',amount:annual});
    });
    inp.incomes.forEach(income=>{
      if(Math.abs(age-income.start)>.001)return;
      events.push({type:'income',label:income.name||'Guaranteed income begins',amount:income.amount});
    });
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
      ?'Median Market — the smooth planning path used by the Roadmap.'
      :`Example Lifetime ${exampleNumber} — this exact seeded market and inflation sequence.`;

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

    roadmapChartPoints=rows.map((row,index)=>({x:xFor(index),y:yFor(row.planBalance),row,events:roadmapEventsAtAge(row.age)}));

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
      `<span class="roadmap-tooltip-event">${event.type==='expenditure'?'Planned expenditure':'Income begins'}: ${event.label}${Number.isFinite(event.amount)?` · ${chartCurrency(event.amount)}`:''}</span>`
    ).join('');
    const shortfallLine=point.row.cumulativeUnfunded>0
      ?`<span class="roadmap-tooltip-event roadmap-tooltip-shortfall">Cumulative unfunded expenditure: ${chartCurrency(point.row.cumulativeUnfunded)}</span>`
      :'';
    tooltip.innerHTML=`<strong>Age ${point.row.age}</strong><span class="roadmap-tooltip-value">${chartCurrency(point.row.planBalance)}</span><span class="roadmap-tooltip-event">Plan balance shown on chart</span><span class="roadmap-tooltip-event">Remaining investment portfolio: ${chartCurrency(point.row.closingPortfolio)}</span>${shortfallLine}${eventLines}`;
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
    const inp=getInputs();
    const start=Math.ceil(inp.currentAge);
    const end=Math.floor(inp.endAge);
    if(selectedAge===null||selectedAge<start||selectedAge>end)selectedAge=start;
    annualAgeStrip.innerHTML='';
    for(let age=start;age<=end;age++){
      const button=document.createElement('button');
      button.type='button';
      button.className='annual-age-button'+(age===selectedAge?' active':'');
      button.textContent=age;
      button.addEventListener('click',()=>{selectedAge=age;renderAgeStrip();renderAnnualReview()});
      annualAgeStrip.appendChild(button);
    }
  }

  function setDistributionRoadmapLabels(staged){
    document.getElementById('arDistributionFundingRow').classList.toggle('hidden',!staged);
    document.getElementById('arWithdrawalLabel').textContent=staged?'Remaining funding from CORE / cash':'From portfolio';
    document.getElementById('arActionsTitle').textContent=staged?'Financial actions during the year':'Year Start Financial Actions';
    document.getElementById('arActionsIntro').textContent=staged?'Projected monthly withdrawals, with the sale policy set at the annual review.':'Actions required after the preceding year’s CORE return is known.';
    document.getElementById('arSalesTitle').textContent=staged?'Projected CORE sales during year':'Execute CORE sales';
    document.getElementById('arOpeningHeader').textContent=staged?'After initial refill':'After annual funding';
    document.getElementById('arMovementHeader').textContent=staged?'Movement during year':'Growth during year';
    arPortfolioExplanation.textContent=staged?'Spending leaves as it is funded. Opening balances are after any initial refill, not after a full year of spending. Only unused year-end distributions are moved or reinvested; the closing Bridge Cash and CORE carry forward.':'This year’s spending has already left the investment model. The remaining Bridge Cash and CORE balances are carried forward to the next review.';
    document.getElementById('arMonthlyFunding').classList.add('hidden');
  }

  function resetRoadmapDisplay(age){
    setDistributionRoadmapLabels(false);
    const inp=getInputs();
    const inflation=Math.pow(1+inp.inflMean,Math.max(0,age-inp.currentAge));
    const spend=spendingForYear(inp,age,inflation);
    const income=incomeForYear(inp,age,inflation,inp.incomes.map(()=>null));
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

  function renderAnnualReview(){
    const age=selectedAge??Math.ceil(getInputs().currentAge);
    annualReviewAgeDisplay.textContent=`Age ${age}`;
    const row=roadmap?.find(item=>item.age===age);
    if(!row){resetRoadmapDisplay(age);return}

    arNormalSpend.textContent=gbp(row.normal);
    arLargeSpend.textContent=gbp(row.large);
    arTotalSpend.textContent=gbp(row.totalSpend);
    arIncome.textContent=gbp(row.income);
    setDistributionRoadmapLabels(!!row.staged);
    arWithdrawal.textContent=gbp(row.withdrawal);
    document.getElementById('arDistributionFunding').textContent=gbp(row.distributionsUsed||0);
    arPortfolio.textContent=gbp(row.fundedPortfolio);
    arCash.textContent=gbp(row.fundedCash);
    arCore.textContent=gbp(row.fundedCore);
    arCashTarget.textContent=gbp(row.fromCash);
    arCoreSale.textContent=gbp(row.fromCore);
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
    arPortfolioMovement.innerHTML=movementLines([
      {label:'Investment & cash return',value:row.annualGain+row.cashInterest},
      ...(row.staged?[{label:'Payouts used for spending',value:-row.distributionsUsed},{label:'Payouts used for arrears',value:-row.distributionArrears},{label:'Portfolio withdrawals',value:-(row.fromCore+row.fromCash)},{label:'Other income surplus',value:row.surplus}]:[])
    ]);
    arCashMovement.innerHTML=movementLines([
      {label:'Cash interest',value:row.cashInterest},
      ...(row.staged?[{label:'Spending withdrawals',value:-row.fromCash},{label:'Other income surplus',value:row.surplus},{label:'Unused payouts at year end',value:row.distributionBridge}]:[{label:'Fund distributions received',value:row.distributions||0}])
    ]);
    arCoreMovement.innerHTML=movementLines([
      {label:'Investment return',value:row.annualGain},
      {label:'Distributions paid out',value:-(row.distributions||0)},
      ...(row.staged?[{label:'Sales for spending',value:-row.fromCore},{label:'Surplus payouts reinvested',value:row.distributionReinvested}]:[])
    ]);
    renderChange(arPortfolioChange,portfolioChange,row.fundedPortfolio);
    renderChange(arCashChange,cashChange,row.fundedCash);
    renderChange(arCoreChange,coreChange,row.fundedCore);

    const fundingTotal=Math.max(0,row.fromCash+row.fromCore);
    const cashPct=fundingTotal>0?row.fromCash/fundingTotal*100:0;
    const corePct=fundingTotal>0?row.fromCore/fundingTotal*100:0;
    arCashPct.textContent=`${cashPct.toFixed(0)}% of portfolio funding`;
    arCorePct.textContent=`${corePct.toFixed(0)}% of portfolio funding`;
    arCashBar.style.width=`${cashPct}%`;
    arCoreBar.style.width=`${corePct}%`;

    arYearBadge.classList.remove('good-year','weak-year');
    arYearBadge.classList.add(row.isGood?'good-year':'weak-year');
    arYearBadge.textContent=row.isGood?'Good year rule':'Weak year rule';
    arPriorReturn.textContent=`Previous CORE return ${pct(row.priorReturn)}`;
    arModeSource.textContent=roadmapMode==='median'
      ?`Median year return ${pct(row.annualReturn)}`
      :`Example ${exampleNumber} · this year ${pct(row.annualReturn)} · inflation ${pct(row.inflationRate)}`;

    arPlanExplanation.textContent=`Gross withdrawal is planned expenditure of ${gbp(row.totalSpend)} less guaranteed income of ${gbp(row.income)}. Once funded, that money leaves the investment model. Figures are gross, before tax.`;
    const dNote=document.getElementById('arDistributionNote');
    if(row.staged)arPlanExplanation.textContent='Payouts offset the monthly need after other income; only the residual is withdrawn from Bridge Cash or CORE. Large expenditures are modelled in month 1 of their scheduled year. All figures are gross, before tax.';
    if(dNote){
      dNote.classList.toggle('hidden',!row.staged);
      dNote.textContent=row.staged?'Projected payouts: '+gbp(row.distributions)+' received · '+gbp(row.distributionsUsed)+' used for expenditure'+(row.distributionArrears>.005?' · '+gbp(row.distributionArrears)+' used for arrears':'')+' · '+gbp(row.distributionBridge+row.distributionReinvested)+' unused at year end ('+(getInputs().distributionSurplusPolicy==='reinvest'?'reinvested':'added to Bridge Cash')+'). Payouts are not guaranteed.':'';
    }
    if(row.staged){
      const detail=document.getElementById('arMonthlyFunding');
      detail.classList.remove('hidden');
      document.getElementById('arMonthlyFundingRows').innerHTML=row.months.map(m=>`<tr><td>${m.month}</td><td>${gbp(m.paid)}</td><td>${gbp(m.used)}</td><td>${gbp(m.fromCash)}</td><td>${gbp(m.fromCore)}</td><td>${gbp(m.available)}</td><td>${gbp(m.unfunded)}</td></tr>`).join('');
    }
    const triggerText=`${(getInputs().trigger*100).toFixed(1)}%`;
    const classification=row.isGood?'above':'at or below';
    let actionText=`The preceding CORE return is ${pct(row.priorReturn)}, ${classification} the ${triggerText} trigger. `;
    actionText+=`The selected rules therefore fund ${gbp(row.fromCore)} from CORE and ${gbp(row.fromCash)} from cash.`;
    if(row.unfunded>.005)actionText+=` ${gbp(row.unfunded)} remains unfunded.`;
    arActionExplanation.textContent=actionText;

    arActionStatus.className=`roadmap-action-status ${row.cumulativeUnfunded>.005?'shortfall-year':(row.isGood?'good-year':'weak-year')}`;
    arActionStatus.textContent=row.cumulativeUnfunded>.005
      ?`Plan shortfall · ${gbp(row.cumulativeUnfunded)} unfunded`
      :(row.isGood?(row.cashRefill>.005?'Strong year · refill Bridge Cash':'Strong year'):'Weak year · protect CORE where possible');

    const actionRows=[];
    if(row.staged)actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Use fund payouts as received</b><small>Before drawing on Bridge Cash or CORE</small></span><strong>${gbp(row.distributionsUsed)}</strong></div>`);
    actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>${row.staged?'Fund remaining needs as they arise':'Fund annual spending'}</b><small>${gbp(row.fromCash)} from Bridge Cash and ${gbp(row.fromCore)} from CORE</small></span><strong>${gbp(row.fromCash+row.fromCore)}</strong></div>`);
    if(row.cashRefill>.005){
      actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Refill Bridge Cash</b><small>Target ${gbp(row.cashTarget)} · post-refill balance ${gbp(row.fundedCash)}</small></span><strong>${gbp(row.cashRefill)}</strong></div>`);
    }else if(row.isGood&&getInputs().cashRefillEnabled){
      const targetMet=row.fundedCash+0.005>=row.cashTarget;
      actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Bridge Cash refill</b><small>${targetMet?'Target already met':'No permitted refill capacity remains under the strong-year rule'}</small></span><strong>${gbp(0)}</strong></div>`);
    }else if(!row.isGood){
      actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Defer Bridge Cash refill</b><small>Refills are only made after a strong CORE year</small></span><strong>—</strong></div>`);
    }
    if(row.unfunded>.005){
      actionRows.push(`<div class="roadmap-action-row roadmap-action-shortfall"><span class="roadmap-action-check">!</span><span><b>Unable to fund expenditure</b><small>Cumulative unfunded balance ${gbp(row.cumulativeUnfunded)}</small></span><strong>−${gbp(row.unfunded)}</strong></div>`);
    }
    if(row.staged){
      if(row.distributionBridge+row.distributionReinvested>.005)actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>${row.distributionReinvested>.005?'Reinvest unused payouts':'Add unused payouts to Bridge Cash'}</b><small>At year end only</small></span><strong>${gbp(row.distributionBridge+row.distributionReinvested)}</strong></div>`);
    }else actionRows.push(`<div class="roadmap-action-row"><span class="roadmap-action-check">✓</span><span><b>Leave remaining CORE invested</b><small>Continue with the selected target allocation</small></span><strong>${gbp(row.fundedCore)}</strong></div>`);
    arFinancialActions.innerHTML=actionRows.join('');

    arTotalCoreSale.textContent=gbp(row.totalCoreSale);
    arCoreForSpending.textContent=gbp(row.fromCore);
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
        saleRow.innerHTML=`<span class="annual-sale-dot" style="background:${colours[index%colours.length]}"></span><span class="annual-sale-name">${fund.name}</span><span class="annual-sale-value">${gbp(row.sales[index]||0)}</span>`;
        arFundSales.appendChild(saleRow);
      });
    }
    arSalesExplanation.textContent=`Fund instructions follow the Strategy setting: ${saleMethodText(row.isGood)}. Total fund sales reconcile to ${gbp(row.totalCoreSale)}.`;
    drawRoadmapChart();
  }

  function refreshRoadmap(){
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
