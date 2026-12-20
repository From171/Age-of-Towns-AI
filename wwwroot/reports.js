// 账本只读封账月。库存和人数取期末，收支与产量求和，幸福度取月均。
let reportView='table',sheet='goods',metric='pop',chartItem=0,comparison=[0,1,2,3,4,5,6],annualScale=false;
let tablePage=0,columnPage=0,tableData;
const fields={
  pop:['期末人口','人','endPopulation'],move:['迁入','人','arrivals','sum'],born:['出生','人','born','sum'],
  natural:['自然死亡','人','natural','sum'],hunger:['饥荒死亡','人','hungerDeaths','sum'],
  jobs:['岗位','个','jobs'],idle:['失业','人','unemployed'],housing:['住房余量','人',t=>t.capacity-t.endPopulation],
  mood:['幸福度','点','happiness','avg'],plots:['开放地块','格','openPlots'],
  gold:['期末镇库','金','endGold'],balance:['财政净变','金',t=>t.endGold-t.openingGold,'sum'],
  tax:['税收','金','revenue','sum'],net:['贸易净收入','金',t=>t.netTrade-t.freight,'sum'],freight:['运费','金','freight','sum'],
  stock:['期末库存','','endStock'],made:['生产','','output','sum'],used:['耗用','','used','sum'],
  lack:['缺口','','shortage','sum'],sent:['发运','','sent','sum'],received:['到货','','received','sum'],
  loss:['被劫入货','',(t,r)=>r.world.trades.reduce((n,s)=>n+(s.buyer===t.id&&s.item===chartItem?s.lost:0),0),'sum']
};
function aggregate(rows,id,key){
  const [,,read,how]=fields[key];
  const get=r=>{
    const t=r.world.towns[id],v=typeof read==='function'?read(t,r):t[read];
    return Array.isArray(v)?v[chartItem]:v;
  };
  if(!how)return get(rows.at(-1));
  const total=rows.reduce((v,r)=>v+get(r),0);
  return how==='avg'?total/rows.length:total;
}
const sheets={goods:'物资总表',overview:'本镇概览',trade:'贸易与货损',finance:'财政收支',people:'人口变动',industry:'产业与就业',periods:'逐期明细',ranking:'七镇排名',battles:'军事与战损',works:'工程记录',laws:'政策记录'};
function reportTable(rows,summary,periods){
  const last=rows.at(-1),first=rows[0],g=summary.goods,m=summary.money;
  const shipments=sheet==='trade'?rows.flatMap(r=>r.world.trades):[];

  const sum=fn=>rows.reduce((n,r)=>n+fn(r),0);
  switch(sheet){
    case 'overview':return [['指标','本期数值'],[
      ['人口净变（人）',last.after.total-first.before.total],['财政净变（金）',m.end-m.start],
      ['平均幸福度',aggregate(rows,0,'mood')],['供应充足（月）',rows.filter(r=>r.supplied).length],
      ['期末住房余量（人）',last.well.capacity-last.after.total],['期末开放地块',last.land.size],
      ['合同收入（金）',sum(r=>r.contracts.reduce((a,c)=>a+Math.max(0,-c.paid),0))],
      ['合同支出（金）',sum(r=>r.contracts.reduce((a,c)=>a+Math.max(0,c.paid),0))],
      ['军队伤亡（人）',sum(r=>r.world.defense.battles.reduce((a,b)=>a+b.casualties,0))],
      ['入货损失（金）',sum(r=>r.world.trades.reduce((a,t)=>a+(t.buyer===0?t.lost*t.price:0),0))]]];
    case 'goods':return [['物资','期初','生产','耗用','期末','缺口','到货','发运','净封存','生产投入','建设','民需','实耗','期初储备','期末储备'],g.map((v,i)=>
      [names[i],v.start,v.made,v.input+v.construction+v.used,v.end,v.lack,v.received,v.sent,v.store,v.input,v.construction,v.need,v.used,v.reserve,v.stored])];
    case 'trade':return [['物资','发运','到货','被劫入货','在途','净货款','运费','被劫出货','出口额'],g.map((v,i)=>{
      const lost=k=>shipments.reduce((n,s)=>n+(s.item===i&&s[k]===0?s.lost:0),0);
      return [names[i],v.sent,v.received,lost('buyer'),v.inTransit,-v.paid,v.freight,lost('seller'),v.exportRevenue];
    })];
    case 'finance':return [['财政项目','金额（金）'],[
      ['期初镇库',m.start],['利润税收',m.tax],['交易货款',m.trade],['运输支出',-m.freight],['建设支出',-m.construction],
      ['军费',-m.military],['公共开支',-m.upkeep],['产业补贴',-m.subsidy],['建筑维护',-m.maintenance],['应急支出',-m.relief],
      ['政令开支',-m.programs],['债务利息',-m.interest],['净变动',m.end-m.start],['期末镇库',m.end]]];
    case 'people':return [['人口项目','人数'],[
      ['期初人口',first.before.total],['出生',sum(r=>r.changes.born)],['迁入',sum(r=>r.development.arrivals)],
      ['自然死亡',sum(r=>r.changes.natural)],['饥荒死亡',sum(r=>r.hungerDeaths)],['期末人口',last.after.total],
      ['期末住房余量',last.well.capacity-last.after.total],['成年',sum(r=>r.changes.adults)],['退休',sum(r=>r.changes.retired)],
      ['期末儿童',last.after.children],['期末劳动人口',last.after.working],['期末老人',last.after.elderly],['期末失业',last.after.unemployed],
      ...[[0,16],[16,60],[60,120]].map(([a,b])=>[a+'–'+(b-1)+' 岁自然死亡',sum(r=>r.changes.deathsByAge.slice(a,b).reduce((n,x)=>n+x,0))])]];
    case 'industry':return [['产业','就业','岗位','开工','总利润','税收','补贴','新成年','补位','期末评分'],industries.map((name,i)=>{
      const s=last.sectors[i];
      return [name,last.after.jobs[i],last.land.jobs[i],s.onDuty,sum(r=>r.sectors[i].taxable),sum(r=>r.sectors[i].tax),sum(r=>r.sectors[i].subsidy),sum(r=>r.changes.youngHires[i]),sum(r=>r.changes.rehired[i]),s.profit];
    })];
    case 'periods':return [['时间','人口','迁入','余粮','财政净变','出生','自然死亡','饿死','镇库'],periods.slice().reverse().map(group=>{
      const r=group.at(-1);
      return [reportType==='all'?Math.floor(r.month/12)+1+' 年':r.month%12+1+' 月',r.after.total,aggregate(group,0,'move'),r.account.goods[0].end,
        aggregate(group,0,'balance'),aggregate(group,0,'born'),aggregate(group,0,'natural'),aggregate(group,0,'hunger'),r.account.money.end];
    })];
    case 'ranking':return [['名次','城镇',fields[metric][0],metric==='pop'?'迁入':'期末人口',metric==='gold'?'财政净变':'期末镇库'],mapData.towns.map(t=>{
      const value=aggregate(rows,t.id,metric);
      return [0,t.name,value,aggregate(rows,t.id,metric==='pop'?'move':'pop'),aggregate(rows,t.id,metric==='gold'?'balance':'gold')];
    }).sort((a,b)=>(a[2]-b[2])*(['loss','idle','hunger','lack','natural'].includes(metric)?1:-1))
      .map((row,i,list)=>[list.findIndex(x=>x[2]===row[2])+1,...row.slice(1)])];
    case 'battles':return [['月份','营寨','胜负','我方伤亡','敌方损失','出征','守军'],rows.flatMap(r=>r.world.defense.battles.map(b=>
      [shortDate(r),r.world.defense.camps[b.camp].name,b.won?'胜':'负',b.casualties,b.enemyLoss,b.troops,b.enemy])).reverse()];
    case 'works':return [['月份','地块','工程','状态','费用（金）'],rows.flatMap(r=>['started','finished'].flatMap(k=>r.land[k].map(p=>
      [shortDate(r),coord(p.plot),actionName(p),k==='started'?'排期':'完工',k==='started'?p.gold:0]))).reverse()];
    case 'laws':return [['月份','税率','法案','决议','幸福度'],rows.flatMap(r=>(r.orders.acts.length?r.orders.acts:[-1]).map(i=>
      [shortDate(r),r.government.tax+'%',i<0?'—':result.rules[i].name,i<0?'无变更':r.government.laws.some(l=>l.id===i)?'施行':'废止',r.well.happiness])).reverse()];
  }
}
const shortDate=r=>Math.floor(r.month/12)+1+'年'+(r.month%12+1)+'月';
function fitTable(){
  const host=$('.ledgerGrid');if(!host||!tableData)return;
  const [headers,body]=tableData;
  if(!body.length){host.innerHTML='<div class="emptyPlot">本期暂无记录</div>';return}
  const w=host.clientWidth,h=host.clientHeight;
  const cell=body.map(r=>r.map(v=>typeof v==='number'?fmt(v):v));
  const lens=headers.map((label,i)=>Math.max(...[label,...cell.map(r=>r[i])].map(v=>String(v).replace(/[^\x00-\xff]/g,'xx').length)));
  const widths=lens.map(n=>Math.max(w>800?92:68,Math.ceil(n*(w>800?9:7.6))+20));
  const pages=[];
  for(let j=1;j<headers.length;){
    const ids=[0];let used=widths[0];
    while(j<headers.length&&(ids.length===1||used+widths[j]<=w-4)){ids.push(j);used+=widths[j++]}pages.push(ids);
  }
  columnPage=clamp(columnPage,0,pages.length-1);
  const ids=pages[columnPage];
  const rowCount=Math.max(1,Math.floor((h-40)/(w>800?36:31))-1),total=Math.ceil(body.length/rowCount);
  tablePage=clamp(tablePage,0,total-1);
  const pageButtons=(label,key,index,n)=>n<2?'':`<div><button data-${key}="-1" ${index?'':'disabled'}>‹</button> ${label} ${index+1} / ${n} <button data-${key}="1" ${index+1===n?'disabled':''}>›</button></div>`;
  const lines=cell.slice(tablePage*rowCount,(tablePage+1)*rowCount);
  host.innerHTML=`<table style="height:min(calc(100% - 38px), ${(lines.length+1)*64}px)"><colgroup>${ids.map(i=>`<col style="width:${100*widths[i]/ids.reduce((n,j)=>n+widths[j],0)}%">`).join('')}</colgroup>
    <thead><tr>${ids.map(i=>`<th>${headers[i]}</th>`).join('')}</tr></thead>
    <tbody>${lines.map(row=>`<tr>${ids.map(i=>`<td class="${headers[i]==='期末'?'closing':''}">${row[i]}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <div class="tablePages">${pageButtons('行','rpage',tablePage,total)}${pageButtons('列','cpage',columnPage,pages.length)}</div>`;
}
function reports(){
  const {ledger,years,lifetime}=result;
  const menu=tabs('report',[['month','月报'],['year','年报'],['all','建镇至今']],reportType);
  if(!ledger.length)return menu+'<div class="emptyPlot">首月结算后显示报告</div>';
  const all=reportType==='all',monthly=reportType==='month';
  const end=ledger.length-1,index=selected<0?end:Math.min(end,selected),year=reportYear<0?years.length-1:Math.min(years.length-1,reportYear);
  const summary=monthly?ledger[index].account:all?lifetime:years[year];
  const rows=monthly?[ledger[index]]:ledger.slice(summary.from,summary.to+1);
  const periods=all?years.map(y=>ledger.slice(y.from,y.to+1)):monthly?ledger.slice(Math.max(0,index-11),index+1).map(r=>[r]):rows.map(r=>[r]);
  const currentYear=monthly?Math.floor(index/12):year;
  const period=all?`<b>${ledger.length} 个月</b>`:`<button data-shift-period="-1" ${(monthly?index:year)?'':'disabled'}>‹</button>
    ${choice('ry',years.map((v,i)=>[i,'第 '+(i+1)+' 年']),currentYear,'年份')}
    ${monthly?choice('rm',ledger.slice(currentYear*12,currentYear*12+12).map(r=>[r.month,(r.month%12+1)+' 月'+(r.supplied?'':' · 缺货')]),index,'月份'):''}
    <button data-shift-period="1" ${(monthly?index===end:year===years.length-1)?'disabled':''}>›</button><button data-follow>最新</button>`;
  const table=reportView==='table';
  const control=table?choice('sheet',Object.entries(sheets),sheet,'报表内容'):'';
  const unit=fields[metric][1];
  const filters=!table||sheet==='ranking'?choice('metric',Object.entries(fields).map(([id,x])=>[id,x[0]]),metric,'指标')+
    (unit?'':choice('product',units.slice(0,8).map((u,i)=>[i,names[i]]),chartItem,'物资')):'';
  let display;
  if(table){
    tableData=reportTable(rows,summary,periods);
    display='<div class="ledgerGrid"></div>';
  }else{
    const groups=all&&!annualScale?ledger.map(r=>[r]):periods;
    const ids=reportView==='compare'?comparison:[0];
    const lines=ids.map(i=>({label:mapData.towns[i].name,color:inks[i],data:groups.map(g=>aggregate(g,i,metric))}));
    const labels=groups.map(g=>all&&annualScale?'第 '+(Math.floor(g[0].month/12)+1)+' 年'+(g.length<12?'（至'+g.length+'月）':''):date(g[0].month));
    display=chart(lines,labels,unit||units[chartItem]);
  }
  const footer=table?({goods:'耗用含生产、建设和居民消费。',trade:'被劫量按发运月记录，货款与运费按原发货量结算。',industry:'就业、岗位和开工取末月，利润与税补按期汇总。',battles:'本期军费 '+fmt(summary.money.military)+' 金',periods:all?'各年期末值与年内合计':'各月期末值与月内合计'})[sheet]||'数量取期末，收支与变动按期汇总。':(monthly?'截至所选月份的近 12 个月。':'')+'点击图例突出显示对应城镇。';
  return `<div class="reportShell">${menu}<div class="periodBar">${period}</div>
    <div class="reportTools">${tabs('rview',[['table','数据表'],['chart','趋势图'],['compare','城镇对比']],reportView)}
    ${control}${filters}${!table&&all?choice('scale',[[1,'按年'],[0,'按月']],Number(annualScale),'统计周期'):''}</div>
    ${reportView==='compare'?`<div class="townChecks">${mapData.towns.map(t=>`<button data-compare="${t.id}" aria-pressed="${comparison.includes(t.id)}">${t.name}</button>`).join('')}</div>`:''}
    <div class="reportBody">${display}</div>
    <div class="reportFoot">${footer}${table&&sheet==='trade'&&monthly?`<button data-trades="0" data-index="${index}">货单 ›</button>`:''}</div></div>`;
}
function refreshReport(){
  probe=lockedLine=-1;seriesPage=columnPage=tablePage=0;render();
}
function selectPeriod(index){
  selected=clamp(index,0,result.ledger.length-1);reportYear=Math.floor(selected/12);
}
document.addEventListener('change',e=>{
  const d=e.target.dataset,v=e.target.value;
  if(d.ry!==undefined)selectPeriod(+v*12+(selected<0?result.ledger.length-1:selected)%12);
  else if(d.rm!==undefined)selectPeriod(+v);
  else if(d.sheet!==undefined)sheet=v;
  else if(d.metric!==undefined)metric=v;
  else if(d.product!==undefined)chartItem=+v;
  else if(d.scale!==undefined)annualScale=!!+v;
  else return;
  refreshReport();
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||!result)return;
  if(d.report){
    if($('dialog').open){$('dialog').close();selected=reportYear=-1}
    reportType=d.report;reportView='table';sheet='goods';page='book';
  }else if(d.rview)reportView=d.rview;
  else if(d.compare!==undefined){
    const id=+d.compare;
    comparison=comparison.includes(id)?comparison.filter(k=>k!==id):[...comparison,id].sort((a,b)=>a-b);
  }else if(d.shiftPeriod)selectPeriod((selected<0?result.ledger.length-1:selected)+Number(d.shiftPeriod)*(reportType==='month'?1:12));
  else if(d.follow!==undefined)selected=reportYear=-1;
  else if(d.rpage||d.cpage){tablePage+=Number(d.rpage||0);columnPage+=Number(d.cpage||0);fitTable();return}
  else return;
  refreshReport();
});
const visualSize=new ResizeObserver(()=>{drawPlot();fitTable()});
function mountVisual(){
  visualSize.disconnect();
  const box=$('.plotFrame,.ledgerGrid');
  if(box){visualSize.observe(box);drawPlot();fitTable()}
}
