const $=s=>document.querySelector(s);
const names=['粮食','矿石','木材','工具','镇库','人口'], units=['千克','份','份','件','金','人'];
const jobs=['农民','矿工','伐木工','工人'], industries=['农业','采矿','伐木','制造'];
const colors=['#ce9137','#788ea6','#5c9274','#ad654d'];
const fmt=n=>(n===0?0:n).toLocaleString('zh-CN',{maximumFractionDigits:2});
const sign=n=>(n>0?'+':'')+fmt(n);
const delta=n=>`<strong class="${n<0?'down':n>0?'up':'flat'}">${sign(n)}</strong>`;
const date=n=>`第 ${Math.floor(n/12)+1} 年 · ${n%12+1} 月`;
const key='town-river-v1';
const blank=()=>({policy:{tax:15,subsidy:[0,0,0,0]},trade:[0,0,0,0],store:[0,0,0,0]});
let game={history:[],draft:blank()}, result, page='home', busy=false, version=0, timer, selected=-1, toastTime;
try{game=JSON.parse(localStorage.getItem(key))||game}catch{}
function save(){
  try{localStorage.setItem(key,JSON.stringify(game)); $('#save').innerHTML=icon('check')+'已自动保存'}
  catch{$('#save').textContent='本局未保存'}
}
function toast(text){
  clearTimeout(toastTime); $('#notice').textContent=text; $('#notice').classList.add('show');
  toastTime=setTimeout(()=>$('#notice').classList.remove('show'),3200);
}
function modal(title,html){
  $('#dialog').innerHTML=`<h2>${title}</h2>${html}`;
  $('dialog').showModal();
}
async function update(rebuild=true, candidate=game, success=''){
  const id=++version;
  busy=true; $('#next').disabled=true;
  clearTimeout(timer);
  try{
    const response=await fetch('/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(candidate)});
    if(!response.ok) throw Error('指令或存档无效，请检查输入或重新开局。');
    const next=await response.json();
    if(id!==version)return;
    game=candidate; result=next; busy=false;
    save(); render(rebuild);
    if(success) toast(success);
  }catch(e){
    if(id!==version)return;
    busy=false; $('#issue').innerHTML='暂时无法结算，请检查服务和存档。<button data-action="retry">重试</button> <button data-action="settings">存档管理</button>';
    console.error(e);
  }
}
function schedule(){
  busy=true;version++; $('#next').disabled=true; clearTimeout(timer);
  timer=setTimeout(()=>update(false),65);
}
function advance(){
  const r=result?.preview;
  if(!r||busy||r.account.errors.length)return;
  const message=`${date(r.month)} 已结算　粮食 ${sign(r.account.goods[0].end-r.account.goods[0].start)} 千克　镇库 ${sign(r.account.money.end-r.account.money.start)} 金`;
  selected=-1;
  update(true,{history:[...game.history,structuredClone(game.draft)],draft:{...blank(),policy:structuredClone(game.draft.policy)}},message);
}
function render(rebuild=true){
  if(!result)return;
  const {ledger,preview:r}=result, l=ledger.at(-1), current=r||l;
  const n=ledger.length, b=current.account.money, pop=r?r.before:l.after;
  $('#date').innerHTML=icon('calendar')+(r?date(n):'本局结束')+'<span class="dot"></span>'+ (r?'月初':'已结算 '+n+' 个月');
  $('#undo').disabled=!n; $('#next').disabled=busy||!r||r.account.errors.length>0;
  $('#issue').textContent=r?r.account.errors.join('　'):`本局已结束，${n} 个月中有 ${ledger.filter(x=>x.supplied).length} 个月四项物资供应充足。可以查看账本、撤回上月或在存档管理中重新开局。`;
  $('#stocks').innerHTML=[5,4,0,1,2,3].map(i=>{
    let f=current.account.goods[i], v=i===5?pop.total:i===4?(r?b.start:b.end):(r?f.start:f.end);
    let change=i===5?current.after.total-current.before.total:i===4?b.end-b.start:f.end-f.start;
    return `<div class="stock" title="${r?'月初数值和本月预计变化':'月末数值和末月变化'} · ${units[i]}">${art(i)}<div><div class="sub">${names[i]} <small>${units[i]}</small></div><b>${fmt(v)}</b> ${delta(change)}</div></div>`;
  }).join('');
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  const streak=n-1-ledger.findLastIndex(x=>!x.supplied);
  $('#foot').textContent=`连续供应充足 ${streak} 个月${streak>=12?' · 周年达成':''}　·　${r?'顶部增减为本月预估':'已结算'}`;
  if(page==='home'){
    if(rebuild||!$('#jobs')) $('#panels').innerHTML=`<div class="layout"><section class="card" id="jobs"></section><section class="card" id="policy">${policyForm(current,!r)}</section></div><section class="card" id="detail"></section>`;
    $('#jobs').innerHTML=jobTable(current,!!r);
    $('#budget').innerHTML=budget(current);
    $('#detail').innerHTML=details(current,!!r);
  }else if(page==='market'){
    if(rebuild||!$('#orders'))$('#panels').innerHTML=market(current,!r);
    labelCells('#orders');
    current.account.goods.forEach((g,i)=>{
      $('#out'+i).innerHTML=`<b>${fmt(g.end)}</b> / ${fmt(g.stored)}${g.lack?'<div class="down">短缺 '+fmt(g.lack)+'</div>':''}`;
      $('#paid'+i).innerHTML=delta(-g.paid);
    });
    $('#budget').innerHTML=budget(current);
  }else {$('#panels').innerHTML=book();labelCells('#panels')}
}
function labelCells(parent){
  document.querySelectorAll(parent+' table').forEach(table=>{
    const labels=Array.from(table.querySelectorAll('th'),cell=>cell.textContent);
    table.querySelectorAll('tbody tr').forEach(row=>{
      Array.from(row.cells).forEach((cell,i)=>cell.dataset.label=labels[i]);
    });
    table.classList.add('compact');
  });
}
const title=(i,t,s='')=>`<div class="title"><h2>${icon(i)}${t}</h2>${s}</div>`;
function jobTable(r,live){
  const {changes:c,account:a,before:p}=r, g=a.goods[0];
  let note=`粮食产量可满足本月需求，预计结余 ${fmt(g.end)} 千克。`;
  if(g.made<g.need)note=`本月粮食产量比需求少 ${fmt(g.need-g.made)} 千克。可提高农业补贴或买入粮食。`;
  if(g.lack)note=`口粮短缺 ${fmt(g.lack)} 千克，预计饿死 ${r.hungerDeaths} 人。请买粮或提取储备。`;
  if(!live)note='末月已结算，历史数据见月度账本。';
  const total=r.sectors.reduce((n,s)=>n+s.workers,0);
  return title('people','产业与就业',`<span>${live?'预计':'当月'}就业　<b>${fmt(total)}</b> 人</span>`)+
  `<div class="bar">${r.sectors.map((s,i)=>`<div style="background:${colors[i]};width:${100*s.workers/(total||1)}%" title="${jobs[i]} ${s.workers} 人"></div>`).join('')}</div>
  <div class="scroll"><table class="industry"><thead><tr><th>职业</th><th>人数变化</th><th>人均净利</th><th>月产量</th><th>月需求</th><th>产需差</th></tr></thead>
  <tbody>${r.sectors.map((s,i)=>`<tr><td><span class="swatch" style="background:${colors[i]}"></span>${jobs[i]}</td><td>${s.workers}　${delta(s.workers-p.jobs[i])}</td><td title="(${s.price} × ${s.output} − ${s.cost}) × (100% − ${r.orders.policy.tax}% + ${r.orders.policy.subsidy[i]}%)">${fmt(s.profit)} 金</td><td>${fmt(s.production)}</td><td>${fmt(a.goods[i].need)}</td><td>${delta(s.production-a.goods[i].need)}</td></tr>`).join('')}</tbody></table></div>
  <div class="note ${g.made>=g.need?'good':''}">${art(0)}<span>${note}</span><button data-page="market">去市场 ${icon('right')}</button></div>
  <div class="hint">${c.applicants} 人本月按净利润择业，含 ${c.adults} 名新成年人。<button data-action="jobs">分配明细 ${icon('right')}</button></div>`;
}
function policyForm(r,ended){
  const p=r.orders.policy;
  return title('policy','城镇政策',ended?'':`<button data-action="default">${icon('back')} 恢复默认</button>`)+
    `<div class="sliders">${[...p.subsidy,p.tax].map((v,i)=>{
      let max=i===4?30:80;
      return `<label>${art(i)}<span>${i===4?'利润税率':industries[i]+'补贴'}</span><input type="range" min="0" max="${max}" step="1" value="${v}" style="--ratio:${v/max*100}%" data-rate="${i}" aria-label="${i===4?'利润税率':industries[i]+'补贴'}" ${ended?'disabled':''}><output>${v}%</output></label>`;
    }).join('')}</div><div id="budget"></div>`;
}
function budget(r){
  const b=r.account.money;
  return `<div class="balance"><span>${result.preview?'预计':'末月'}财政收支</span><b>${delta(b.end-b.start)} 金</b></div><div class="hint">税收 ${fmt(b.tax)}　补贴 ${fmt(b.subsidy)}　<button data-action="finance">财政明细 ${icon('right')}</button></div>`;
}
function details(r,live){
  const {before:p,changes:c}=r;
  return title('book',live?'本月推演':'末月概况',`<button data-page="book">查阅账本 ${icon('right')}</button>`)+
    `<div class="lines"><p>月初人口　儿童 ${p.children} · 劳动 ${p.working} · 老年 ${p.elderly}</p><p>出生 ${c.born} · 成年 ${c.adults} · 退休 ${c.retired} · 自然死亡 ${c.natural} · 饥荒死亡 ${r.hungerDeaths}</p><p>月末人口　<b>${fmt(r.after.total)}</b> 人</p></div>`+
    r.account.goods.map((g,i)=>g.lack?`<p class="down">${names[i]}短缺 ${fmt(g.lack)} ${units[i]}${i?'，应急支出 '+fmt(g.lack*10)+' 金':''}</p>`:'').join('');
}

function spark(i,r){
  const data=[...result.ledger.slice(result.preview?-11:-12),...(result.preview?[r]:[])].map(x=>x.sectors[i].price);
  const base=[10,25,25,50][i], step=106/Math.max(data.length-1,1);
  const pts=data.map((p,j)=>[3+j*step,19-(p/base-1)*75]);
  const [x,y]=pts.at(-1);
  return `<svg class="spark" viewBox="0 0 112 38" aria-label="近十二个月报价 ${data.join('、')}"><path stroke="#d6d2c3" stroke-dasharray="3" d="M0 19h112"/><polyline points="${pts.join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="3" fill="${colors[i]}"/></svg>`;
}
function orderField(type,i,v,ended){
  const labels=type==='trade'?['买入','卖出']:['封存','提取'];
  return `<div class="order"><select aria-label="${names[i]}${labels.join('或')}" ${ended?'disabled':''}><option value="1">${labels[0]}</option><option value="-1" ${v<0?'selected':''}>${labels[1]}</option></select><input aria-label="${names[i]}${type==='trade'?'交易':'调库'}数量" type="number" min="0" max="100000" data-order="${type}" data-i="${i}" value="${Math.abs(v)}" ${ended?'disabled':''}></div>`;
}
function market(r,ended){
  const g=r.account.goods;
  return `<section class="card" id="orders">`+title('scale','虚拟市场与仓储',ended?'':`<button data-action="clear">${icon('back')} 清空订单</button>`)+
    `<p>每月更新报价，浮动不超过基准价的 20%。订单随本月结算一次。储备库里的物资须提取后才能消费。</p>
    <div class="scroll"><table><thead><tr><th>物资</th><th>近 12 月</th><th>市价</th><th>买价 / 卖价</th><th>仓库 / 储备</th><th>市场订单</th><th>收支</th><th>调拨储备</th><th>月末仓库 / 储备</th></tr></thead><tbody>${r.sectors.map((s,i)=>`<tr><td>${art(i)}${names[i]}<small> ${units[i]}</small></td><td>${spark(i,r)}</td><td><b>${s.price}</b></td><td>${s.buy} / ${s.sell}</td><td>${fmt(g[i].start)} / ${fmt(g[i].reserve)}</td><td>${orderField('trade',i,g[i].trade,ended)}</td><td id="paid${i}"></td><td>${orderField('store',i,g[i].store,ended)}</td><td id="out${i}"></td></tr>`).join('')}</tbody></table></div>
    <div class="row tradefoot"><div><p>卖出和封存只能动用本月生产前可用的物资。<br>月末仓库已计入生产、订单和居民消费。</p><button data-page="home">返回城镇总览 ${icon('right')}</button></div><div id="budget"></div></div></section>`;
}
function moneyTable(r){
  const b=r.account.money;
  return `<div class="entries">${['月初镇库','利润税收','产业补贴','公共开支','应急支出','交易净收入','月末镇库'].map((n,i)=>`<div>${n}<b>${fmt([b.start,b.tax,-b.subsidy,-b.upkeep,-b.relief,b.trade,b.end][i])} 金</b></div>`).join('')}</div>`;
}
function book(){
  const rows=result.ledger, index=selected<0?rows.length-1:selected, r=rows[index];
  if(!r)return `<section class="card empty">${icon('book')}<h2>尚未结算第一个月</h2><p>选择政策后，点击「推进一月」写入第一份账本。</p><button data-page="home">返回总览 ${icon('right')}</button></section>`;
  const {changes:c,orders:o,before:p,after:q}=r;
  return `<section class="card">`+title('book','月度账本',`<select id="ledgerDate" aria-label="查看月份">${rows.map(x=>`<option value="${x.month}" ${x.month===index?'selected':''}>${date(x.month)}${x.supplied?'':' · 短缺'}</option>`).reverse().join('')}</select>`)+
    `<p>税率 ${o.policy.tax}%　·　${industries.map((n,i)=>n+'补贴 '+o.policy.subsidy[i]+'%').join('　·　')}</p>
    <div class="scroll"><table><thead><tr><th>物资</th><th>月初</th><th>交易量</th><th>交易收支</th><th>转入储备</th><th>生产</th><th>需求</th><th>实耗</th><th>缺口</th><th>月末</th><th>储备变化</th></tr></thead>
    <tbody>${r.account.goods.map((g,i)=>`<tr><td>${art(i)}${names[i]}</td><td>${fmt(g.start)}</td><td>${sign(g.trade)}</td><td>${delta(-g.paid)}</td><td>${sign(g.store)}</td><td>${fmt(g.made)}</td><td>${fmt(g.need)}</td><td>${fmt(g.used)}</td><td class="${g.lack?'down':''}">${g.lack}</td><td><b>${fmt(g.end)}</b></td><td>${fmt(g.reserve)} → ${fmt(g.stored)}</td></tr>`).join('')}</tbody></table></div>
    <p>月初 ${p.total} 人　·　出生 ${c.born}　·　自然死亡 ${c.natural}　·　饥荒死亡 ${r.hungerDeaths}　·　月末 ${q.total} 人（儿童 ${q.children}，劳动 ${q.working}，老年 ${q.elderly}）</p></section>
    <div class="layout"><section class="card">${title('people','职业与收入')}${careerTable(r)}</section><section class="card">${title('policy','财政收支')}${moneyTable(r)}</section></div>`;
}
function careerTable(r){
  const c=r.changes;
  return `<p>本月成年 ${c.adults} 人，退休 ${c.retired} 人，共 ${c.applicants} 人择业。各行业按人均净利的三次方分配名额。</p>
  <div class="scroll"><table><thead><tr><th>职业</th><th>产值 − 成本</th><th>净利</th><th>选入</th><th>生产人数</th><th>月末</th><th>税收 / 补贴</th></tr></thead><tbody>${r.sectors.map((s,i)=>`<tr><td>${jobs[i]}</td><td>${s.price}×${s.output} − ${s.cost}</td><td>${fmt(s.profit)}</td><td>${c.chosen[i]}</td><td>${s.workers}</td><td>${r.after.jobs[i]}</td><td>${fmt(s.tax)} / ${fmt(s.subsidy)}</td></tr>`).join('')}</tbody></table></div>
  <p>人均净利 =（市价 × 人均产量 − 成本）×（1 − 税率 + 行业补贴率）。居民只看利润，粮仓再空也不会主动保粮。</p>`;
}
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.rate!==undefined){
    const i=Number(t.dataset.rate), value=Number(t.value);
    if(i===4)game.draft.policy.tax=value;else game.draft.policy.subsidy[i]=value;
    t.nextElementSibling.textContent=value+'%';t.style.setProperty('--ratio',value/t.max*100+'%');schedule();
  }
  if(t.closest('.order')){
    const a=t.parentNode.querySelector('input'), dir=t.parentNode.querySelector('select');
    const v=Math.max(0,Math.min(100000,Math.floor(Number(a.value))));
    if(a.value!=='')a.value=v;
    game.draft[a.dataset.order][a.dataset.i]=v*Number(dir.value);
    schedule();
  }
});
document.addEventListener('change',e=>{
  if(e.target.id==='ledgerDate'){selected=Number(e.target.value);render()}
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button'); if(!btn)return;
  const action=btn.dataset.action;
  if(btn.dataset.page){
    page=btn.dataset.page;
    if(busy)update(); else render();
    return;
  }
  const r=result?.preview||result?.ledger.at(-1);
  switch(action){
    case 'advance': advance();break;
    case 'undo':
      if(!busy&&game.history.length){
        selected=-1;update(true,{history:game.history.slice(0,-1),draft:game.history.at(-1)},'已回到上月月初，原订单可重新调整');
      }break;
    case 'close':$('dialog').close();break;
    case 'retry':update();break;
    case 'jobs':modal('职业分配明细',careerTable(r));break;
    case 'finance':modal('本月财政明细',moneyTable(r)+'<p>每人公共开支 2 金，矿石、木材或工具每缺 1 单位需应急支出 10 金。行业税收和补贴分开取整。</p>');break;
    case 'clear':game.draft={...blank(),policy:game.draft.policy};update();break;
    case 'default':game.draft.policy=blank().policy;update();break;
    case 'settings':modal('存档管理',`<p>进度保存在当前浏览器。刷新页面不会推进日期。撤回上月会恢复该月的政策与订单。</p><p>本局已结算 ${game?.history?.length||0} 个月，上限 360 个月。</p><button class="danger" data-action="reset">重新开局</button>`);break;
    case 'reset':modal('确认重新开局？','<p>本浏览器内的本局进度将被替换。此操作无法撤回。</p><button class="danger" data-action="confirm">确认重新开局</button>　<button data-action="close">取消</button>');break;
    case 'confirm':$('dialog').close();page='home';selected=-1;update(true,{history:[],draft:blank()},'已回到第 1 年 1 月');break;
    case 'help':modal('河谷镇 · 玩法指南',`<h3>让居民吃饱，同时守住镇库</h3><p>挑战连续 12 个月让四项物资都没有缺口。先试试把农业补贴调到 40%，观察粮食产需差与财政收支，再决定要不要推进一月。</p>
    <h3>读懂本月预估</h3><p>顶部数字是月初人口、镇库和可用库存，旁边为预计增减。只有「推进一月」才会结算。政策逐月沿用，订单只执行一次，弯箭头可以撤回上月。</p>
    <h3>人口与择业</h3><p>16 岁成年，60 岁退休，120 岁自然死亡。每月出生数为劳动人口的 0.25%，保留小数。新成年人和每隔四个月轮到的在职者按净利润的三次方分配，不受库存影响。补贴与税均以行业成本扣除后的利润为基数。</p>
    <h3>市场与供给</h3><p>市价在基准价上下 20% 内波动。市价用于估算职业收入，只有手动下单才会实际买卖。储备须先提取。本月依次进行人口更替与择业、交易调库、生产、消费和饥荒结算。</p>
    <p>每人每月需粮食 1 千克、矿石 0.2 份、木材 0.25 份、工具 0.1 件，全镇向上取整。每缺 20 千克口粮死亡 1 人，余数累计。其他物资每缺一单位支出 10 金，公共支出每人 2 金。月末镇库不可为负。</p>`);break;
  }
});
update();
