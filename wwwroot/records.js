let reportYear=-1, reportType='month', populationMonth=-1, ageGroup=0;
const stats=items=>`<div class="facts">${items.map(([label,value,desc])=>`<div><small>${label}</small><b>${value}</b><small>${desc??''}</small></div>`).join('')}</div>`;
const tabs=(attr,options,active)=>`<div class="tabs">${options.map(([id,label])=>`<button data-${attr}="${id}" class="${id===active?'chosen':''}">${label}</button>`).join('')}</div>`;
function agreements(r){
  if(!r.contracts.length)return '';
  return `<h3>供应合同</h3>${r.contracts.map(c=>{
    const i=c.item,due=c.end-r.month;
    return `<div class="pact"><div>${art(i)}<b>${r.world.towns[c.partner].name} · ${names[i]} · ${c.quantity>0?'买入':'卖出'}</b>　${terms[c.end-c.start+1]} · ${strategyNames[c.strategy]} · 每月 ${fmt(Math.abs(c.quantity))} ${units[i]} × ${c.price} 金</div>
      <span>${date(c.start)} 至 ${date(c.end)}　·　第 ${r.month-c.start+1} / ${c.end-c.start+1} 期</span>
      <span>${c.request?"应邀 · ":""}货款 ${delta(-c.paid)} 金 · 我方运费 ${c.quantity>0?freight(routeBetween(c.partner,0,c.strategy),i,c.filled):0} 金 · ${c.filled?date(r.month+routeBetween(c.quantity>0?c.partner:0,c.quantity>0?0:c.partner,c.strategy).months)+" 到货":"未发运"} · ${due?'余 '+due+' 期':'本期结清'}</span></div>
      ${c.quantity!==c.filled?`<p class="down">本期实交 ${Math.abs(c.filled)} ${units[i]}，未交 ${Math.abs(c.quantity-c.filled)} ${units[i]}，仅按实交量结算。</p>`:''}`;
  }).join('')}<p>每种物资限一份合同，每期最多 5,000 单位。缺货或资金不足时按实交量收付，未交部分不顺延。</p>`;
}
function populationView(){
  const {ledger,preview}=result, m=populationMonth, r=m<0?preview||ledger.at(-1):ledger[m];
  const past=m>=0||!preview;
  const ages=past?r.ages:ledger.at(-1)?.ages||result.initialAges;
  const pop=past?r.after:r.before, changes=r.changes;
  const percent=n=>pop.total?(n*100/pop.total).toFixed(1)+'%':'—';
  const select=`<select id="census" aria-label="人口时间"><option value="-1">${preview?'本月月初':'终局'}</option>${ledger.map(row=>`<option value="${row.month}" ${m===row.month?'selected':''}>${date(row.month)} 月末</option>`).reverse().join('')}</select>`;
  const count=(a,b)=>ages.slice(a,b+1).reduce((n,x)=>n+x,0);
  const bands=[[0,5],[6,11],[12,15],[16,19],[20,29],[30,39],[40,49],[50,59],[60,69],[70,79],[80,89],[90,99],[100,109],[110,119]];
  const max=Math.max(...bands.map(([a,b])=>count(a,b)),1);
  const start=[0,16,60][ageGroup], end=[16,60,120][ageGroup];
  const clinic=r.government.laws.some(l=>l.id===5);
  const yearly=ages.map((n,i)=>({n,i})).slice(start,end).map(({n,i})=>{
    let rate=result.mortalityRates[i]*(clinic?.75:1);
    return `<tr><td>${i} 岁</td><td>${n}</td><td>${percent(n)}</td><td>${(100*rate).toFixed(4)}%</td><td>${changes.deathsByAge[i]}</td></tr>`;
  }).join('');
  return `${migrationPanel(r)}<section class="card">${title('people','人口详情',select)}
    ${stats([['全镇人口',fmt(pop.total)+' 人',pop.working?'每百名劳动者抚养 '+Math.round(100*(pop.total-pop.working)/pop.working)+' 人':'无劳动人口'],
      ['儿童 · 0–15 岁',pop.children+' 人',percent(pop.children)],['劳动 · 16–59 岁',pop.working+' 人',percent(pop.working)],['老人 · 60–119 岁',pop.elderly+' 人',percent(pop.elderly)]])}
    <p>幸福度 ${r.well.happiness} / 100　·　承载力 ${fmt(r.well.capacity)} 人　·　18–44 岁 ${r.well.parents} 人　·　预期出生 ${fmt(r.well.expectedBirths)} 人</p>
    <p>适龄劳动人口 ${pop.working} 人　·　在职 ${pop.working-pop.unemployed} 人　·　失业 ${pop.unemployed} 人　·　失业率 ${fmt(pop.unemploymentRate)}%</p>
    <p>${date(r.month)} ${past?'实绩':'预估'}　出生 ${changes.born}　成年 ${changes.adults}　退休 ${changes.retired}　人口净变 ${delta(r.after.total-r.before.total)}</p>${mortalityLine(r)}<p>月初按年龄抽取自然死亡，月末按实际缺粮量结算饥荒死亡。缺粮每累计 ${result.kgPerHungerDeath} 千克，额外死亡 1 人。</p></section>
    <div class="layout demography"><section class="card">${title('chart','年龄分布')}
    <div class="bands">${bands.map(([a,b])=>`<div><span>${a}–${b} 岁</span><div><i style="width:${100*count(a,b)/max}%;background:${a<16?'#d8a14c':a<60?'#367665':'#7a8fa8'}"></i></div><b>${count(a,b)}</b><small>${percent(count(a,b))}</small></div>`).join('')}</div></section>
    <section class="card">${title('book','逐岁名册')}
    ${tabs('age',[[0,'儿童'],[1,'劳动人口'],[2,'老人']],ageGroup)}
    <div class="ages"><table><thead><tr><th>年龄</th><th>人数</th><th>占全镇</th><th>自然死亡月概率</th><th>自然死亡</th></tr></thead><tbody>${yearly}</tbody></table></div>
    <p>死亡按月初年龄计，${past?'人数为月末实绩':'死亡数为本月预估'}。${clinic?'已计入诊所减免。':''}参考 <a href="https://www.ssa.gov/oact/STATS/table4c6.html" target="_blank" rel="noreferrer">SSA 2023 生命表</a>男女年死亡率均值，换算为月概率。满 120 岁必然死亡。</p></section></div>`;
}

function summaryFacts(s){
  const a=result.ledger[s.from].before,b=result.ledger[s.to].after;
  return stats([['人口净变',delta(b.total-a.total),a.total+' → '+b.total+' 人'],
    ['财政净变',delta(s.money.end-s.money.start),fmt(s.money.end)+' 金结余'],
    ['供应充足',s.fullMonths+' / '+(s.to-s.from+1)+' 月','缺粮 '+fmt(s.goods[0].lack)+' 千克'],
    ['死亡总数',fmt(s.natural+s.hunger)+' 人','自然 '+s.natural+' · 饥荒 '+s.hunger]]);
}
function annualLetter(s){
  modal('第 '+(s.from/12+1)+' 年 · 年报送达',summaryFacts(s)+`<p>本年迁入 ${s.arrivals} 人，出生 ${s.born} 人，成年 ${s.adults} 人，退休 ${s.retired} 人。农业生产 ${fmt(s.goods[0].made)} 千克，粮食消费 ${fmt(s.goods[0].used)} 千克。</p><button data-report="year">查阅年报 ${icon('right')}</button>`);
}
function reports(){
  const {ledger,years,lifetime}=result;
  const menu=tabs('report',[['month','月报'],['year','年报'],['all','建镇至今']],reportType);
  if(reportType==='month'||!lifetime)return menu+book();
  const ix=reportYear<0?years.length-1:reportYear;
  const all=reportType==='all',s=all?lifetime:years[ix];
  const select=all?'':periodPicker(s.from,false);
  const death=(a,b)=>s.deathsByAge.slice(a,b).reduce((n,x)=>n+x,0);
  const closing=ledger[s.to].after;
  const period=all?years:ledger.slice(s.from,s.to+1);
  return menu+`<section class="card">${title('chart',all?'建镇至今':'年度报告',all?'':`<span>第 ${ix+1} 年${s.to-s.from<11?' · 进行中':''}</span>`)}${select}
  <p>${date(s.from)} 至 ${date(s.to)} · 平均幸福度 ${fmt(s.happiness)} · 仅统计已结算月份</p>${summaryFacts(s)}</section>
  ${all?'':trend(period,true)+rankings(period)}
  <section class="card">${title('scale','生产、消费与贸易')}
  <div class="scroll"><table><thead><tr><th>物资</th><th>期初</th><th>生产</th><th>生产耗用</th><th>建设耗用</th><th>居民消费</th><th>缺口</th><th>到货</th><th>发运</th><th>期末在途</th><th>运费</th><th>净封存</th><th>期末</th><th>储备</th><th>交易收支</th></tr></thead><tbody>
  ${s.goods.map((g,i)=>`<tr><td>${art(i)}${names[i]}</td>${[g.start,g.made,g.input,g.construction,g.used,g.lack,g.received,g.sent,g.inTransit,g.freight,g.store,g.end,g.stored].map(x=>`<td>${fmt(x)}</td>`).join('')}<td>${delta(-g.paid)}</td></tr>`).join('')}</tbody></table></div>
  <p>合同收入 ${fmt(s.contractIncome)} 金 · 合同支出 ${fmt(s.contractExpense)} 金 · 现货货款 ${delta(s.money.trade-s.contractIncome+s.contractExpense)} 金</p></section>
  <div class="layout"><section class="card">${title('people','人口与年龄')}
  <div class="entries"><div>迁入 / 出生 / 成年 / 退休<b>${s.arrivals} / ${s.born} / ${s.adults} / ${s.retired}</b></div>
  <div>自然死亡 · 儿童 / 劳动 / 老人<b>${death(0,16)} / ${death(16,60)} / ${death(60,120)}</b></div>
  <div>期末 · 儿童 / 劳动 / 老人<b>${closing.children} / ${closing.working} / ${closing.elderly}</b></div>
  <div>期末失业人数 / 失业率<b>${closing.unemployed} 人 / ${fmt(closing.unemploymentRate)}%</b></div>
  <div>期末总人口<b>${fmt(closing.total)} 人</b></div></div></section>
  <section class="card">${title('policy','财政收支')}${moneyTable({account:s}).replace('月初','期初').replace('月末','期末')}</section></div>
  <section class="card">${title('book',all?'历年对比':'逐月对比')}<div class="scroll"><table><thead><tr><th>日期</th><th>期末人口</th><th>迁入</th><th>出生</th><th>自然死亡</th><th>饥荒死亡</th><th>余粮</th><th>财政净变</th></tr></thead>
    <tbody>${period.map(y=>{
      const c=all?y:y.changes,b=all?y.money:y.account.money;
      return `<tr><td><button data-period="${all?y.from/12:y.month}">${all?'第 '+(y.from/12+1)+' 年':date(y.month)} ${icon('right')}</button></td><td>${(all?ledger[y.to]:y).after.total}</td><td>${all?y.arrivals:y.development.arrivals}</td><td>${c.born}</td><td>${c.natural}</td><td>${all?y.hunger:y.hungerDeaths}</td><td>${fmt((all?y.goods:y.account.goods)[0].end)}</td><td>${delta(b.end-b.start)}</td></tr>`;
    }).join('')}</tbody></table></div></section>`;
}
document.addEventListener('change',e=>{
  if(e.target.id==='census'){populationMonth=+e.target.value;render()}
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const d=btn.dataset;
  if(d.age!==undefined){ageGroup=+d.age;render()}
  if(d.report){
    if($('dialog').open){$('dialog').close();reportYear=-1}
    navigate("book",d.report);
  }
  if(d.period!==undefined){
    if(reportType==='all'){
      reportType='year';showMonth(result.years[+d.period].to);
    }else{
      reportType='month';showMonth(+d.period);
    }
    $('#scrollPane').scrollTop=0;
  }
});
