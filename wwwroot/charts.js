// 所有图表使用对应月份已冻结的报价与报表，不从当前库存倒推历史。
const inks=['#206756','#bd6c28','#4a65a5','#849125','#9f4561','#755590','#247b97','#95513b'];
const pick=(attr,values,value,label)=>`<label>${label} <select aria-label="${label}" data-chart="${attr}">${values.map(([k,v])=>`<option value="${k}" ${k==value?'selected':''}>${v}</option>`).join('')}</select></label>`;
let plotsData,probe=-1;
function chart(rows,lines,labels,unit){
  if(!lines.length)return '<p>请至少选择一个城镇和一种物资。</p>';
  const N=rows.length,at=probe<0?N-1:Math.min(probe,N-1);
  const lo=Math.min(...lines.map(l=>Math.min(...l.data))),hi=Math.max(...lines.map(l=>Math.max(...l.data)));
  const x=i=>N===1?248:66+i*366/(N-1), y=n=>hi===lo?95:166-(n-lo)*138/(hi-lo);
  plotsData={lines,labels,x,y};
  const tickCount=hi===lo?1:5;
  return `<div class="graph">
    <svg viewBox="0 0 446 202" role="img" aria-label="${labels[0]} 到 ${labels.at(-1)}，最小 ${fmt(lo)}，最大 ${fmt(hi)} ${unit}">
    ${Array.from({length:tickCount},(_,i)=>{
      const n=lo+(hi-lo)*i/4;
      return `<path d="M66 ${y(n)}H433" stroke="#d6d6c4"/><text x="59" y="${y(n)+4}" text-anchor="end">${fmt(n)}</text>`;
    }).join('')}
    ${lines.map((l,i)=>`<polyline vector-effect="non-scaling-stroke" fill="none" stroke="${l.color}" stroke-width="${lines.length>12?1.4:2.2}" stroke-linejoin="round" stroke-dasharray="${['none','7 3','2 3','9 2 2 2'][Math.floor(i/8)%4]}" points="${l.data.map((n,j)=>x(j).toFixed(1)+','+y(n).toFixed(1)).join(' ')}"><title>${l.label}</title></polyline>`).join('')}
    <path class="cursorLine" d="M${x(at)} 15V175" stroke="#80663b" stroke-dasharray="3 4"/>
    ${lines.map(l=>`<circle cx="${x(at)}" cy="${y(l.data[at])}" fill="${l.color}" r="3.8" stroke="#fff8e8"/>`).join('')}
    <text x="66" y="193">${labels[0]}</text>${N>1?`<text x="432" y="193" text-anchor="end">${labels.at(-1)}</text>`:''}</svg>
    <input aria-label="查看图中各期数值" type="range" min="0" max="${N-1}" value="${at}" ${N===1?'disabled':''}>
    <div class="hint"><strong class="chartTime">${labels[at]}</strong><span>${unit} · ${N===1?'首期数据':'移动光标查看数值'}</span></div>
    <div class="keyRows">${lines.map((l,i)=>`<div data-line="${i}"><i style="background:${l.color}"></i><span>${l.label}</span><b>${fmt(l.data[at])}</b></div>`).join('')}</div>
    </div>`;
}
function inspectChart(g,i){
  const {lines,labels,x,y}=plotsData;
  i=Math.max(0,Math.min(i,labels.length-1));
  probe=i===labels.length-1?-1:i;
  g.querySelector('input').value=i;
  g.querySelector('.chartTime').textContent=labels[i];
  g.querySelector('.cursorLine').setAttribute('d','M'+x(i)+' 15V175');
  const values=g.querySelectorAll('.keyRows b');
  g.querySelectorAll('circle').forEach((dot,j)=>{
    dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(lines[j].data[i]));
    values[j].textContent=fmt(lines[j].data[i]);
  });
}
document.addEventListener('pointermove',e=>{
  const svg=e.target.closest('.graph svg');if(!svg)return;
  const box=svg.getBoundingClientRect();
  inspectChart(svg.closest('.graph'),Math.round(((e.clientX-box.left)*446/box.width-66)/366*(plotsData.labels.length-1)));
});
document.addEventListener('input',e=>{
  if(e.target.matches('.graph input'))inspectChart(e.target.closest('.graph'),+e.target.value);
});
const quote={towns:[1,2,3,4,5,6],items:[0],kind:'ask',span:12,unit:'gold'};
function setPriceSource(i,id){
  quote.items=[i];quote.towns=id?[id]:[1,2,3,4,5,6];probe=-1;openTrade('prices');
}
function priceComparison(r){
  const all=result.preview?[...result.ledger,r]:result.ledger;
  const rows=all.slice(-quote.span);
  const towns=r.world.towns;
  const choices=(key,label,values)=>`<div class="hint">${label}<button data-all="${key}">全选</button><button data-clear-quote="${key}">清空</button></div>
    <div class="chips">${values.map((v,k)=>`<button data-filter="${key}" data-id="${k}" aria-pressed="${quote[key].includes(k)}">${v}</button>`).join('')}</div>`;
  const lines=quote.towns.flatMap(id=>quote.items.map(i=>{
    const raw=rows.map(row=>row.world.towns[id][quote.kind][i]);
    const data=quote.unit==='gold'?raw:raw.map(p=>(p/raw[0]-1)*100);
    return {label:towns[id].name+' · '+names[i],data};
  }));
  lines.forEach((l,i)=>l.color=i<8?inks[i]:'hsl('+Math.round(i*137.5%360)+' 54% 39%)');
  return `<section class="card quotesChart">${title('chart','七镇行情',`<span>${lines.length} 条曲线</span>`)}
    <div class="filters">${pick('kind',[['ask','卖方要价'],['bid','收购出价'],['prices','本地估价']],quote.kind,'口径')}
    ${pick('span',[[6,'半年'],[12,'一年'],[36,'三年'],[120,'十年'],[0,'全部']],quote.span,'区间')}
    ${pick('unit',[['gold','单价'],['change','涨跌幅']],quote.unit,'显示')}</div>
    ${choices('towns','城镇',towns.map(t=>t.name))}${choices('items','物资',names.slice(0,8))}
    <div class="hint"><button data-preset="one">只看当前商品</button><button data-preset="town">本镇全品类</button><button data-preset="save">保存自选</button><button data-preset="load">恢复自选</button></div>
    ${chart(rows,lines,rows.map(row=>date(row.month)),quote.unit==='gold'?'金 / 单位':'%')}
    <p>各镇月初报价，不含运费。涨跌幅以区间首月为基准。${result.preview?'最后一点为本月报价。':''}</p></section>`;
}
let metric='pop',chartItem=0;
function trend(rows,annual=false){
  const fields={pop:['期末人口','人',r=>r.after.total],gold:['镇库','金',r=>r.account.money.end],
    balance:['财政净变','金',r=>r.account.money.end-r.account.money.start],tax:['税收','金',r=>r.account.money.tax],
    mood:['幸福度','点',r=>r.well.happiness],move:['迁入','人',r=>r.development.arrivals],
    stock:['产销库存',units[chartItem],r=>r.account.goods[chartItem].end]};
  let [label,unit,read]=fields[metric],series=[[label,read]];
  if(metric==='stock')series=[['期末库存',read],['生产',r=>r.account.goods[chartItem].made],['耗用',r=>{const g=r.account.goods[chartItem];return g.input+g.used+g.construction}]];
  if(metric==='pop')series.push(['住房容量',r=>r.well.capacity]);
  const lines=series.map(([label,get],i)=>({label,color:inks[i],data:rows.map(get)}));
  return `<section class="card">${title('chart',annual?'年内走势':'近月走势',pick('metric',Object.entries(fields).map(([k,f])=>[k,f[0]]),metric,'指标'))}
    ${metric==='stock'?pick('item',names.slice(0,8).map((v,i)=>[i,v]),chartItem,'商品'):''}
    ${chart(rows,lines,rows.map(row=>date(row.month)),unit)}</section>`;
}

function rankings(rows){
  const towns=rows.at(-1).world.towns;
  const data=towns.map((t,i)=>{
    const months=rows.map(r=>r.world.towns[i]),first=months[0];
    const sum=fn=>months.reduce((n,m)=>n+fn(m),0);
    return [t.endPopulation,t.endPopulation-first.population,sum(m=>m.arrivals),sum(m=>m.born),t.endGold,t.endGold-first.openingGold,
      sum(m=>m.revenue),sum(m=>m.netTrade-m.freight),sum(m=>m.happiness)/months.length,t.jobs,t.openPlots,
      sum(m=>m.shortage.every(v=>!v)?1:0),sum(m=>m.hungerDeaths),t.unemployed,
      ...names.slice(0,8).map((_,k)=>sum(m=>m.output[k]))];
  });
  const labels=['人口','人口净增','迁入','出生','镇库','财政净增','税收','贸易净收入','幸福度','岗位','开放土地','足额供应月数','饥荒死亡','失业人数',...names.slice(0,8).map(n=>n+'产量')];
  const ranked=labels.map((label,k)=>{
    const values=data.map(row=>row[k]),lower=k===12||k===13;
    const rank=i=>1+values.filter(v=>lower?v<values[i]:v>values[i]).length;
    const pos=rank(0);
    return {pos,html:`<details><summary><span>${label}</span><b>${fmt(values[0])}</b><strong class="${pos<=3?'medal':''}">第 ${pos} 名</strong></summary>
      ${towns.slice().sort((a,b)=>rank(a.id)-rank(b.id)).map(t=>`<div class="rankline"><span>${rank(t.id)}　${t.name}</span><meter min="0" max="${Math.max(...values)-Math.min(0,...values)||1}" value="${values[t.id]-Math.min(0,...values)}"></meter><b>${fmt(values[t.id])}</b></div>`).join('')}</details>`};
  });
  return `<section class="card ranks">${title('town','地区排名',`<span>河谷镇 · ${towns.length} 镇</span>`)}
    <div class="honors">第一名 <b>${ranked.filter(x=>x.pos===1).length}</b> 项　　前三名 <b>${ranked.filter(x=>x.pos<=3).length}</b> 项</div>
    <p>按本年已结算月份比较。库存、人口和岗位取期末，幸福度取均值，收支与产量累计。失业和饥荒死亡越少越好，同值并列。点击指标展开七镇。</p>
    ${ranked.map(x=>x.html).join('')}</section>`;
}
document.addEventListener('change',e=>{
  const key=e.target.dataset.chart;if(!key)return;
  const v=e.target.value;
  if(key==='metric')metric=v;else if(key==='item')chartItem=+v;
  else quote[key]=key==='span'?+v:v;
  probe=-1;render();
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d)return;
  if(d.report||d.month!==undefined||d.tradeview)probe=-1;
  if(!d.filter&&!d.clearQuote&&!d.all&&!d.preset)return;
  if(d.filter){
    const list=quote[d.filter],id=+d.id;
    quote[d.filter]=list.includes(id)?list.filter(k=>k!==id):[...list,id];
  }
  if(d.clearQuote)quote[d.clearQuote]=[];
  if(d.all)quote[d.all]=Array.from({length:d.all==='towns'?7:8},(_,i)=>i);
  if(d.preset==='one'){quote.items=[tradeItem];quote.towns=[1,2,3,4,5,6]}
  if(d.preset==='town'){quote.items=[0,1,2,3,4,5,6,7];quote.towns=[0]}
  if(d.preset==='save'||d.preset==='load'){
    try{
      const key='town-quotes-v1';
      if(d.preset==='save'){localStorage.setItem(key,JSON.stringify(quote));toast('自选行情已保存');return}
      const saved=JSON.parse(localStorage.getItem(key));if(!saved){toast('尚未保存自选行情');return}
      Object.assign(quote,saved);
    }catch{toast('无法读写自选行情');return}
  }
  probe=-1;render();
});

for(const type of ['pointerover','pointerout'])document.addEventListener(type,e=>{
  const row=e.target.closest('[data-line]');if(!row||row.contains(e.relatedTarget))return;
  row.closest('.graph').querySelectorAll('polyline,circle').forEach((shape,i)=>{
    const on=type==='pointerover'&&i%plotsData.lines.length!==+row.dataset.line;
    shape.style.opacity=on?'.1':'1';
  });
});
