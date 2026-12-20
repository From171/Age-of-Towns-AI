let tradePartner=1,tradeItem=0,tradeDir='buy',tradeView='orders';
let tradeOffset=0,tradeMonth=-1,tradeFilter='all',goodsFilter=-1;
function openTrade(view,filter='all',index=-1){
  if(!result||busy)return;
  tradeView=game.watch&&['orders','requests'].includes(view)?'prices':view;tradeFilter=filter;tradeOffset=0;tradeMonth=index;goodsFilter=-1;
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
let strategy=0;
const strategyNames=['综合推荐','最短里程','最快到货','最低运费','只走陆路'];
const terms={1:'一次性交易',6:'半年',12:'一年',18:'一年半',24:'两年'};
function routeBetween(a,b,via=0){return result.network.options[via][a][b]}
function freight(route,item,n){
  return n?4+Math.ceil(route.rate*result.network.weights[item]*n/10000):0;
}
function share(fee,buy){return buy?Math.ceil(fee/2):Math.floor(fee/2)}
function routeLine(a,b,r,via=0,shipped=false){
  const route=routeBetween(a,b,via);
  const stops=[a,...route.legs.map(id=>{
    const e=result.network.links[Math.abs(id)-1];return id>0?e.b:e.a;
  })];
  return stops.map(id=>r.world.towns[id].name).join(' → ')+' · '+
    [route.road?'陆路 '+route.road+' km':'',route.downstream?'顺流 '+route.downstream+' km':'',route.upstream?'逆流 '+route.upstream+' km':'',route.transfers?'换装 '+route.transfers+' 次':''].filter(Boolean).join(' + ')+
    ' · '+route.days+' 天（'+route.months+' 个月）'+(!shipped&&unsafeLeg(route,r)!==undefined?' · 遭劫 '+r.world.defense.dangers[unsafeLeg(route,r)].lossPercent+'%，损失向上取整，余货延误 1 个月':'');
}
function requestsPage(r){
  const cards=r.world.requests.map(o=>{
    const d=o.deal,i=d.item,partner=r.world.towns[d.partner],buy=d.quantity>0;
    const status=requestState(r,o),n=Math.abs(d.quantity),overlap=d.months>1&&r.contracts.some(c=>c.item===i),
      ok=!overlap&&n<=tradeLimit(partner,i,buy,r.current);
    const from=buy?d.partner:0,to=buy?0:d.partner,path=routeBetween(from,to);
    const fee=freight(path,i,n),cash=-d.quantity*o.price-share(fee,buy);
    const wear=r.sectors.reduce((sum,s)=>sum+Math.ceil(s.workers/r.well.toolLife),0);
    const warning=status==='待回复'&&!buy&&i===3&&r.current.stock[i]-n<wear?
      '<p class="down">发货后工具不足，部分岗位可能停工。</p>':'';
    const answer=status==='待回复'?`<div class="answer">
      <button data-decline="${o.id}">拒绝</button>
      <button class="primary" data-accept="${o.id}" ${ok?'':'disabled'}>${ok?(d.months>1?'接受并签约':'接受并发货'):overlap?'已有同类合同':'库存或资金不足'}</button></div>`:'';
    return `<article class="request"><h3>${art(i)}${partner.name} · ${buy?'出售':'求购'}${names[i]}<small>${status}</small></h3>
      <p><b>${d.months>1?'锁价长约 · '+terms[d.months]+' · '+d.months+' 期':terms[1]}</b>　河谷镇${buy?'买入':'卖出'} ${fmt(n)} ${units[i]} × ${o.price} 金${d.months>1?' / 月':''}</p>
      <p>${routeLine(from,to,r)}<br>首批到货 ${date(r.month+travelMonths(path,r))} · 每批运费 ${fee} 金（我方 ${share(fee,buy)} 金）</p>
      <p>本期收支 ${delta(cash)} 金${d.months>1?' · 足额合计 '+delta(cash*d.months)+' 金':''}</p>
      ${warning}<div class="hint">${names[i]}库存 ${fmt(r.current.stock[i])} ${units[i]} ${answer}</div></article>`;
  }).join('');
  return `<section class="card">${title('quill','贸易请求',monthPicker())}
    <p>接受即发出首批货物，长约随后每月自动发货。双方发货时平摊商队运费，奇数多出的 1 金由买方付。拒绝不扣款，未答复的请求在当月结算后自动失效。</p>
    <div class="requestGrid">${cards||'<p>本月没有新的贸易请求。</p>'}</div></section>`;
}
function historyPage(current){
  const all=result.preview?[...result.ledger,current]:result.ledger;
  const rows=tradeMonth===-2?all.slice().reverse():[all[tradeMonth]||current];
  const towns=current.world.towns;
  const link=tradeFilter.startsWith('leg')?+tradeFilter.slice(3):-1;
  const segment=result.network.links[link];
  const pair=tradeFilter.includes('-')?tradeFilter.split('-').map(Number):null;
  const selectedLabel=segment?towns[segment.a].name+' ↔ '+towns[segment.b].name+' · 途经':pair?towns[pair[0]].name+' → '+towns[pair[1]].name:tradeFilter==='all'?'全部商路':towns[+tradeFilter].name+'往来';
  const menu=`<div class="filters"><select id="tradeMonth" aria-label="成交月份"><option value="-3">当前在途</option><option value="-1">本月发运</option><option value="-2">建镇至今</option>
    ${result.ledger.slice().reverse().map(r=>`<option value="${r.month}">${date(r.month)}</option>`).join('')}</select>
    <select id="tradeFilter" aria-label="交易范围"><option value="all">全部商路</option>
    ${towns.map(t=>`<option value="${t.id}">${t.name}往来</option>`).join('')}
    ${pair||segment?`<option value="${tradeFilter}">${selectedLabel}</option>`:''}</select>
    <select id="goodsFilter" aria-label="成交物资"><option value="-1">全部物资</option>
    ${names.slice(0,8).map((n,k)=>`<option value="${k}">${n}</option>`).join('')}</select></div>`;
  const trades=rows.flatMap(r=>tradeMonth===-3?r.world.inTransit:r.world.trades).filter(t=>
    (goodsFilter<0||goodsFilter===t.item)&&(segment?routeBetween(t.seller,t.buyer,t.strategy).legs.some(k=>Math.abs(k)===link+1):pair?t.seller===pair[0]&&t.buyer===pair[1]:
      tradeFilter==='all'||t.seller===+tradeFilter||t.buyer===+tradeFilter));
  const total=trades.reduce((a,t)=>a+t.value,0);
  const net=trades.reduce((a,t)=>a+(!t.seller?t.value-t.sellerFee:!t.buyer?-t.value-t.buyerFee:0),0);
  const summary=stats([[tradeMonth===-3?'在途笔数':'成交笔数',fmt(trades.length)+' 笔','合同发运 '+trades.filter(t=>t.contract).length+' 笔'],
      ['货款总额',fmt(total)+' 金','另付运费 '+fmt(trades.reduce((n,t)=>n+t.freight,0))+' 金'],['本镇净额',sign(net)+' 金','已扣本镇运费']]);
  const volumes=names.slice(0,8).map((name,i)=>{
    const n=trades.reduce((v,t)=>v+(t.item===i?(tradeMonth===-3?t.delivered:t.quantity):0),0);
    return n?`<span>${art(i)}${name} ${fmt(n)} ${units[i]}</span>`:'';
  }).join('');
  const routeSummary=segment?`<p>${segment.water?'水路':'陆路'} ${segment.km} km · 显示途经该段的双向发运，含中转。点击下方起讫城镇可筛选单向商路。 <button data-camp="${current.world.defense.dangers[link].camp}">查看辖区营寨 ›</button></p>`:pair?'<p>双方分担运费，逐笔列出实际运输路径。</p>':'';
  const size=40;
  tradeOffset=Math.max(0,Math.min(tradeOffset,Math.floor((trades.length-1)/size)*size));
  const pager=trades.length<=size?'':`<div class="hint"><button data-shift="-40" ${tradeOffset===0?'disabled':''}>‹ 上一页</button>
    <span>${tradeOffset+1}–${Math.min(trades.length,tradeOffset+size)} / ${fmt(trades.length)} 笔</span>
    <button data-shift="40" ${tradeOffset+size>=trades.length?'disabled':''}>下一页 ›</button></div>`;
  const items=trades.slice(tradeOffset,tradeOffset+size).map(t=>`<div class="pact"><button data-trades="${t.seller}-${t.buyer}" data-index="${tradeMonth}">${art(t.item)}${towns[t.seller].name} → ${towns[t.buyer].name}</button>
    <span>${names[t.item]} ${fmt(t.quantity)} ${units[t.item]} × ${t.price} 金</span>
    <b>${fmt(t.value)} 金</b><small>${t.delegated?'委托 · ':t.request?'应邀 · ':''}${t.contract?'合同':'现货'} · 运费 ${t.freight} 金（卖 ${t.sellerFee} / 买 ${t.buyerFee}） · ${strategyNames[t.strategy]} · ${routeLine(t.seller,t.buyer,current,t.strategy,true)} ${incident(t)}<br>${date(t.depart)} 发 → ${t.delivered?date(t.arrival)+' 到':'全损'} ${t.lost?`<button data-patrol-path="${t.seller},${t.buyer},${t.strategy}">查看整线护送 ›</button>`:''}</small></div>`).join('');
  const storage=tradeMonth!==-3&&rows.length===1&&['all','0'].includes(tradeFilter)?rows[0].orders.deals.filter(d=>!d.months&&(goodsFilter<0||goodsFilter===d.item)).map(d=>
    `<p>${names[d.item]} · ${d.quantity>0?'封存':'提取'} ${fmt(Math.abs(d.quantity))} ${units[d.item]}</p>`).join(''):'';
  return `<section class="card">${title('route',selectedLabel,pair||segment?`<button data-trades="all" data-index="${tradeMonth}">全部商路</button>`:'')}
    ${menu}${routeSummary}${summary}<div class="volumes">${volumes}</div>
    ${pager}${items||'<p>所选条件下没有成交记录。</p>'}${pager}
    ${storage?'<h3>本镇调库</h3>'+storage:''}</section>`;
}
function cargoPage(row){
  function list(ships){
    return ships.map(t=>`<div class="pact"><b>${art(t.item)}${names[t.item]} 实运 ${t.delivered} ${units[t.item]}</b>
      <span>${fmt(t.value)} 金 + 运费 ${t.freight} 金（卖 ${t.sellerFee} / 买 ${t.buyerFee}）</span>
      <small>${routeLine(t.seller,t.buyer,row,t.strategy,true)} ${incident(t)}<br>${date(t.depart)} 发 → ${t.delivered?date(t.arrival)+' 到':'全损'} ${t.lost?`<button data-patrol-path="${t.seller},${t.buyer},${t.strategy}">查看整线护送 ›</button>`:''}</small></div>`).join('')||'<p>暂无货物。</p>';
  }
  const local=t=>!t.seller||!t.buyer;
  return `<section class="card">${title('route','本镇运输',monthPicker())}
    <h3>在途</h3>${list(row.world.inTransit.filter(local))}
    <h3>本月抵达</h3>${list(row.world.arrivals.filter(local))}</section>`;
}
function resourcesPage(r){
  const maps=districts(),towns=r.world.towns,others=towns.slice(1);
  const natural=[['iron',1],['coal',6],['timber',2]];
  const total=key=>maps.reduce((n,m)=>n+m.resources[key],0);
  const sum=(list,key,i)=>list.reduce((n,t)=>n+t[key][i],0);
  return `<section class="card geology">${title('map','七镇资源',`<span>${date(r.month)} · ${result.preview?'预计月末':'终局'}</span>`)}
    <p>矿藏与林木以份计。采出后才进入仓库。点击镇名查看当地地块。</p>
    ${natural.map(([key,i])=>{
      const max=total(key+'Max'),left=total(key);
      return `<div class="deposit">${art(i)} <b>${names[i]}</b>　${fmt(left)} / ${fmt(max)}
       <div class="meter"><i style="width:${left/max*100}%"></i></div>
       <small>本月采出 ${fmt(sum(towns,'output',i))}　·　${i===2?'本月再生 '+fmt(total('regrowth')):'累计开采 '+fmt(max-left)}</small></div>`;
    }).join('')}
    <div class="region-grid"><b>剩余量</b><b>铁矿</b><b>煤层</b><b>林木</b>
    ${towns.map(t=>`<button data-city="${t.id}">${t.name}</button>`+natural.map(([key])=>{
      const v=maps[t.id].resources;
      return `<span>${v[key+'Max']?fmt(v[key]):'无'}</span>`;
    }).join('')).join('')}</div></section>
    <section class="card geology">${title('scale','外镇可售库存')}
    <p>汇总六座外镇当前报价中的可售量，已扣除保留库存。选择货源可查看到货时间与运费。</p>
    ${names.slice(0,8).map((name,i)=>{
      const sellers=others.filter(t=>t.supply[i]>0).sort((a,b)=>b.supply[i]-a.supply[i]);
      return `<div class="deposit">${art(i)} <b>${name}</b>　${fmt(sum(others,'supply',i))} ${units[i]}
        <div class="sources">${sellers.map(t=>`<button data-source="${i}" data-origin="${t.id}" ${result.preview?'':'disabled'}>${t.name} ${fmt(t.supply[i])} ›</button>`).join('')||'<small>暂无可售余量</small>'}</div></div>`;
    }).join('')}</section>`;
}
function stewardPanel(r){
  const enabled=r.world.delegating,oneshot=r.orders.steward===1;
  const arranged=r.world.trades.filter(t=>t.delegated);
  const net=arranged.reduce((n,t)=>n+(t.seller===0?t.value-t.sellerFee:-t.value-t.buyerFee),0);
  return `<section class="card steward">${title('quill','贸易委托',`<span>${enabled?'每月自动签约':oneshot?'仅本月代办':'手动经营'}</span>`)}
    <div class="hint"><span>本月委托发运 <b>${arranged.length} 笔</b>　净额 ${delta(net)} 金</span>
    <div class="chips">${!enabled&&!oneshot?'<button data-steward="1">代办本月</button>':''}
    ${enabled||oneshot?'<button data-steward="0">停止委托</button>':''}
    ${enabled?'':'<button data-steward="2">每月自动签约</button>'}</div></div>
    <details ${arranged.length&&(tradeView!=='orders'||r.orders.steward)?'open':''}><summary>查看委托规则与货单</summary>
    <p>按缺口补货、出售盈余，比较含本方运费的报价。每种物资最多新开一单，满 24 单位且无需急补时优先签半年约。手动订单优先，跳过已拒绝的伙伴。保留工程款、材料与目标库存，采购预留 6,000 金。停止委托后继续履行已结算月份签下的合同。</p>
    ${arranged.map(t=>`<div class="autoLine"><b>${mapData.towns[t.seller||t.buyer].name}</b> ${t.buyer===0?'购入':'售出'}${names[t.item]} ${t.quantity} ${units[t.item]}　${t.contract?'半年约':'现货'}　${delta(t.seller===0?t.value-t.sellerFee:-t.value-t.buyerFee)} 金　${t.delivered?date(t.arrival)+' 到':'全损'} ${incident(t)}</div>`).join('')||'<p>本月暂无符合条件的委托交易。</p>'}</details></section>`;
}
function tradePanel(r){
  const count=pendingRequests(r).length;
  const row=result.ledger[tradeMonth]||r;
  return tabs('tradeview',[['orders','下单'],['requests','请求'+(count?' '+count:'')],['prices','行情'],['contracts','合同'],['cargo','运输'],['regions','资源'],['history','成交明细']].filter(([v])=>!game.watch||!['orders','requests'].includes(v)),tradeView)+
    (!game.watch&&result.preview&&row===r&&['orders','requests','contracts'].includes(tradeView)?stewardPanel(r):'')+
    (tradeView==='prices'?priceComparison(r):tradeView==='regions'?resourcesPage(r):tradeView==='orders'?market(r):tradeView==='requests'?requestsPage(row):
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
  tradeOffset=0;
  render();
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy||!result)return;
  if(d.steward!==undefined){submit({steward:+d.steward},['已停止委托','已代办本月贸易','每月自动签约已开启'][+d.steward]);return}
  if(d.shift){tradeOffset+=+d.shift;render();$('#scrollPane').scrollTop=0;return}
  if(d.trades){openTrade('history',d.trades,d.index===undefined?-1:+d.index);return}
  if(d.tradeview){openTrade(d.tradeview);return}
  if(!result.preview||!(d.accept||d.decline))return;
  const offer=pendingRequests(result.preview).find(o=>o.id===+(d.accept||d.decline));
  if(!offer)return;
  if(d.accept)submit({deals:[...game.draft.deals,offer.deal]},'已接受请求，首批货物已发出');
  else submit({declined:[...(game.draft.declined||[]),offer.id]},'已拒绝请求');
});

function tradeLimit(t,i,buy,now,via=0){
  const route=routeBetween(buy?t.id:0,buy?0:t.id,via);
  const price=buy?t.ask[i]:t.bid[i],cash=buy?now.gold:t.gold;
  let lo=0,hi=buy?t.supply[i]:Math.min(t.demand[i],now.stock[i]);
  while(lo<hi){
    const n=Math.ceil((lo+hi)/2);
    if(n*price+share(freight(route,i,n),true)<=cash)lo=n;else hi=n-1;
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
      const max=tradeLimit(other,i,buy,now,strategy);
      return `<button data-counter="${other.id}" aria-pressed="${other===t}">
        <b>${other.name}</b><span>${buy?other.ask[i]:other.bid[i]} 金</span>
        <small>可${buy?'买':'卖'} ${fmt(max)} ${units[i]}</small></button>`;
    }).join('')}</div><p>${t.name} · 可供 ${fmt(t.supply[i])}，求购 ${fmt(t.demand[i])}，镇库 ${fmt(t.gold)} 金。货价不含运费。<br>${routeLine(buy?t.id:0,buy?0:t.id,r,strategy)} · 首批 ${date(r.month+travelMonths(routeBetween(buy?t.id:0,buy?0:t.id,strategy),r))} 到货。 <button data-patrol-path="${buy?t.id:0},${buy?0:t.id},${strategy}">查看整线护送 ›</button></p>${routingChoices(t,i,buy)}${priceHistory(t,i,buy)}`}
    ${active&&!store?`<p>${names[i]}已有合同，本月只可追加现货。</p>`:''}
    ${result.preview?`<div class="dealrow">${stepper('qty',names[i]+'数量',1,100000,'数量（'+units[i]+'）')}
    ${store?'':`<label>期限 <select class="term" aria-label="期限">${Object.entries(terms).filter(([n])=>+n===1||(!active&&+n<=result.limit-r.month)).map(([n,label])=>`<option value="${n}">${label}</option>`).join('')}</select></label>`}</div>
    <div class="chips quick">${[25,50,75,100].map(n=>`<button data-percent="${n}">${n===100?'MAX':n+'%'}</button>`).join('')}<span class="maxQty"></span></div>
    <div class="dealrow"><span class="price"></span><button class="primary" data-action="deal" disabled>确认交易</button></div>`:'<p>本局已结束。</p>'}
    </div>
    <p>发货时付款，货到后才能使用。运费付给商队并退出七镇，双方平摊，奇数多出的 1 金由买方付。每批 4 金起运费，另加（陆路公里 × 3 + 顺流公里 + 逆流公里 × 2 + 换装次数 × 30）× ${names[i]}货重系数 ${result.network.weights[i]} × 数量 ÷ 10,000，向上取整。每半年为一档，最长两年，锁价并固定商路，每月发运一次，签约月为首期。每月先履行旧约，再由各镇自购，最后执行本镇新订单。</p></section>`;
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
  const max=Math.min(months>1?5000:100000,term?tradeLimit(t,i,buy,now,strategy):tradeDir==='store'?now.stock[i]:now.stored[i]);
  qty.max=Math.max(1,max);
  card.querySelector('.maxQty').textContent='上限 '+fmt(max)+' '+units[i];
  card.querySelectorAll('[data-percent]').forEach(b=>b.disabled=!max);
  for(const el of card.querySelectorAll('[data-via]')){
    const route=routeBetween(buy?t.id:0,buy?0:t.id,+el.dataset.via);
    el.querySelector('small').textContent='我方 '+share(freight(route,i,Math.max(1,Math.trunc(n))),buy)+' 金 / 批'+(unsafeLeg(route,r)!==undefined?' · 遇袭 +1 月':'');
  }
  if(term&&!terms[months]){price.textContent='请选择可用期限';return}
  if(!max){price.textContent=term?'双方资金、需求或存量不足':'没有可调拨的库存';return}
  if(!Number.isInteger(n)||n<1||n>max){price.textContent='数量须为 1 至 '+fmt(max)+' 的整数';return}
  const fee=freight(routeBetween(buy?t.id:0,buy?0:t.id,strategy),i,n),cash=-q*(buy?t.ask[i]:t.bid[i])-share(fee,buy);
  price.textContent=!term?fmt(n)+' '+units[i]:(months>1?'每期 ':'本次 ')+sign(cash)+' 金'+(months>1?' · 足额合计 '+sign(cash*months)+' 金':'');
  if(term)price.textContent+=' · 我方运费 '+share(fee,buy)+' / 共 '+fee+' 金';
  if(term){
    const leg=unsafeLeg(routeBetween(buy?t.id:0,buy?0:t.id,strategy),r);
    if(leg!==undefined)price.textContent+=' · 预计被劫 '+Math.ceil(n*r.world.defense.dangers[leg].lossPercent/100)+units[i];
  }
  btn.disabled=false;
  return {item:i,quantity:q,months,partner:term?tradePartner:0,strategy:term?strategy:0};
}
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy||page!=='market')return;
  if(d.percent){
    const input=$('.offer .qty');
    input.value=Math.max(1,Math.floor(+input.max*(+d.percent)/100));priceDeal($('.offer'));return;
  }
  if(d.via!==undefined){strategy=+d.via;render(true);return}
  if(d.ware!==undefined)tradeItem=+d.ware;
  else if(d.counter)tradePartner=+d.counter;
  else if(d.dir)tradeDir=d.dir;
  else return;
  render();
});

function routingChoices(t,i,buy){
  return `<div class="routing">${strategyNames.map((name,via)=>{
    const route=routeBetween(buy?t.id:0,buy?0:t.id,via);
    const type=route.water?(route.road?'水陆':'河运'):'陆运';
    return `<button data-via="${via}" aria-pressed="${strategy===via}"><b>${name}</b><span>${type} · ${route.km} km · ${route.days} 天</span><small></small></button>`;
  }).join('')}</div>`;
}
