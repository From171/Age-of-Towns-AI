let tradePartner=1,tradeItem=0,tradeDir='buy',tradeView='orders';
let tradeMonth=-1,tradeFilter='all',goodsFilter=-1;
function openTrade(view,filter='all',index=-1){
  if(!result||busy)return;
  tradeView=view;tradeFilter=filter;tradeMonth=index;goodsFilter=-1;
  navigate('market');
}
function requestState(r,offer){
  if(r.orders.deals.some(d=>d.request===offer.id))return '已接受';
  if(r.orders.declined?.includes(offer.id))return '已拒绝';
  return r===result.preview?'待回复':'已过期';
}
function pendingRequests(r){
  return r.world.requests.filter(o=>requestState(r,o)==='待回复');
}
function monthPicker(){
  return `<select id="tradeMonth" aria-label="查阅月份"><option value="-1">本月</option>
    ${result.ledger.slice().reverse().map(r=>`<option value="${r.month}">${date(r.month)}</option>`).join('')}</select>`;
}
function routeBetween(a,b){return result.network.routes[a][b]}
function freight(route,item,n){
  return n?4+Math.ceil(route.rate*result.network.weights[item]*n/10000):0;
}
function routeLine(a,b,r){
  const route=routeBetween(a,b);
  const stops=[a,...route.legs.map(id=>{
    const e=result.network.links[Math.abs(id)-1];return id>0?e.b:e.a;
  })];
  return stops.map(id=>r.world.towns[id].name).join(' → ')+' · '+
    [route.road?'陆路 '+route.road+' km':'',route.water?'水路 '+route.water+' km':''].filter(Boolean).join(' + ')+
    ' · '+route.days+' 天（'+route.months+' 个月）';
}
function requestsPage(r){
  const cards=r.world.requests.map(o=>{
    const d=o.deal,i=d.item,partner=r.world.towns[d.partner],buy=d.quantity>0;
    const status=requestState(r,o),n=Math.abs(d.quantity),overlap=d.months>1&&r.contracts.some(c=>c.item===i),
      ok=!overlap&&n<=tradeLimit(partner,i,buy,r.current);
    const from=buy?d.partner:0,to=buy?0:d.partner,path=routeBetween(from,to);
    const fee=freight(path,i,n),cash=-d.quantity*o.price-(buy?fee:0);
    const wear=r.sectors.reduce((sum,s)=>sum+Math.ceil(s.workers/r.well.toolLife),0);
    const warning=status==='待回复'&&!buy&&i===3&&r.current.stock[i]-n<wear?
      '<p class="down">发货后工具不足，部分岗位可能停工。</p>':'';
    const answer=status==='待回复'?`<div class="answer">
      <button data-decline="${o.id}">拒绝</button>
      <button class="primary" data-accept="${o.id}" ${ok?'':'disabled'}>${ok?(d.months>1?'接受并签约':'接受并发货'):overlap?'已有同类合同':'库存或资金不足'}</button></div>`:'';
    return `<article class="request"><h3>${art(i)}${partner.name} · ${buy?'出售':'求购'}${names[i]}<small>${status}</small></h3>
      <p><b>${d.months>1?'锁价长约 · '+d.months+' 期':'单次现货'}</b>　河谷镇${buy?'买入':'卖出'} ${fmt(n)} ${units[i]} × ${o.price} 金${d.months>1?' / 月':''}</p>
      <p>${routeLine(from,to,r)}<br>首批到货 ${date(r.month+path.months)} · 每批运费 ${fee} 金（${buy?'我方':'对方'}承担）</p>
      <p>本期收支 ${delta(cash)} 金${d.months>1?' · 足额合计 '+delta(cash*d.months)+' 金':''}</p>
      ${warning}<div class="hint">${names[i]}库存 ${fmt(r.current.stock[i])} ${units[i]} ${answer}</div></article>`;
  }).join('');
  return `<section class="card">${title('quill','贸易请求',monthPicker())}
    <p>接受即发出首批货物，长约随后每月自动发货。买方发货时支付货款和运费。拒绝不扣款，未答复的请求在当月结算后自动失效。</p>
    ${cards||'<p>本月没有新的贸易请求。</p>'}</section>`;
}
function historyPage(current){
  const all=result.preview?[...result.ledger,current]:result.ledger;
  const rows=tradeMonth===-2?all.slice().reverse():[all[tradeMonth]||current];
  const towns=current.world.towns;
  const link=tradeFilter.startsWith('leg')?+tradeFilter.slice(3):-1;
  const segment=result.network.links[link];
  const pair=tradeFilter.includes('-')?tradeFilter.split('-').map(Number):null;
  const selectedLabel=segment?towns[segment.a].name+' ↔ '+towns[segment.b].name+' · 途经':pair?towns[pair[0]].name+' → '+towns[pair[1]].name:tradeFilter==='all'?'全部商路':towns[+tradeFilter].name+'往来';
  const menu=`<div class="filters"><select id="tradeMonth" aria-label="成交月份"><option value="-1">本月</option><option value="-2">建镇至今</option>
    ${result.ledger.slice().reverse().map(r=>`<option value="${r.month}">${date(r.month)}</option>`).join('')}</select>
    <select id="tradeFilter" aria-label="交易范围"><option value="all">全部商路</option>
    ${towns.map(t=>`<option value="${t.id}">${t.name}往来</option>`).join('')}
    ${pair||segment?`<option value="${tradeFilter}">${selectedLabel}</option>`:''}</select>
    <select id="goodsFilter" aria-label="成交物资"><option value="-1">全部物资</option>
    ${names.slice(0,8).map((n,k)=>`<option value="${k}">${n}</option>`).join('')}</select></div>`;
  const trades=rows.flatMap(r=>r.world.trades.map(t=>({...t,month:r.month}))).filter(t=>
    (goodsFilter<0||goodsFilter===t.item)&&(segment?routeBetween(t.seller,t.buyer).legs.some(k=>Math.abs(k)===link+1):pair?t.seller===pair[0]&&t.buyer===pair[1]:
      tradeFilter==='all'||t.seller===+tradeFilter||t.buyer===+tradeFilter));
  const total=trades.reduce((a,t)=>a+t.value,0);
  const net=trades.reduce((a,t)=>a+(!t.seller?t.value:!t.buyer?-t.value-t.freight:0),0);
  const summary=stats([['成交笔数',fmt(trades.length)+' 笔','合同发运 '+trades.filter(t=>t.contract).length+' 笔'],
      ['货款总额',fmt(total)+' 金','另付运费 '+fmt(trades.reduce((n,t)=>n+t.freight,0))+' 金'],['本镇净额',sign(net)+' 金','已扣本镇运费']]);
  const volumes=names.slice(0,8).map((name,i)=>{
    const n=trades.reduce((v,t)=>v+(t.item===i?t.quantity:0),0);
    return n?`<span>${art(i)}${name} ${fmt(n)} ${units[i]}</span>`:'';
  }).join('');
  const routeSummary=segment?`<p>${segment.water?'水路':'陆路'} ${segment.km} km · 显示途经该段的双向发运，含中转。点击下方起讫城镇可筛选单向商路。</p>`:pair?`<p>${routeLine(...pair,current)} · 买方承担运费</p>`:'';
  const items=trades.map(t=>`<div class="pact"><button data-trades="${t.seller}-${t.buyer}" data-index="${tradeMonth}">${art(t.item)}${towns[t.seller].name} → ${towns[t.buyer].name}</button>
    <span>${names[t.item]} ${fmt(t.quantity)} ${units[t.item]} × ${t.price} 金</span>
    <b>${fmt(t.value)} 金</b><small>${t.request?'应邀 · ':''}${t.contract?'合同':'现货'} · 运费 ${t.freight} 金 · ${date(t.depart)} 发 → ${date(t.arrival)} 到</small></div>`).join('');
  const storage=rows.length===1&&['all','0'].includes(tradeFilter)?rows[0].orders.deals.filter(d=>!d.months&&(goodsFilter<0||goodsFilter===d.item)).map(d=>
    `<p>${names[d.item]} · ${d.quantity>0?'封存':'提取'} ${fmt(Math.abs(d.quantity))} ${units[d.item]}</p>`).join(''):'';
  return `<section class="card">${title('route',selectedLabel,pair||segment?'<button data-trades="all">全部商路</button>':'')}
    ${menu}${routeSummary}${summary}<div class="volumes">${volumes}</div>
    ${items||'<p>所选条件下没有成交记录。</p>'}
    ${storage?'<h3>本镇调库</h3>'+storage:''}</section>`;
}
function cargoPage(row){
  function list(ships){
    return ships.map(t=>`<div class="pact"><b>${art(t.item)}${names[t.item]} ${t.quantity} ${units[t.item]}</b>
      <span>${fmt(t.value)} 金 + 运费 ${t.freight} 金</span>
      <small>${routeLine(t.seller,t.buyer,row)}<br>${date(t.depart)} 发 → ${date(t.arrival)} 到</small></div>`).join('')||'<p>暂无货物。</p>';
  }
  const local=t=>!t.seller||!t.buyer;
  return `<section class="card">${title('route','本镇运输',monthPicker())}
    <h3>在途</h3>${list(row.world.inTransit.filter(local))}
    <h3>本月抵达</h3>${list(row.world.arrivals.filter(local))}</section>`;
}
function tradePanel(r){
  const count=pendingRequests(r).length;
  const row=result.ledger[tradeMonth]||r;
  return tabs('tradeview',[['orders','下单'],['requests','请求'+(count?' '+count:'')],['contracts','合同'],['cargo','运输'],['history','成交明细']],tradeView)+
    (tradeView==='orders'?market(r):tradeView==='requests'?requestsPage(row):
      tradeView==='cargo'?cargoPage(row):tradeView==='contracts'?`<section class="card">${title('book','河谷镇合同',monthPicker())}
      ${agreements(row)||'<p>当月没有执行中的合同。</p>'}<p>当月交易净额 ${delta(row.account.money.trade-row.account.money.freight)} 金</p></section>`:historyPage(r));
}
function syncTradeFilters(){
  if(!$('#tradeMonth'))return;
  $('#tradeMonth').value=tradeMonth;
  if($('#tradeFilter'))$('#tradeFilter').value=tradeFilter;
  if($('#goodsFilter'))$('#goodsFilter').value=goodsFilter;
}
document.addEventListener('change',e=>{
  if(e.target.id==='tradeMonth')tradeMonth=+e.target.value;
  else if(e.target.id==='tradeFilter')tradeFilter=e.target.value;
  else if(e.target.id==='goodsFilter')goodsFilter=+e.target.value;
  else return;
  render();
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy||!result)return;
  if(d.trades){openTrade('history',d.trades,d.index===undefined?-1:+d.index);return}
  if(d.tradeview){openTrade(d.tradeview);return}
  if(!result.preview||!(d.accept||d.decline))return;
  const offer=pendingRequests(result.preview).find(o=>o.id===+(d.accept||d.decline));
  if(!offer)return;
  if(d.accept)submit({deals:[...game.draft.deals,offer.deal]},'已接受请求，首批货物已发出');
  else submit({declined:[...(game.draft.declined||[]),offer.id]},'已拒绝请求');
});

function tradeLimit(t,i,buy,now){
  const route=routeBetween(buy?t.id:0,buy?0:t.id);
  const price=buy?t.ask[i]:t.bid[i],cash=buy?now.gold:t.gold;
  let lo=0,hi=buy?t.supply[i]:Math.min(t.demand[i],now.stock[i]);
  while(lo<hi){
    const n=Math.ceil((lo+hi)/2);
    if(n*price+freight(route,i,n)<=cash)lo=n;else hi=n-1;
  }
  return lo;
}
// 与当前伙伴、方向一致的逐月实际报价，末点包含本月预演。
function priceHistory(t,i,buy){
  const rows=result.ledger.slice(result.preview?-11:-12);
  if(result.preview)rows.push(result.preview);
  const data=rows.map(r=>r.world.towns[t.id][buy?'ask':'bid'][i]);
  if(data.length<2)return '';
  const low=Math.min(...data),high=Math.max(...data);
  const points=data.map((p,k)=>[3+106*k/(data.length-1),high===low?18:31-26*(p-low)/(high-low)]);
  const [x,y]=points.at(-1);
  return `<div class="trend" title="逐月报价　${data.join(' → ')} 金">
    <span>${t.name} · 近 ${data.length} 个月${buy?'买入':'卖出'}价　${low===high?low:low+'–'+high} 金</span>
    <svg class="spark" viewBox="0 0 112 36" aria-label="逐月报价 ${data.join('、')} 金">
    <polyline fill="none" stroke="#39775f" stroke-width="2" points="${points.join(' ')}"/>
    <circle fill="#b57a28" cx="${x}" cy="${y}" r="3"/></svg></div>`;
}
function market(r){
  const now=r.current,i=tradeItem,towns=r.world.towns,t=towns[tradePartner];
  const active=r.contracts.find(c=>c.item===i);
  const buy=tradeDir==='buy',store=['store','release'].includes(tradeDir);
  return `<section class="card">${title('scale','交易与仓储',`<span>可用镇库 <b>${fmt(now.gold)}</b> 金</span>`)}
   <div class="wares">${names.slice(0,8).map((n,k)=>`<button data-ware="${k}" aria-pressed="${i===k}">${art(k)}${n}</button>`).join('')}</div>
   <div class="offer" data-item="${i}">
    <div class="quotes"><span>仓库 <b>${fmt(now.stock[i])}</b></span><span>储备 <b>${fmt(now.stored[i])}</b></span><span>本地估价 <b>${r.sectors[i].price}</b> 金</span></div>
    ${tabs('dir',[['buy','买入'],['sell','卖出'],['store','封存'],['release','提取']],tradeDir)}
    ${store?'<p>封存后不参加生产和消费，提取后立即可用。</p>':`<div class="partners">${towns.slice(1).map(other=>{
      const max=tradeLimit(other,i,buy,now);
      return `<button data-counter="${other.id}" aria-pressed="${other===t}">
        <b>${other.name}</b><span>${buy?other.ask[i]:other.bid[i]} 金</span>
        <small>可${buy?'买':'卖'} ${fmt(max)} ${units[i]}</small></button>`;
    }).join('')}</div><p>${t.name} · 可供 ${fmt(t.supply[i])}，求购 ${fmt(t.demand[i])}，镇库 ${fmt(t.gold)} 金。货价不含运费。<br>${routeLine(buy?t.id:0,buy?0:t.id,r)} · 首批 ${date(r.month+routeBetween(buy?t.id:0,buy?0:t.id).months)} 到货。</p>${priceHistory(t,i,buy)}`}
    ${active&&!store?`<p>${names[i]}已有合同，本月只可追加现货。</p>`:''}
    ${result.preview?`<div class="dealrow">${stepper('qty',names[i]+'数量',1,100000,'数量（'+units[i]+'）')}
    ${store?'':stepper('term',names[i]+'期限',1,active?1:Math.min(24,360-r.month),'期限（月）')}</div>
    <div class="dealrow"><span class="price"></span><button class="primary" data-action="deal" disabled>确认交易</button></div>`:'<p>本局已结束。</p>'}
    </div>
    <p>发货时付款，货到后才能使用。每批买方付 4 金起运费，另加（陆路公里 × 3 + 水路公里）× ${names[i]}货重系数 ${result.network.weights[i]} × 数量 ÷ 10,000，向上取整。选择 2 至 24 个月可签锁价合同，签约月为首期。每月先履行旧约，再由各镇自购，最后执行本镇新订单。</p></section>`;
}
function priceDeal(card){
  const r=result.preview;if(!r)return;
  const i=tradeItem,now=r.current,t=r.world.towns[tradePartner];
  const term=card.querySelector('.term'),qty=card.querySelector('.qty');
  const months=term?+term.value:0,n=+qty.value,buy=tradeDir==='buy';
  const q=buy||tradeDir==='store'?n:-n;
  const price=card.querySelector('.price'),btn=card.querySelector('[data-action="deal"]');
  btn.textContent=!term?'确认调拨':months>1?'签订合同':'确认交易';
  btn.disabled=true;
  const max=Math.min(months>1?5000:100000,term?tradeLimit(t,i,buy,now):tradeDir==='store'?now.stock[i]:now.stored[i]);
  qty.max=Math.max(1,max);
  if(term&&(!term.value||!term.validity.valid)){price.textContent='期限须为 1 至 '+term.max+' 的整数';return}
  if(!max){price.textContent=term?'双方资金、需求或存量不足':'没有可调拨的库存';return}
  if(!Number.isInteger(n)||n<1||n>max){price.textContent='数量须为 1 至 '+fmt(max)+' 的整数';return}
  const fee=freight(routeBetween(buy?t.id:0,buy?0:t.id),i,n),cash=-q*(buy?t.ask[i]:t.bid[i])-(buy?fee:0);
  price.textContent=!term?fmt(n)+' '+units[i]:(months>1?'每期 ':'本次 ')+sign(cash)+' 金'+(months>1?' · 足额合计 '+sign(cash*months)+' 金':'');
  if(term)price.textContent+=' · '+(buy?'含运费 ':'对方付运费 ')+fee+' 金 / 批';
  btn.disabled=false;
  return {item:i,quantity:q,months,partner:term?tradePartner:0};
}
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy||page!=='market')return;
  if(d.ware!==undefined)tradeItem=+d.ware;
  else if(d.counter)tradePartner=+d.counter;
  else if(d.dir)tradeDir=d.dir;
  else return;
  render();
});
