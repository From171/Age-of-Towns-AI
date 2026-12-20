const $=s=>document.querySelector(s);
const names=['粮食','矿石','木材','工具','亚麻','衣物','煤炭','器皿','镇库','人口'];
const units=['千克','份','份','件','束','件','份','件','金','人'];
const jobs=['农民','矿工','伐木工','工具匠','麻农','织工','煤工','铸工'], industries=['农业','采矿','伐木','制具','种麻','制衣','采煤','铸器'];
const colors=['#ce9137','#788ea6','#5c9274','#ad654d','#aca355','#7c739e','#404a54','#bf8056'];
const outlets=['居民口粮','工具与器皿、建设','居民、工具与建设','开工损耗与居民维修','织衣坊原料','居民穿用','取暖、制具与铸器','居民日用'];
function recipeText(i){
  const r=result.recipes[i];
  if(!r)return '直接采集';
  return r.ingredients.map((n,k)=>n?n+units[k]+names[k]:'').filter(Boolean).join(' + ')+' → '+r.batch+units[i]+names[i];
}
const numberFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const fmt=n=>numberFormat.format(n===0?0:n);
const sign=n=>(n>0?'+':'')+fmt(n);
const delta=n=>`<strong class="${n<0?'down':n>0?'up':'flat'}">${sign(n)}</strong>`;
const date=n=>`第 ${Math.floor(n/12)+1} 年 · ${n%12+1} 月`;

// 存档只记录指令。规则变化可能改变同号贸易邀约，重演不兼容时需更换存档版本。
const key=watch=>watch?'town-watch-v6':'town-realm-v6';
const blank=()=>({tax:null,acts:[],deals:[]});
const fresh=(watch=false)=>({watch,seed:crypto.getRandomValues(new Uint32Array(1))[0]>>>1,history:[],draft:blank()});
let game=fresh(), result, page='world', busy=false, selected=-1, toastTime;
let playing=false,speed=1,clockId,pendingTick,progressMotion,previewId=0,category='全部';
function savedGame(watch){
  try{return JSON.parse(localStorage.getItem(key(watch)))}catch{return null}
}
try{game.watch=localStorage.getItem('town-last-mode')==='watch'}catch{}
game=savedGame(game.watch)||game;
const title=(i,t,s='')=>`<div class="title"><h2>${icon(i)}${t}</h2>${s}</div>`;
function save(){
  try{localStorage.setItem(key(game.watch),JSON.stringify(game));localStorage.setItem('town-last-mode',game.watch?'watch':'player'); $('#save').innerHTML=icon('check')+'已自动保存'}
  catch{$('#save').textContent='本局未保存'}
}
function toast(text){
  clearTimeout(toastTime);$('#notice').textContent=text;$('#notice').classList.add('show');
  toastTime=setTimeout(()=>$('#notice').classList.remove('show'),2600);
}
function completionNotice(next){
  const r=next.preview,prev=next.ledger.at(-1);
  if(!prev||!r?.land.finished.length)return '';
  const jobs=row=>row.land.jobs.reduce((n,v)=>n+v,0);
  const done=r.land.finished;
  const name=done.length===1?coord(done[0].plot)+' '+actionName(done[0]):done.length+' 项工程';
  const capacity=r.well.capacity-prev.well.capacity;
  return name+' 完工 · 岗位 '+sign(jobs(r)-jobs(prev))+(capacity?' · 住房 '+sign(capacity):'')+' · 本月预计迁入 '+r.development.arrivals+' 人';
}
let resumeOnClose=false;
$('dialog').addEventListener('close',()=>{
  if($('dialog').open)return;
  if(resumeOnClose&&result?.preview&&!playing){playing=true;clockControls();if(!busy)schedule()}
  resumeOnClose=false;
});
function modal(title,html){
  if(!$('dialog').open)resumeOnClose=playing;
  pause();
  $('#dialog').innerHTML=`<h2>${title}</h2>${html}`;
  if(!$('dialog').open)$('dialog').showModal();
}
// 只有当前草稿或同一局向前一步才能复用客户端账本。撤销、换种子和首次打开取完整结果。
function mergeDistrict(map,update){
  const sites=new Map(update.sites.map(t=>[t.id,t]));
  const plots=map.plots.map(t=>{
    const site=sites.get(t.id),kind=site?.kind??-1,level=site?.level??0;
    return t.kind===kind&&t.level===level?t:{...t,kind,level};
  });
  return {...map,plots,peak:update.peak,office:update.office,resources:update.resources,buildings:update.buildings,projects:update.projects};
}
function mergeMonth(base,change){
  if(change.from!==base.ledger.length)throw Error('账本月份不匹配');
  const years=base.years.slice();
  if(change.year)years[Math.floor(change.year.to/12)]=change.year;
  const maps=[base.map,...base.others].map((m,i)=>mergeDistrict(m,change.maps[i]));
  return {...base,ledger:base.ledger.concat(change.ledger),preview:change.preview,
    years,lifetime:change.lifetime,map:maps[0],others:maps.slice(1)};
}
async function request(candidate,signal){
  const base=result;
  const reuse=base&&game.watch===candidate.watch&&candidate.seed===game.seed&&(
    candidate.history===game.history||
    (candidate.history.length===game.history.length+1&&candidate.history.at(-1)===game.draft&&
      game.history.every((order,i)=>candidate.history[i]===order)));
  const url=reuse?'/simulate?from='+base.ledger.length:'/simulate';
  const response=await fetch(url,{signal,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(candidate)});
  if(!response.ok)throw Error(await response.json().catch(()=>null)||'无法执行指令');
  const next=await response.json(), error=next.preview?.account.errors[0];
  if(error)throw Error(error);
  return reuse?mergeMonth(base,next):next;
}
// 每次只提交一份完整指令。尚未按确认键的表单数据从不写入存档。
async function commit(candidate,message=''){
  if(busy)return;
  stopTimer();busy=true;previewId++;
  clockControls();
  try{
    const next=await request(candidate);
    if(candidate.history.length===game.history.length+1)message=completionNotice(next)||message;
    game=candidate;result=next;
    if(!next.preview)pause();
    busy=false;save();render();
    if(message)toast(message);
    return true;
  }catch(e){
    if(!result)pause();
    busy=false;
    $('#issue').textContent=e.message;
    if(!result){
      $('#drawer').hidden=false;
      $('#heading').textContent='载入失败';
      $('#panels').innerHTML=`<section class="card"><p>本局尚未载入。可重试载入，或重新开局。</p>
        <button class="primary" data-action="retry">重试载入</button>　<button class="danger" data-action="reset">重新开局</button></section>`;
    }
    toast(e.message);console.error(e);
  }finally{busy=false;clockControls();if(playing&&result?.preview)schedule()}
}
function submit(changes,message){
  if(game.watch||busy||!result.preview)return;
  return commit({...game,draft:{...game.draft,...changes}},message);
}
function clockControls(){
  $('#play').disabled=$('#step').disabled=!result?.preview||busy;
  $('#play').textContent=playing?'Ⅱ 暂停':'▶ 播放';
  $('#play').setAttribute('aria-pressed',playing);
  $('#play').title=playing?'暂停时间':'自动播放，每月 '+1/speed+' 秒';
  document.querySelectorAll('[data-speed]').forEach(b=>b.classList.toggle('selected',+b.dataset.speed===speed));
  if(!result){
    $('#date').textContent=busy?'正在载入':'未载入';
    return;
  }
  $('#date').innerHTML=icon('calendar')+(result.preview?date(game.history.length):'本局结束')+'<span class="dot"></span>'+(playing?speed+'× 运行中':'已暂停');
}
function stopTimer(){
  clearTimeout(clockId);
  pendingTick?.abort();
  pendingTick=null;
  progressMotion?.cancel();
}
function pause(){
  playing=false;stopTimer();clockControls();
}
// 提前计算下一月，只在到达播放时刻时提交。按目标时刻排下一帧，渲染耗时不累加到月长。
function schedule(due=performance.now()+1000/speed){
  stopTimer();
  if(!playing)return;
  const ms=1000/speed;
  const candidate={...game,history:[...game.history,game.draft],draft:blank()};
  const controller=pendingTick=new AbortController();
  const delay=Math.max(0,due-performance.now());
  const bar=$('#progress');
  progressMotion=bar.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:delay,fill:'forwards'});
  const elapsed=new Promise(resolve=>{clockId=setTimeout(resolve,delay)});
  Promise.all([request(candidate,controller.signal),elapsed]).then(([next])=>{
    if(controller.signal.aborted)return;
    pendingTick=null;
    game=candidate;result=next;
    if(!next.preview)pause();
    save();render(true);
    const finished=completionNotice(next);
    if(finished)toast(finished);
    else if(next.ledger.length%12===0){
      if(playing){
        const year=next.years.at(-1);
        const towns=next.ledger.at(-1).world.towns;
        const rank=1+towns.filter(t=>t.endPopulation>towns[0].endPopulation).length;
        toast('第 '+next.years.length+' 年 · 河谷镇人口第 '+rank+' / 7 名　财政 '+sign(year.money.end-year.money.start)+' 金');
      }
      else annualLetter(next.years.at(-1));
    }
    if(playing)schedule(Math.max(due+ms,performance.now()+ms/2));
  }).catch(e=>{
    if(controller.signal.aborted)return;
    pause();$('#issue').textContent=e.message;toast(e.message);console.error(e);
  });
}
function togglePlay(){
  if(playing){pause();return}
  if(!result?.preview||busy)return;
  if($('dialog').open)return;
  playing=true;clockControls();schedule();
}
function navigate(to,kind){
  if(kind)reportType=kind;
  if(to==='book'&&page===to){render();$('#scrollPane').scrollTop=0;return}
  if(to==='land'&&cityId<0){openCity(0);return}
  if(to==='home')focusTown=0;
  if(to==='neighbor')cityId=-1;
  page=to;previewId++;render();
  $('#scrollPane').scrollTop=0;

}
function render(tick=false){
  if(!result)return;
  const {ledger,preview:r}=result,current=r||ledger.at(-1),b=current.account.money;
  $('#modeButton').textContent=game.watch?'看海':'经营';
  document.body.classList.toggle('watch',!!game.watch);
  clockControls();
  $('#issue').textContent=!r?`本局结束 · 结算 ${ledger.length} 个月，${ledger.filter(x=>x.supplied).length} 个月物资充足。`:
    b.end<0?'预计欠款 '+fmt(-b.end)+' 金，月息 1%（最高 3,000 金）。可出售物资还款。':'';
  const missed=current.contracts.filter(c=>c.filled!==c.quantity);
  if(r&&missed.length)$('#issue').textContent+=' 合同未足额发运 · '+missed.map(c=>names[c.item]+' 少 '+fmt(Math.abs(c.quantity-c.filled))+' '+units[c.item]).join('、');
  const stocks=$('#stocks'),order=[9,8,0,1,2,3,4,5,6,7];
  if(!stocks.children.length)stocks.innerHTML=order.map(i=>
    `<div class="stock">${art(i)}<div><div class="sub">${names[i]} <small>${units[i]}</small></div><b></b> <strong></strong></div></div>`).join('');
  order.forEach((i,index)=>{
    const f=current.account.goods[i], now=i===9?current.before.total:i===8?current.current.gold:current.current.stock[i];
    const end=i===9?current.after.total:i===8?b.end:f.end;
    const tip=!r?'终局结余':i===8?`当前可用 ${fmt(now)} 金，货款 ${sign(b.trade)} 金，运费 ${b.freight} 金，建设 ${sign(-b.construction)} 金。剩余预计变化 ${sign(end-now)} 金，已扣款不重复计入`:'当前可用 / 预计至月末的变化';
    const row=stocks.children[index],amount=row.querySelector('b'),change=row.querySelector('strong');
    row.title=tip;
    const value=fmt(r?now:end),diff=end-now;
    if(amount.textContent!==value)amount.textContent=value;
    change.textContent=r?sign(diff):'';
    change.className=diff<0?'down':diff>0?'up':'flat';
  });
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  const streak=ledger.length-1-ledger.findLastIndex(x=>!x.supplied);
  $('#foot').textContent=`连续供应充足 ${streak} 个月　·　预计变化从当前可用量算起，交易、调拨及工程款已入账`;
  showWorld(current);
  const panel=$('#panels');
  if(tick&&r&&deferPanel())return;
  const update=html=>refreshPanel(panel,html,tick);
  if(page==='world'){panel.innerHTML='';return}
  if(page==='neighbor'){update(neighbor(current));return}
  if(page==='home'){
    update(`${migrationPanel(current)}<div class="layout"><section class="card" id="jobs">${jobTable(current,!!r)}</section>
      <section class="card" id="policy">${overview(current)}</section></div>
      ${landSummary(current)}${regionalPanel(result.map,0)}
      <section class="card">${supply(current)}</section>
      <section class="card">${details(current,!!r)}</section>`);
  }else if(page==='land')update(landPage(current));
  else if(page==='policy'){update(policies(current));if(draftRate!=null&&r&&!$('#rate').disabled){$('#rate').value=draftRate;trialRate(draftRate)}}
  else if(page==='market'){update(tradePanel(current));syncTradeFilters();if($('.offer'))priceDeal($('.offer'))}
  else if(page==='people')update(populationView());
  else {update(reports());labelCells('#panels')}
}
function overview(r){
  const w=r.well;
  return title('sun','城镇民生',`<button data-page="policy">调整政策 ${icon('right')}</button>`)+
    `<div class="happy"><div>幸福度 <b>${w.happiness}</b> / 100</div><span>工作效率 ${fmt(w.efficiency)}%</span></div>
    <div class="meter"><i style="width:${w.happiness}%"></i></div>
    <div class="entries"><div>承载人口<b>${fmt(r.before.total)} / ${fmt(w.capacity)}</b></div>
    <div>预期出生 · 实际计入<b>${fmt(w.expectedBirths)} · ${r.changes.born} 人</b></div>
    <div>月初失业率 · 幸福度影响<b>${fmt(r.before.unemploymentRate)}% · −${w.jobPenalty} 点</b></div>
    <div>现行利润税率<b>${r.government.tax}%</b></div>
    <div>生效法案 · 供应合同<b>${r.government.laws.length} 项 · ${r.contracts.length} 份</b></div></div>${budget(r)}
    <div class="hint"><button data-page="people">人口详情 ${icon('right')}</button><button data-page="market">市场交易 ${icon('right')}</button></div>`;
}
function supply(r){
  const idle=r.sectors.reduce((a,s)=>a+s.workers-s.onDuty,0);
  return title('chart','生产耗用',`<span>${idle?'未开工 '+idle+' 人':'全部开工'}</span>`)+
   `<div class="material">${r.account.goods.map((g,i)=>`<div>${art(i)}<b>${names[i]}</b><p>${outlets[i]}<br>基础月产 ${result.unitOutput[i]} ${units[i]} / 人 · 基价 ${result.basePrice[i]} 金<br>${recipeText(i)}</p><p>到货 +${g.received}　发运 −${g.sent}　在途 ${g.inTransit}<br>生产 +${fmt(g.made)}（计税 ${fmt(r.sectors[i].realized)}）　生产耗用 −${fmt(g.input)}${g.construction?`　建设 −${fmt(g.construction)}`:''}<br>居民 −${fmt(g.used)}　余 ${fmt(g.end)}</p>${g.lack?`<strong class="down">居民缺 ${g.lack} ${units[i]}</strong>`:''}</div>`).join('')}</div>
   <p>开工时每 ${r.well.toolLife} 名同业劳动者耗用 1 件工具，不足一组向上取整。原料按整批投入，产出的工具下月才能用于开工。库存与本月生产合计达到约 3.5 个月的预计耗用量时停产。高产矿区和林区可备 7 个月，公共仓储另加 2 个月。</p>`;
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
function jobTable(r,live){
  const {changes:c,account:a,before:p}=r, g=a.goods[0];
  let note=`粮食产量可满足本月需求，预计结余 ${fmt(g.end)} 千克。`;
  if(g.made<g.need)note=`本月粮食产量比需求少 ${fmt(g.need-g.made)} 千克。可扩建农场、实施灌溉或购入现货。`;
  if(g.lack)note=`口粮短缺 ${fmt(g.lack)} 千克，预计饿死 ${r.hungerDeaths} 人。请先提取储备，现买的粮食需等到货。`;
  if(!live)note='末月已结算，历史数据见月度账本。';
  const total=r.sectors.reduce((n,s)=>n+s.workers,0);
  return title('people','产业与就业',`<span>${live?'预计':'当月'}就业　<b>${fmt(total)}</b> 人</span>`)+
  `<div class="job-count"><span>岗位 <b>${fmt(r.land.jobs.reduce((a,b)=>a+b,0))}</b></span><span>空缺 <b>${r.land.jobs.reduce((a,b)=>a+b,0)-total}</b></span>
  <span>失业 <b>${c.unemployed} 人</b></span><span>分配后失业率 <b>${fmt(100*c.unemployed/Math.max(1,total+c.unemployed))}%</b></span></div>
  <div class="bar">${r.sectors.map((s,i)=>`<div style="background:${colors[i]};width:${100*s.workers/(total||1)}%" title="${jobs[i]} ${s.workers} 人"></div>`).join('')}</div>
  <div class="scroll"><table class="industry"><thead><tr><th>职业</th><th>就业 / 岗位</th><th>录用 / 招聘前空岗</th><th>择业评分</th><th>月产量</th><th>总需求</th><th>产需差</th></tr></thead>
  <tbody>${r.sectors.map((s,i)=>`<tr><td><span class="swatch" style="background:${colors[i]}"></span>${jobs[i]}</td><td>${s.workers} / ${r.land.jobs[i]}　${delta(s.workers-p.jobs[i])}</td><td>${c.chosen[i]} / ${c.openings[i]}</td><td title="税前人均利润 ${fmt(s.baseProfit)} 金，评分综合税补、库存和需求">${fmt(s.profit)}</td><td>${fmt(s.production)}</td><td>${fmt(a.goods[i].need+a.goods[i].input)}</td><td>${delta(s.production-a.goods[i].need-a.goods[i].input)}</td></tr>`).join('')}</tbody></table></div>
  <div class="note ${g.made>=g.need?'good':''}">${art(0)}<span>${note}</span><button data-page="market">去市场 ${icon('right')}</button></div>
  <div class="hint">新成年录用 ${c.youngHires.reduce((a,b)=>a+b,0)} / ${c.adults} 人　·　再就业 ${c.rehired.reduce((a,b)=>a+b,0)} 人<button data-action="jobs">分配明细 ${icon('right')}</button></div>`;
}
const monthlyBalance=b=>b.end-b.start;
function budget(r){
  const b=r.account.money;
  return `<div class="balance"><span>${result.preview?'本月':'末月'}收支（含交易）</span><b>${delta(monthlyBalance(b))} 金</b></div>${result.preview?`<div class="hint">货款 ${sign(b.trade)} 金 · 运费 −${b.freight} 金${b.construction?`　建设 −${fmt(b.construction)}`:''}　预计月末镇库 ${fmt(b.end)} 金</div>`:''}<div class="hint">税收 ${fmt(b.tax)}　补贴 ${fmt(b.subsidy)}　<button data-action="finance">财政明细 ${icon('right')}</button></div>`;
}
function details(r,live){
  const {before:p,changes:c}=r;
  return title('book',live?'本月推演':'末月概况',`<button data-page="book">查阅账本 ${icon('right')}</button>`)+
    `<div class="lines"><p>月初人口　儿童 ${p.children} · 劳动 ${p.working} · 老年 ${p.elderly}</p><p>迁入 ${r.development.arrivals} · 出生 ${c.born} · 成年 ${c.adults} · 退休 ${c.retired} · 自然死亡 ${c.natural} · 饥荒死亡 ${r.hungerDeaths}</p><p>月末人口　<b>${fmt(r.after.total)}</b> 人</p></div>`+
    r.account.goods.map((g,i)=>g.lack?`<p class="down">${names[i]}短缺 ${fmt(g.lack)} ${units[i]}${i?'，应急支出 '+fmt(g.lack*10)+' 金':''}</p>`:'').join('');
}

function lawLog(r){
  return `<p>有效法案　${r.government.laws.map(l=>result.rules[l.id].name).join(' · ')||'无'}　　幸福度 ${r.well.happiness}　工作效率 ${fmt(r.well.efficiency)}%</p>`;
}
function taxFacts(r,base=r){
  const w=r.well,g=r.government;
  return stats([['本月利润税',fmt(r.account.money.tax)+' 金','变化 '+sign(r.account.money.tax-base.account.money.tax)+' 金'],
    ['幸福度',w.happiness+' / 100','变化 '+sign(w.happiness-base.well.happiness)],['迁入',r.development.arrivals+' 人','变化 '+sign(r.development.arrivals-base.development.arrivals)],['吸引力',r.development.appeal+' / 100','变化 '+sign(r.development.appeal-base.development.appeal)],['工作效率',fmt(w.efficiency)+'%','预计产粮 '+fmt(r.sectors[0].production)+' 千克'],
    ['预期出生',fmt(w.expectedBirths)+' 人','承载力 '+fmt(w.capacity)+' 人']])+
    `<p>幸福度 = 基础 70 ＋ 税收影响（${sign(w.taxMood)}）＋ 法案（${sign(g.mood)}）− 上月短缺 ${w.supplyPenalty} − 拥挤 ${w.crowdPenalty} − 债务 ${w.debtPenalty} − 失业 ${w.jobPenalty}。数值限制在 0 到 100。</p>`;
}
function policies(r){
  const g=r.government,locked=g.taxUnlock>r.month||!result.preview||game.watch;
  return `<section class="card">${title('policy','利润税',`<span>现行税率 <b>${g.tax}%</b></span>`)}
   <div class="ratebar"><label for="rate">拟定税率</label><input id="rate" type="range" min="0" max="30" step="1" value="${g.tax}" style="--ratio:${g.tax/30*100}%" ${locked?'disabled':''}><output id="percent">${g.tax}%</output>
   <button class="primary" data-action="tax" id="applyTax" disabled>${locked?'调整锁定':'施行税率'}</button></div>
   <p>${game.watch?'看海模式由 AI 决定税率。':locked?'下次调整时间为 '+date(g.taxUnlock):'滑动试算，点击施行后当月生效，3 个月后可调整。'} 以 15% 为基准，每多征 1 个百分点，幸福度降低 2 点。</p>
   <div id="trial">${taxFacts(r)}</div></section>
   <section class="card">${title('quill','城镇法案',`<span>每月固定支出 ${fmt(g.cost)} 金 · 产业补贴 ${fmt(r.account.money.subsidy)} 金</span>`)}
   <p>点击「试算」可对照施行前后的经营变化。法案颁布后当月生效。锁定期结束后仍会持续执行，直到手动废止。产业扶持按实际利润支付。</p>
   ${tabs('category',['全部','产业','生产','民生','建设','执行中'].map(t=>[t,t]),category)}
   <div class="edicts">${result.rules.map((rule,id)=>{
      const law=g.laws.find(l=>l.id===id),changed=r.orders.acts.includes(id);
      if(category!=='全部'&&category!==rule.category&&!(category==='执行中'&&law))return '';
      const lock=law&&law.unlock>r.month;
      return `<div class="${law?'activeLaw':''}"><h3>${rule.name}<small>${law?'执行中':rule.category}</small></h3><p>${rule.effect}。</p>
        <b>${id<4?'预计 '+fmt(Math.floor(r.sectors[id].taxable*rule.subsidy/100)):fmt(rule.cost)} 金 / 月</b>
        <small>幸福度 ${sign(rule.mood)}　锁定 ${rule.lock} 个月</small>
        <button data-assess="${id}" aria-label="试算${rule.name}" ${game.watch||!result.preview||lock||changed?'disabled':''}>试算</button><button data-law="${id}" aria-label="${law?'废止':'颁布'}${rule.name}" ${game.watch||!result.preview||lock||changed?'disabled':''}>${lock?date(law.unlock)+' 可废止':law?'废止法案':changed?'下月可重启':'颁布法案'}</button></div>`;
   }).join('')||'<p>暂无执行中的法案。</p>'}</div></section>`;
}
async function trialRate(value){
  const id=++previewId;
  draftRate=value;
  $('#percent').textContent=value+'%';
  $('#rate').style.setProperty('--ratio',value/30*100+'%');
  $('#applyTax').disabled=true;
  const r=result.preview;
  try{
    const temp=value===r.government.tax?r:(await request({...game,draft:{...game.draft,tax:value}})).preview;
    if(id!==previewId||page!=='policy')return;
    $('#trial').innerHTML=taxFacts(temp,r);
    $('#applyTax').disabled=value===r.government.tax;
  }catch(e){if(id===previewId)toast(e.message)}
}
function moneyTable(r){
  const b=r.account.money;
  return `<div class="entries">${['月初镇库','利润税收','产业补贴','公共开支','建筑维护','应急支出','政令开支','债务利息','交易货款','运输支出','建设支出','月末镇库'].map((n,i)=>`<div>${n}<b>${fmt([b.start,b.tax,-b.subsidy,-b.upkeep,-b.maintenance,-b.relief,-b.programs,-b.interest,b.trade,-b.freight,-b.construction,b.end][i])} 金</b></div>`).join('')}</div>`;
}
function mortalityLine(r){
  const deaths=r.changes.natural+r.hungerDeaths;
  const rate=r.before.total?fmt(100*deaths/r.before.total)+'%':'—';
  // 仅还原账本中的缺口余数，死亡人数取当月内核实绩或预演值。
  const kg=result.kgPerHungerDeath;
  const lack=r.account.goods[0].lack;
  const carried=result.ledger.slice(0,r.month).reduce((kg,row)=>kg+row.account.goods[0].lack,0)%kg;
  const note=lack||carried?`<p>饥荒结算　上月余数 ${carried} ＋ 本月缺粮 ${fmt(lack)} ＝ ${fmt(carried+lack)} 千克。每满 ${kg} 千克计 1 人，余 ${(carried+lack)%kg} 千克转入下月。</p>`:'';
  return `<p>${r===result.preview?'本月预计':'当月实绩'}　自然死亡 ${r.changes.natural} 人　·　饥荒死亡 ${r.hungerDeaths} 人　·　合计死亡 ${deaths} 人（占月初人口 ${rate}）</p>${note}`;
}
function book(){
  const rows=result.ledger, index=selected<0?rows.length-1:selected, r=rows[index];
  if(!r)return `<section class="card empty">${icon('book')}<h2>尚未结算第一个月</h2><p>点击播放，首月结束后即可查看账本。</p><button data-page="home">返回总览 ${icon('right')}</button></section>`;
  const {changes:c,orders:o,before:p,after:q}=r;
  return `<section class="card">`+title('book','月度账本',`<span>${date(index)}</span>`)+periodPicker(index,true)+'</section>'+trend(rows.slice(Math.max(0,index-11),index+1))+'<section class="card">'+
    `<p>税率 ${r.government.tax}%　·　${industries.map((n,i)=>n+'补贴 '+r.government.subsidies[i]+'%').join('　·　')}</p>
    <div class="scroll"><table><thead><tr><th>物资</th><th>月初</th><th>到货</th><th>发运</th><th>在途</th><th>运费</th><th>货款</th><th>转入储备</th><th>生产</th><th>生产耗用</th><th>建设耗用</th><th>民需</th><th>实耗</th><th>缺口</th><th>月末</th><th>储备变化</th></tr></thead>
    <tbody>${r.account.goods.map((g,i)=>`<tr><td>${art(i)}${names[i]}</td><td>${fmt(g.start)}</td><td>${g.received}</td><td>${g.sent}</td><td>${g.inTransit}</td><td>${g.freight}</td><td>${delta(-g.paid)}</td><td>${sign(g.store)}</td><td>${fmt(g.made)}</td><td>${fmt(g.input)}</td><td>${fmt(g.construction)}</td><td>${fmt(g.need)}</td><td>${fmt(g.used)}</td><td class="${g.lack?'down':''}">${g.lack}</td><td><b>${fmt(g.end)}</b></td><td>${fmt(g.reserve)} → ${fmt(g.stored)}</td></tr>`).join('')}</tbody></table></div>
    <p><button data-trades="all" data-index="${r.month}">在贸易中查看当月成交 · ${r.world.trades.length} 笔 ${icon('right')}</button></p>${lawLog(r)}${landLog(r)}
    <p>月初 ${p.total} 人　·　出生 ${c.born}　·　迁入 ${r.development.arrivals}　·　月末 ${q.total} 人（儿童 ${q.children}，劳动 ${q.working}，老年 ${q.elderly}）　·　失业 ${q.unemployed} 人（${fmt(q.unemploymentRate)}%）</p>${mortalityLine(r)}</section>
    <div class="layout"><section class="card">${title('people','职业与收入')}${careerTable(r)}</section><section class="card">${title('policy','财政收支')}${moneyTable(r)}</section></div>`;
}
function careerTable(r){
  const c=r.changes;
  return `<p>本月成年 ${c.adults} 人，退休 ${c.retired} 人，因岗位缩减失业 ${c.displaced} 人。新成年人优先，再由待业者补位。在职者不转行，因裁撤岗位而失业的人从下月起求职。分配后仍有 ${c.unemployed} 人待业。</p>
  <div class="scroll"><table><thead><tr><th>职业</th><th>产值 − 成本</th><th>择业评分</th><th>招聘前空岗</th><th>新成年 / 补位</th><th>开工 / 就业 / 岗位</th><th>月末</th><th>实现利润</th><th>税收 / 补贴</th></tr></thead><tbody>${r.sectors.map((s,i)=>`<tr><td>${jobs[i]}</td><td>${s.price}×${fmt(s.output)} − ${fmt(s.cost)}</td><td>${fmt(s.profit)}</td><td>${c.openings[i]}</td><td>${c.youngHires[i]} / ${c.rehired[i]}</td><td>${s.onDuty} / ${s.workers} / ${r.land.jobs[i]}</td><td>${r.after.jobs[i]}</td><td>${fmt(s.taxable)}</td><td>${fmt(s.tax)} / ${fmt(s.subsidy)}</td></tr>`).join('')}</tbody></table></div>
  <p>择业评分根据人均利润、税补和库存计算。可用库存达到约 2.5 个月需求后，吸引力降为零。所有空岗当月都可招聘。评分影响择业顺序，剩余空岗的评分都为零时，求职者在这些行业间均分，直到岗位或求职者用尽。</p>`;
}

document.addEventListener('input',e=>{
  if(e.target.id==='rate')trialRate(+e.target.value);
  const card=e.target.closest('.offer');
  if(card)priceDeal(card);
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const d=btn.dataset,r=result?.preview||result?.ledger.at(-1);
  if(!result&&!['retry','reset','confirm','close','settings'].includes(d.action))return;
  if(d.action==='settings'&&!result){modal('存档管理','<p>本局尚未载入。</p><button class="danger" data-action="reset">重新开局</button>');return}
  if(d.action==='play'){togglePlay();return}
  if(d.speed){
    speed=+d.speed;
    clockControls();if(playing&&!busy)schedule();return;
  }
  if(busy)return;
  if(d.page==='land'){openCity(0);return}
  if(d.page==='market'){openTrade('orders');return}
  if(d.page){navigate(d.page,d.page==='book'?'month':undefined);return}
  if(d.category){previewId++;category=d.category;render();return}
  if(d.law!==undefined){
    const id=+d.law, active=r.government.laws.some(l=>l.id===id);
    submit({acts:[...game.draft.acts,id]},result.rules[id].name+(active?'已废止':'已生效'));return;
  }
  switch(d.action){
    case 'step':
      if(!result.preview)break;
      pause();selected=reportYear=populationMonth=-1;
      commit({...game,history:[...game.history,game.draft],draft:blank()},date(r.month)+' 已结算');
      break;
    case 'tax':draftRate=null;submit({tax:+$('#rate').value},'新税率本月生效');break;
    case 'deal':{
      const card=btn.closest('.offer'),shown=card.querySelector('.price').textContent;
      const deal=priceDeal(card);if(!deal)return;
      if(card.querySelector('.price').textContent!==shown){
        toast('报价已更新，请核对后重新确认');return;
      }
      if(deal)submit({deals:[...game.draft.deals,deal]},deal.months===0?'调拨完成':deal.months===1?'货物已发出':'合同已签订，首期已发出');break;
    }
    case 'close':$('dialog').close();break;
    case 'retry':commit(game).then(ok=>{if(ok)modeMenu()});break;
    case 'jobs':modal('职业分配明细',careerTable(r));break;
    case 'finance':modal('本月财政明细',moneyTable(r)+'<p>每行业税额等于实现利润乘现行税率，向下取整。内销按基价与口粮满足率计价，出口按实收货款，扣除开工、工具和原料成本。已成交的款项计入月初至月末的总收支。</p>'+careerTable(r));break;
    case 'undo':modal('回到上一月？','<p>这会撤销本月的全部新交易和政策决定，返回上月结算前。上月已签的合同与法案仍保留。</p><button class="danger" data-action="rollback">确认撤回</button>　<button data-action="close">取消</button>');break;
    case 'rollback':
      if(game.history.length){
        resumeOnClose=false;resetSelection();draftRate=null;
        $('dialog').close();page='world';cityId=-1;focusTown=0;routesOn=false;resetMap();selected=-1;reportYear=-1;populationMonth=-1;
        commit({...game,history:game.history.slice(0,-1),draft:game.history.at(-1)},'已回到上月结算前');
      }
      break;
    case 'modes':modeMenu();break;
    case 'settings':modal('存档管理',`<p>自动保存在当前浏览器，旧版存档单独保留。刷新会暂停时间。</p><p>本局种子 ${game.seed}，已结算 ${game.history.length} 个月，上限 ${result.limit} 个月。</p><button data-action="undo" ${game.history.length?'':'disabled'}>撤回上月</button>　　 <button class="danger" data-action="reset">重新开局</button>`);break;
    case 'reset':modal('确认重新开局？','<p>本浏览器内的本局进度将被替换。此操作无法撤回。</p><button class="danger" data-action="confirm">确认重新开局</button>　<button data-action="close">取消</button>');break;
    case 'confirm':$('dialog').close();resumeOnClose=false;clearViews();commit(fresh(game.watch),'已重新开局');break;
    case 'help':modal('七镇河谷 · 玩法指南',`<h3>世界地图</h3><p>拖动地图平移，滚轮或右下角加减号缩放。点击城镇可查看当地生产与交易，点世界地图返回全图。世界格边长 24 公里，放大到城镇时每格细分为 5 × 5 个地块。虚线是最大边界，实线是当前城墙，随人口峰值向外扩展。滚轮缩小即可看回世界地图。建设图可换镇、拖动和点选地块。只有河谷镇可以施工。商路沿道路和河道显示本月发运，同一路段可承载多条线路。点商路可在贸易下筛选成交明细。贸易请求可接受或拒绝，当月不答复自动失效。</p>
    <h3>城际贸易</h3><p>自治镇会建设、升级、调整税率与法案、管理储备和签订合同。按供需与运输距离撮合，优先选择含运费与时间成本仍合算的货源。发运时卖方收货款，买方另付运费。公路每天 15 公里，顺流 30 公里，逆流 20 公里，装卸 2 天，每次水陆换装多 2 天，每 30 天向上取整为一个月。到货月初入库，终局在途保留。手动买入时 AI 至少保留目标仓位的 75%。AI 自动撮合时将货值每月 1% 计为等待成本，比较报价时使用，不另扣款。合同缺货或缺钱时按实际交付结算，当期未交量作废。</p>
    <h3>管理时间</h3><p>双箭头结算一个月。点击播放，1× 每秒最多一个月，8× 每秒最多 8 个月。侧栏和下单不会暂停。打开对话框暂停，关闭后恢复原状态。空格播放或暂停，1–4 切换速度，句号单步，F 聚焦，B 建设，T 贸易，R 账本，M 世界地图，Esc 关闭。年末报告保存在报告页。每局最多 100 年。</p>
    <h3>土地与建筑</h3><p>从土地规划选择已开放的方格。点击试算可比较建造与维持现状的差异。贸易中的资源页列出各镇剩余矿藏、林木与可售库存。人口按月初历史峰值解锁外围土地。下单时立即扣镇库、木材和矿石，完工月起生效。施工期间旧设施照常运作。每个行业至少需要一座对应建筑，基础生产率为 60%，前四级累加地块贡献，此后按四倍平均地块质量加每级 5 点规模奖励（奖励最多 38 点）计算。每级每月维护费为基础造价除以 120 向下取整。铁矿、煤层按实际开采扣除，森林逐月恢复。住宅增加住房容量。月末有余房和净空岗、至少一月粮食、无民生短缺和负债时，吸引外地家庭迁入。</p>
    <h3>征税和幸福度</h3><p>政策页可以试算税率。施行后本月生效，3 个月后可再调。法案过了锁定期仍生效，直到废止。高税、短缺、欠债和住房压力降低幸福度。幸福度每增加 2 点，工作效率增加 1 个百分点。</p>
    <h3>人口和出生</h3><p>16 岁成年，60 岁退休，每月按月初年龄和对应的月死亡概率抽取自然死亡，120 岁必死。预期出生数 = 0.0046 × 人口 ×（1 − 人口 / 承载力）× 适龄人口比例修正 × 幸福度 / 70 × 法案修正。18–44 岁人口占比以 40.5% 为基准，修正上限 1.25。人口达到上限时停止出生，小数累计。</p>
    <h3>交易与生产</h3><p>交易需点击确认，合同签约月算第一期，价格锁定。先分配工具、采集原料，再制具、织衣、铸器。每 40 人每月需粮 40 千克、木材 5 份、工具 1 件、衣物至少 4 件、煤炭 6 份、器皿至少 3 件，按物资向上取整。矿石和亚麻只投入加工或建设。每累计短缺 ${result.kgPerHungerDeath} 千克粮食额外死亡 1 人。这是游戏平衡参数，默认每人每月需粮 1 千克，全镇断粮一月约额外死亡 5%。工具耗尽可从市场补货。</p>
    <p>全部空岗优先录用新成年人，再由失业者补位。择业权重为评分的平方。在职者不允许转职，缺料停工仍保留职业。岗位被撤销后，从下月开始以失业者身份重新求职。月初失业率每 1 个百分点扣 1 点幸福度，四舍五入。购买力提高后，衣物和器皿需求可额外增加 30%。每人公共开支 2 金，月初镇库超过 60,000 金的部分另收 1% 管理费，每缺 1 单位非粮消费品应急支出 10 金，欠款月息 1%（最高 3,000 金）。</p>`);break;
  }
});
commit(game).then(ok=>{if(ok)modeMenu()});
