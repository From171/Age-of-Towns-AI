// 被劫量和到货日以发运时的结算为准，后续攻寨不追回已失货物。
function unsafeLeg(route,r){
  return route.legs.map(k=>Math.abs(k)-1).find(j=>r.world.defense.dangers[j].raid);
}
function travelMonths(route,r){return route.months+Number(unsafeLeg(route,r)!==undefined)}
function incident(ship){
  if(ship.ambush<0)return '';
  const e=result.network.links[ship.ambush];
  return `<strong class="down">${e.water?'海盗':'劫匪'} · ${legName(ship.ambush)} · 被劫 ${ship.lost} ${units[ship.item]}，${ship.delivered?'余 '+ship.delivered+'，延误 1 个月':'全损'}</strong>`;
}
function legName(j){
  const e=result.network.links[j];
  return mapData.towns[e.a].name+' — '+mapData.towns[e.b].name;
}
let selectedCamp=0,armyView='forces',guardFrom=1,guardTo=0,guardVia=0,attackTeams=2;
function campArt(c){
  const fort='<path fill="#dfae65" d="M4 38V22l6-7 6 7v3h15v-3l6-7 6 7v16z"/><path fill="#95432b" d="m1 22 9-12 9 12zm27 0 9-12 9 12z"/><path d="M21 38v-8h6v8M9 26v6m28-6v6"/>';
  const ship='<path fill="#70422a" d="m3 27 39-2-8 12H11z"/><path fill="#fae7bc" d="M22 7 6 24h16zm5 6v10h13z"/><path d="M3 39q6 4 11 0t11 0t11 0t10 0" stroke="#8cd9df"/>';
  return `<svg viewBox="0 0 48 44" stroke="#412b1a" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M23 28V3l16 3-16 6" fill="#da3823"/>${c.water?ship:fort}</svg>`;
}
function drawCamps(){
  const box=$('#camps');
  box.hidden=cityId>=0;
  if(box.hidden)return;
  const d=mapData.defense;
  if(!box.children.length)box.innerHTML=d.camps.map(c=>`<button data-camp="${c.id}" class="outpost ${c.water?'pirate':''}">${campArt(c)}<span></span></button>`).join('');
  for(const c of d.camps){
    const el=box.children[c.id],[x,y]=project(c);
    el.style.left=x+'px';el.style.top=y+'px';
    const label=c.strength?c.name+' '+c.strength+'人':c.name+' · 废墟';
    if(el.lastChild.textContent!==label)el.lastChild.textContent=label;
    el.classList.toggle('ruin',!c.strength);
    el.classList.toggle('target',page==='military'&&armyView==='camp'&&c.id===selectedCamp);
    el.title=(c.water?'海盗':'劫匪')+' · '+label+' · 查看营寨';
  }
}
function battleText(r,b){
  const c=r.world.defense.camps[b.camp];
  return `<article class="combat"><strong class="${b.won?'up':'down'}">${c.name} · ${b.won?'攻克':'败退'}</strong>　${date(r.month)}${r===result.preview?' 预演':''}
    <p>我方 ${b.troops} 人，伤亡 ${b.casualties} 人　·　守军 ${b.enemy} 人，损失 ${b.enemyLoss} 人</p>
    ${b.won?'营寨被摧毁，辖区安全 12 个月。':'剩余守军 '+c.strength+' 人，仍可劫掠。'}幸存部队两个月后归队。</article>`;
}
const armyButton=(action,id,label,disabled)=>game.watch||!result.preview?'':`<button data-command="${action}" data-target="${id}" ${disabled?'disabled':''}>${label}</button>`;
function armyPanel(r){
  const d=r.world.defense;
  return `<div class="layout">${['陆军','水军'].map((name,i)=>{
    const n=d.soldiers[i],free=n-d.missions.filter(m=>Number(result.network.links[m.leg].water)===i).reduce((a,m)=>a+m.soldiers,0);
    const hire=Math.min(20,d.capacity[i]*20-n);
    return `<section class="card">${title('shield',name+' · '+(i?'船坞':'兵营'),`<span>${n} / ${d.capacity[i]*20} 人</span>`)}
    <div class="strength"><b>${d.idle[i]} 队可派</b>　待命 ${free} 人　·　出征 ${n-free} 人</div>
    <div class="chips">${armyButton('hire',i,hire?'招募 '+hire+' 人 · '+hire*(i?30:20)+' 金':'驻地已满',!hire)}
      ${armyButton('dismiss',i,'遣散'+(free?' '+Math.min(20,free)+' 人':''),!free)}
      ${game.watch?'':`<button data-page="land">${i?'临水建船坞':'建造兵营'} ›</button>`}</div>
    ${d.missions.filter(m=>Number(result.network.links[m.leg].water)===i).map(m=>`<p>${m.assault?'攻寨 · '+d.camps[d.dangers[m.leg].camp].name:'护送 · '+legName(m.leg)}　${m.soldiers} 人　${date(m.return)} 归队</p>`).join('')}
    </section>`;
  }).join('')}</div><section class="card">${title('book','军费与战备')}
    <p>每级驻地容纳 40 人。每 20 人一队，只有满编队可出征。陆军每队月饷 30 金，水军 45 金，余员按一队计。招募可补充伤亡。</p>
    ${stats([['军饷',d.pay+' 金'],['招募',d.hiring+' 金'],['出征',d.campaign+' 金']])}</section>`;
}
function campPanel(r){
  const d=r.world.defense,c=d.camps[selectedCamp],legs=d.dangers.filter(v=>v.camp===c.id);
  const idle=d.idle[Number(c.water)];
  return `<section class="card">
    <div class="chips">${d.camps.map(t=>`<button data-camp="${t.id}" aria-pressed="${c===t}">${t.name} ${t.strength}</button>`).join('')}</div>
    ${title('shield',c.name+' · '+(c.water?'海盗':'劫匪'),'<span>守军 '+c.strength+' / '+c.maximum+' 人</span>')}
    <div class="meter"><i style="width:${100*c.strength/c.maximum}%"></i></div>
    ${d.battles.filter(b=>b.camp===c.id).map(b=>battleText(r,b)).join('')}
    ${c.strength?`<p>守方据险，抵抗力 ${c.strength+4}–${c.strength+12}。进攻兵力达到实际抵抗力即胜。败退后敌军每月恢复 2 人。胜利后辖区平安 12 个月。</p>
    ${game.watch||!result.preview?'':`<div class="chips">${[2,3,4].map(n=>`<button data-teams="${n}" aria-pressed="${attackTeams===n}">${n} 队 · ${20*n} 人</button>`).join('')}
    ${armyButton('assault',legs[0].leg,'攻寨 · '+120*attackTeams+' 金',idle<attackTeams||d.battles.some(b=>b.camp===c.id))}</div>
    <p>${c.water?'水军':'陆军'}可派 ${idle} 队　·　${idle<attackTeams?'兵力不足，请先招募':attackTeams*20<c.strength+4?'正面进攻将失利，可消耗敌军。':'出征 2 个月，双方可能伤亡。'}</p>`}`:`<p>营寨已毁，预计 ${date(c.safeUntil)} 重建。</p>`}
    <h3>辖区商路</h3>${legs.map(v=>roadCard(r,v)).join('')}</section>`;
}
function roadCard(r,v){
  const j=v.leg,e=result.network.links[j];
  const traffic=r.world.trades.filter(t=>routeBetween(t.seller,t.buyer,t.strategy).legs.some(k=>Math.abs(k)===j+1));
  const state=v.safeUntil>r.month?'平安 '+(v.safeUntil-r.month)+' 个月':v.guardUntil>r.month?'护送余 '+(v.guardUntil-r.month)+' 月':v.raid?'来袭 · 损失 '+v.lossPercent+'%':date(v.nextRaid)+' 来袭';
  return `<article class="pass ${v.raid?'risk':''}"><div><b>${legName(j)}</b><small>${e.water?'水路':'陆路'} · ${traffic.length} 笔发运 · ${traffic.filter(t=>t.ambush===j).length} 笔被劫</small></div>
    <strong class="${v.raid?'down':'up'}">${state}</strong><div class="chips">${armyButton('escort',j,'单段护送',v.guardUntil>r.month||v.safeUntil>=r.month+3||!r.world.defense.idle[Number(e.water)])}
    <button data-trades="leg${j}">货单 ›</button></div></article>`;
}
function convoyPanel(r){
  const route=routeBetween(guardFrom,guardTo,guardVia),d=r.world.defense;
  const legs=route.legs.map(k=>d.dangers[Math.abs(k)-1]);
  const need=[0,0],renew=legs.filter(v=>v.guardUntil>0&&v.guardUntil<r.month+3&&v.safeUntil<r.month+3).length;
  for(const v of legs)if(!v.guardUntil&&v.safeUntil<r.month+3)need[Number(result.network.links[v.leg].water)]++;
  const field=(key,list,value)=>`<select data-guard="${key}">${list.map((s,i)=>`<option value="${i}" ${i===value?'selected':''}>${s}</option>`).join('')}</select>`;
  const towns=mapData.towns.map(t=>t.name);
  return `<section class="card">${title('route','商路护送')}
    <div class="filters">${field('from',towns,guardFrom)} → ${field('to',towns,guardTo)} ${field('via',strategyNames,guardVia)}</div>
    <p>按选定路径逐段派驻，保护所有城镇在该段双向发出的新货物，持续 3 个月。每段 1 队，沿用已有守军并续防至本次任务结束。已被劫货物无法追回。</p>
    ${renew?'续防 '+renew+' 段　':''}<b>需要陆军 ${need[0]} 队、水军 ${need[1]} 队</b>　可派 ${d.idle.join(' / ')} 队
    <div class="chips">${armyButton('convoy',guardFrom,'护送整条商路',(!renew&&!need.some(Boolean))||need.some((n,i)=>n>d.idle[i]))}</div>
    ${legs.map(v=>roadCard(r,v)).join('')}</section>`;
}
function defensePage(r){
  const raids=r.world.trades.filter(t=>t.lost);
  const menu=tabs('army',[['forces','军队'],['camp','营寨'],['route','护送'],['log','战报']],armyView);
  const recent=[...result.ledger,...(result.preview?[r]:[])].reverse().filter(x=>x.world.defense.battles.length);
  return menu+`<section class="card">${title('route','河谷镇防务','<span>'+date(r.month)+' · 军费 '+fmt(r.account.money.military)+' 金</span>')}
    <div class="hint">七镇被劫 ${raids.length} 笔　货损 ${fmt(raids.reduce((n,t)=>n+t.lost*t.price,0))} 金　<button data-army="route">调派护送 ›</button></div></section>`+
    (armyView==='forces'?armyPanel(r):armyView==='camp'?campPanel(r):armyView==='route'?convoyPanel(r):
    `<section class="card">${title('book','攻寨战报')}${recent.map(x=>x.world.defense.battles.map(b=>battleText(x,b)).join('')).join('')||'<p>尚未攻寨。</p>'}
    <h3>本月劫掠</h3>${raids.map(t=>`<p>${names[t.item]} ${t.quantity} ${units[t.item]}　${incident(t)}</p>`).join('')||'<p>暂无损失。</p>'}</section>`);
}
document.addEventListener('change',e=>{
  const key=e.target.dataset.guard;if(!key)return;
  const v=+e.target.value;
  if(key==='via')guardVia=v;
  if(key==='from'){if(v===guardTo)guardTo=guardFrom;guardFrom=v}
  if(key==='to'){if(v===guardFrom)guardFrom=guardTo;guardTo=v}
  render();
});
document.addEventListener('click',async e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy||!result)return;
  if(d.patrolPath){
    [guardFrom,guardTo,guardVia]=d.patrolPath.split(',').map(Number);
    armyView='route';navigate('military');return;
  }
  if(d.camp!==undefined){
    if(e.target.closest('#map')&&moved&&e.detail)return;
    selectedCamp=+d.camp;armyView='camp';navigate('military');return;
  }
  if(d.army){armyView=d.army;navigate('military');return}
  if(d.teams){attackTeams=+d.teams;render();return}
  if(!d.command||game.watch||!result.preview)return;
  const cmd={action:d.command,target:+d.target,teams:attackTeams};
  if(d.command==='convoy')Object.assign(cmd,{to:guardTo,strategy:guardVia});
  if(d.command==='assault')pause();
  const ok=await submit({commands:[...(game.draft.commands||[]),cmd]},'军令已执行');
  if(ok&&cmd.action==='assault'){
    const b=result.preview.world.defense.battles.at(-1);
    toast((b.won?'攻寨胜利':'攻寨失利')+' · 我方伤亡 '+b.casualties+' 人 · 敌方损失 '+b.enemyLoss+' 人');
  }
});
