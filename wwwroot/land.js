// 土地规划。所有数值来自当前推演，界面只保存选中的格子和显示图层。
let chosenPlot=-1,landLayer='town',cityId=-1;
const cityMap=()=>cityId>0?result.others[cityId-1]:result.map;
const coord=(id,m=result.map)=>String.fromCharCode(65+id%m.side)+(1+Math.floor(id/m.side));
const structure=k=>k===9?'镇公所':k===-1?'空地':result.map.plans[k].name;
const actionName=p=>p.kind<0?'拆除':(p.level>1?'升级':'建造')+structure(p.kind)+' '+p.level+' 级';
function landSummary(r){
  const {map}=result,l=r.land;
  const last=l.finished.map(p=>coord(p.plot)+' '+actionName(p)).join('、');
  return `<section class="card land-summary"><b>${icon('map')} 土地 ${l.size} / ${map.plots.length} 格</b>
    <span>施工 ${map.projects.length} 项</span>
    ${industries.map((n,i)=>`<span>${n} ${l.productivity[i]}%</span>`).join('')}
    <button data-page="land">土地规划 ${icon('right')}</button>
    ${last?`<small>本月完工　${last}</small>`:''}</section>`;
}

// 小幅地块插图，使用相同的透视、屋顶配色与投影。
function tileArt(t,project){
  const pine=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path stroke="#785537" stroke-width="4" d="M0 2V-12"/><path fill="#32664c" d="M0-41l-11 21h4l-8 14h30L7-20h4z"/><path fill="#629357" d="M0-41l-11 21h4l-8 14H0z"/></g>`;
  const roof=(x,y,s,c)=>`<g transform="translate(${x} ${y}) scale(${s})" stroke="#705033" stroke-width="1.7" stroke-linejoin="round">
    <path fill="#eac68c" d="M0 0v-21l14-14 15 14V0z"/><path fill="#b58454" d="M29 0v-22l22-4v20z"/>
    <path fill="${c}" d="M14-35l23-4 18 16-24 5z"/><path fill="#f1d097" d="M-3-19l17-18 18 18-3 2-15-14-14 15z"/>
    <path fill="#5b4131" d="M10 0v-13h8V0M35-14v6l5-1v-6z"/><path stroke="#f4e0a6" d="M15-24v5"/></g>`;
  const rocks=`<path fill="#7e8c92" stroke="#4e5c60" stroke-width="2" d="M9 69l16-26 12-2 13-19 18 8 7 16 12 3 8 22-42 9z"/><path fill="#c3c9bd" d="M10 68l16-24 12-2 12-19 16 8-11 2-11 26-10-10-9 14zM69 58l6-11 11 4-6 1-4 10z"/>`;
  const trees=pine(27,66,1.05)+pine(68,60,1.13)+pine(49,78,1.37);
  const grain=`<path fill="#d19b48" stroke="#957134" stroke-width="2" d="M9 69l27-28 54 8-27 34z"/><path stroke="#ffe090" stroke-width="5" d="M20 67l23-23m-10 26 23-24m-10 27 22-24m-11 28 23-26"/>`;
  const art=[
    grain+roof(18,57,.82,'#a54e35'),
    rocks+'<path fill="#42362f" stroke="#be8e5a" stroke-width="5" d="M35 76V55l14-8 15 7v20z"/><path stroke="#736052" stroke-width="4" d="M44 68L29 91m27-23 4 24M34 83h24"/>',
    pine(74,60,1.24)+pine(20,59,.9)+roof(22,73,.88,'#736948')+'<path stroke="#87502c" stroke-width="8" d="M51 77l32-6m-36-2 33-7"/><path stroke="#f5c381" stroke-width="6" d="M51 77h2m-6-8h2"/>',
    '<path stroke="#6c4c39" stroke-width="11" d="M67 20v43M42 30v33"/><path fill="none" stroke="#fff9df" stroke-width="5" d="M66 15q-9-6 2-11"/>'+roof(14,76,1.25,'#58677a'),
    grain+roof(15,55,.7,'#73669b')+'<path stroke="#9486dc" stroke-width="6" stroke-dasharray="3 3" d="M12 68l55 9M24 59l54 9"/>',
    roof(21,71,1.1,'#776898')+'<path d="M8 51h34v22H8z" fill="#ece1be"/><path d="M12 54h27m-27 6h27m-27 6h27" stroke="#73699e" stroke-width="3"/>',
    rocks+'<path fill="#333642" d="M14 72l14-30 21-7 20 27 18 7-36 15z"/><path d="M29 63l9-18 15 13" stroke="#7c8191" stroke-width="5"/>',
    roof(18,64,1,'#a25c38')+'<path d="M36 52h40q-1 32-20 32T36 52" fill="#945635" stroke="#693e26"/><ellipse cx="56" cy="52" rx="20" ry="6" fill="#ed9c55" stroke="#773f24"/>',
    roof(10,56,.92,'#ae503a')+roof(40,79,.96,'#bd633c'),
    roof(11,77,1.37,'#54748a')+roof(31,54,.7,'#465e6a')+'<path stroke="#77522e" stroke-width="3" d="M41 28V4"/><path fill="#a43c26" d="M42 4l24 4-24 8z"/>'
  ];
  art[10]=roof(14,71,1.15,'#a45f33')+'<path d="M70 78V13M43 13H95M70 36L90 13M45 13V41" stroke="#6b4422" stroke-width="5" fill="none"/><path d="M34 42h22v12H34z" fill="#d89c43" stroke="#65471d"/>';
  art[11]=roof(8,69,1.2,'#943c32')+'<path fill="#a33520" stroke="#674322" stroke-width="3" d="M68 78V10l23 9-23 9"/><path fill="#d3bc84" stroke="#544330" stroke-width="3" d="M54 50l14-6 14 6v14q-4 12-14 16-10-4-14-16z"/>';
  art[12]=roof(9,61,.9,'#546370')+'<path fill="#6b4422" d="M20 65h75L80 81H34z"/><path fill="#fff1b9" stroke="#654429" stroke-width="3" d="M58 68V13l30 46H58"/><path d="M14 84q10 6 20 0t20 0t20 0t20 0" fill="none" stroke="#457c99" stroke-width="5"/>';
  const view=t.kind<0?(t.ore?rocks:t.coal?rocks.replace('#7e8c92','#383d43').replace('#c3c9bd','#6c7775'):t.trees?trees:'<path stroke="#719250" stroke-width="3" d="M36 57l-5-10m6 10 4-13m14 25 6-11m-7 10-3-8"/>'):art[t.kind];
  const water=t.water?'<path fill="#71b5c7" stroke="#bde0ca" stroke-width="3" d="M0 0h15q-8 38 2 59t-3 41H0z"/><path stroke="#cfece6" stroke-width="2" d="M6 20v12m3 37v15"/>':'';
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${water}${connections(t.id)}<ellipse cx="51" cy="73" rx="41" ry="10" fill="#4f603d" opacity=".19"/>${view}
    ${project?'<path fill="#ac5726" stroke="#ffe1a1" stroke-width="3" d="M74 37V4h24v20H74z"/>':''}</svg>`;
}

let boardStamp='',shownMap=null;
function cityFrame(){
  const drawer=$('#drawer'),narrow=innerWidth<=760;
  const left=narrow?0:90, right=viewport.clientWidth-(narrow?0:drawer.offsetWidth);
  const top=narrow?145:84,bottom=viewport.clientHeight-(narrow&&drawer.offsetHeight?drawer.offsetHeight+66:90);
  return {x:(left+right)/2,y:(top+bottom)/2,w:right-left,h:bottom-top};
}
function openCity(id){
  if(!result||busy)return;
  resetSelection();
  const town=mapData.towns[id];
  focusTown=id;routesOn=false;chosenPlot=-1;landLayer='town';page='world';previewId++;
  render();
  const f=cityFrame(),size=clamp(Math.min(f.w/9.2,f.h/8.4),34,91);
  flyTo(town.x,town.y,size/(baseFit()*tileSpan),id);
}
function plotButton(t,m,building,project){
  const locked=t.unlock>m.peak,queued=project&&project.start>game.history.length;
  const value=landLayer==='soil'?t.yield[0]:landLayer==='ore'?t.ore:landLayer==='trees'?t.trees:landLayer==='coal'?t.coal:
    landLayer==='jobs'?building?.jobs:landLayer==='made'?building?.production:null;
  const label=coord(t.id,m)+' '+structure(t.kind)+(t.level?' '+t.level+'级':'')+
    (locked?' · '+t.unlock+' 人开放':'')+(project?(queued?' · 排队中':' · 施工中'):'')+
    (building?' · 岗位 '+building.jobs+' · 月产 '+building.production:'');
  const layer=value==null?'':`<b class="land-value">${value}${landLayer==='soil'?'%':''}</b>`;
  const level=project?(queued?'排队':'施工'):locked?'':t.kind===9?'镇公所':t.level?t.level+'级':'';
  return `<button class="plot ${geometry(cityId,m).walls[t.id]} soil${t.soil} ${locked?'closed':''} ${project?'building':''} ${t.level?'settled':''}" data-queued="${!!queued}" data-edge="${geometry(cityId,m).walls[t.id]}" data-plot="${t.id}" title="${label}" aria-label="${label}" aria-pressed="${chosenPlot===t.id}">
    ${tileArt(t,project)}${layer}<small>${level}</small></button>`;
}
function drawCity(){
  const m=cityMap(),town=mapData.towns[cityId],stamp=String(!!result.preview)+game.seed+'-'+cityId+'-'+landLayer;
  if(shownMap!==m||boardStamp!==stamp){
    const boundary=geometry(cityId,m);
    const buildings=new Map(m.buildings.map(b=>[b.plot,b])),projects=new Map(m.projects.map(p=>[p.plot,p]));
    const board=$('#district .board');
    board.style.setProperty('--side',m.side);
    if(boardStamp!==stamp||!shownMap||shownMap.plots.length!==m.plots.length){
      board.innerHTML=m.plots.map(t=>plotButton(t,m,buildings.get(t.id),projects.get(t.id))).join('');
    }else{
      // 地形不随月份变化。只重绘新开放、施工变化和产量变化的地块。
      const oldBuildings=new Map(shownMap.buildings.map(b=>[b.plot,b]));
      const oldProjects=new Set(shownMap.projects.map(p=>p.plot));
      for(const t of m.plots){
        const old=shownMap.plots[t.id],was=oldBuildings.get(t.id),now=buildings.get(t.id);
        if(board.children[t.id].dataset.edge===boundary.walls[t.id] && old.kind===t.kind && old.level===t.level && old.soil===t.soil && old.ore===t.ore &&
           old.trees===t.trees && old.water===t.water && (t.unlock<=m.peak)===(old.unlock<=shownMap.peak) &&
           oldProjects.has(t.id)===projects.has(t.id) && (board.children[t.id].dataset.queued==='true')===(projects.get(t.id)?.start>game.history.length) && was?.production===now?.production)continue;
        board.children[t.id].outerHTML=plotButton(t,m,now,projects.get(t.id));
      }
    }
    const next=Math.min(...m.plots.filter(t=>t.unlock>m.peak).map(t=>t.unlock));
    if(boardStamp!==stamp||shownMap?.peak!==m.peak||shownMap?.projects.length!==m.projects.length)
      $('#cityBar').innerHTML=`<div class="cityName"><select id="citySelect" aria-label="选择建设地图">${mapData.towns.map(t=>`<option value="${t.id}" ${t.id===cityId?'selected':''}>${t.name}${t.id||game.watch?' · 只读':''}</option>`).join('')}</select>
      <span title="历史峰值 ${fmt(m.peak)} 人">地块 ${town.openPlots} / ${m.plots.length}　${Number.isFinite(next)?fmt(next)+' 人扩张':'已达上限'}</span>
      <button data-view="projects">工程 ${m.projects.length}</button>
      ${!cityId&&!game.watch&&result.preview?'<button id="multi" data-multi aria-pressed="'+multi+'">多选</button>':''}</div>
      ${tabs('layer',[['town','建筑'],['made','月产'],['jobs','岗位'],['soil','农田'],['ore','铁矿'],['coal','煤层'],['trees','林木']],landLayer)}`;
    shownMap=m;boardStamp=stamp;
  }
  markSelection();

}
function planButton(t,kind,r){
  const m=result.map,plan=m.plans[kind<0?9:kind],factor=kind<0?1:t.level+1;
  const finish=m.office.nextStart+(kind<0?1:Math.ceil((plan.months+factor-1)*100/m.office.nextSpeed)),gold=plan.gold*factor,wood=plan.wood*factor,ore=plan.ore*factor;
  const action=kind<0?'拆除'+structure(t.kind):t.level?'升级至 '+factor+' 级':'建造'+plan.name;
  const gain=kind<0?'':kind===11?'陆军 +2 队驻地':kind===12?'水军 +2 队驻地':kind===10?(t.level?'提升工速上限':'并行施工 +1'):kind===8?'容量 +200 人':industries[kind]+' · +'+plan.jobs+' 岗';
  const issue=kind===12&&!t.water?'需临水地块':kind===1&&!t.ore?'没有铁矿':kind===6&&!t.coal?'没有煤层':kind===1&&!m.resources.iron||kind===6&&!m.resources.coal?'矿藏已尽':kind===2&&!t.trees?'没有林木':finish>=result.limit?'工期不足':
    gold>r.current.gold?'镇库不足':wood>r.current.stock[2]?'木材不足':ore>r.current.stock[1]?'矿石不足':'';
  return `<div class="choice"><button class="plan ${kind<0?'demolish':''}" data-build="${kind}" ${issue?'disabled':''}>
    <b>${action}</b><strong>${issue||gain||'不返还材料'}</strong>
    <small>${fmt(gold)} 金　木 ${wood}　矿 ${ore}</small><small>${finish-r.month} 个月</small></button>${issue?'':`<button class="predict" data-predict="${kind}" aria-label="试算${action}">试算</button>`}</div>`;
}

function landPage(r){
  const m=cityMap(),t=m.plots[chosenPlot],town=r.world.towns[cityId];
  const projects=officePanel(m,r)+`<section class="card">${title('calendar','施工进度',`<span>${m.projects.length} 项</span>`)}
    ${m.projects.map(p=>`<button class="work" data-plot="${p.plot}"><b>${coord(p.plot,m)} · ${actionName(p)}</b><span>${p.start>r.month?'排队至 '+date(p.start):'余 '+(p.finish-r.month)+' 个月'} ›</span><progress max="${p.finish-p.start}" value="${Math.max(0,r.month-p.start)}"></progress></button>`).join('')||'<p>本月暂无在建项目。</p>'}
    ${cityId?'':r.land.finished.map(p=>`<p class="up">本月完工　${coord(p.plot)} · ${actionName(p)}</p>`).join('')}
    </section>
    <section class="card">${title('town',town.name,`<span>地界 ${m.side} × ${m.side}</span>`)}
    <p>人口峰值 ${fmt(m.peak)} 人　住房 ${housingText(town.endPopulation,town.capacity)}　开放 ${town.openPlots} 格</p>
    <div class="terrain">${industries.map((n,i)=>`<span>${n} <b>${town.productivity[i]}%</b></span>`).join('')}</div>
    <p>${cityId||game.watch?'自治镇自行规划，玩家可查看各地块。':'点击开放地块建造、升级或拆除。工程下单即扣款，完工当月生效。'}</p></section>`;
  if(multi&&cityId===0&&!game.watch&&result.preview)return batchPanel(m,r)+projects;
  if(!t)return projects+regionalPanel(m,cityId);
  const p=m.projects.find(x=>x.plot===t.id),b=m.buildings.find(x=>x.plot===t.id),kind=t.kind;
  let options='';
  if(t.unlock>m.peak)options=`<p>人口峰值达到 ${fmt(t.unlock)} 人后开放，尚差 ${fmt(t.unlock-town.population)} 人。</p>`;
  else if(p)options=`<div class="work-note">${actionName(p)} · ${date(p.finish)} 完工<p>${p.start>r.month?'排队中，'+date(p.start)+' 开工':'剩余 '+(p.finish-r.month)+' 个月'}，完工前原建筑照常运作。</p></div>`;
  else if(kind===9)options='<p>镇公所是聚居地的中心，无法迁移或拆除。</p>';
  else if(cityId===0 && result.preview&&!game.watch)options=`<div class="plans">${kind<0?[0,1,2,3,4,5,6,7,8,10,11,12].map(k=>planButton(t,k,r)).join(''):
    (t.level<m.maxLevel?planButton(t,kind,r):'<p>已达最高等级。</p>')+planButton(t,-1,r)}</div>`;
  const measures=b?stats([
    [result.preview?'预计月产':'当月实产',fmt(b.production)+' '+units[kind],names[kind]+' · 全镇 '+fmt(town.output[kind])],
    ['岗位',b.jobs+' 个','空缺 '+(b.jobs-b.workers)+' 个'],['在职',b.workers+' 人','实际开工 '+b.onDuty+' 人'],
    ['地块质量',t.yield[kind]+' 点 / 级','维护 '+Math.floor(m.plans[kind].gold/120)*t.level+' 金 / 月']])+
    `<p>${recipeText(kind)} · ${outlets[kind]}<br>基础月产 ${result.unitOutput[kind]} ${units[kind]} / 人</p>`+
    '<p>同业共用生产率，按岗位分配就业，再按实际开工人数分配产量，合计与全镇账目一致。</p>':
    kind>=11?`<p>可驻扎 ${t.level*2} 队${kind===12?"水军":"陆军"}，维护 ${Math.floor(m.plans[kind].gold/120)*t.level} 金 / 月。拆除后超编队伍自动遣散。</p><button data-page="military">调度军队 ›</button>`:kind===10?`<p>建工所提供一支施工队。当前等级 ${t.level}，维护 ${15*t.level} 金 / 月。</p>`:kind===8?`<p>增加住房容量 ${t.level*200} 人。</p>`:'';
  return `<section class="card inspector">${title('map',coord(t.id,m)+' · '+structure(kind),`<span>${t.unlock>m.peak?'未开放':p?'施工中':t.level?t.level+' 级':cityId?'空置':'可规划'}</span>`)}
    ${measures}${projectHistory(r,t.id)}<div class="terrain"><span>肥力 <b>${t.soil} 级</b></span><span>水源 <b>${t.water?'临水':'远水'}</b></span><span>煤层 <b>${t.coal?t.coal+' 级':'无'}</b></span><span>铁矿 <b>${t.ore?t.ore+' 级':'无'}</b></span><span>林木 <b>${t.trees?t.trees+' 级':'无'}</b></span></div>${options}</section>`+projects+regionalPanel(m,cityId);
}
document.addEventListener('change',e=>{if(e.target.id==='citySelect')openCity(+e.target.value)});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn||btn.disabled||busy||cityId<0)return;
  const d=btn.dataset;
  if(d.multi!==undefined){multi=!multi;selection.clear();if(multi&&chosenPlot>=0)selection.add(chosenPlot);navigate('land');return}
  if(d.layer){landLayer=d.layer;drawCity();return}
  if(d.plot!==undefined||d.view==='projects'){
    if(moved&&e.detail&&btn.closest('#district'))return;
    const plot=d.plot===undefined?-1:+d.plot;
    if(!cityId&&!game.watch&&result.preview&&plot>=0&&btn.closest('#district')&&(multi||e.ctrlKey||e.shiftKey||e.metaKey)){
      if(!multi){multi=true;if(chosenPlot>=0)selection.add(chosenPlot)}
      if(e.shiftKey&&chosenPlot>=0){
        const n=result.map.side;
        const [left,right]=[plot%n,chosenPlot%n].sort((a,b)=>a-b);
        for(let y=Math.floor(Math.min(plot,chosenPlot)/n);y<=Math.floor(Math.max(plot,chosenPlot)/n);y++)
          for(let x=left;x<=right;x++)selection.add(x+y*n);
      }else if(selection.has(plot))selection.delete(plot);else selection.add(plot);
      chosenPlot=selection.has(plot)?plot:[...selection].at(-1)??-1;
    }else{resetSelection();chosenPlot=plot}
    navigate('land');
    return;
  }
  if(d.build!==undefined&&result.preview&&cityId===0&&page==='land'){
    if(game.watch)return;
    const kind=+d.build;
    if(kind===-1&&!confirmRemoval('确认拆除 '+coord(chosenPlot)+' 的'+structure(result.map.plots[chosenPlot].kind)+'？完工后失去该地块加成。若是最后一座，对应行业会停产。'))return;
    submit({builds:[...(game.draft.builds||[]),{plot:chosenPlot,kind}]},coord(chosenPlot)+' 已排期，工程款及材料已扣除');
  }
});

let multi=false, batchKind=0;
const selection=new Set();
function resetSelection(){
  selection.clear();multi=false;chosenPlot=-1;
}
function markSelection(){
  const pressed=multi?selection:new Set([chosenPlot]);
  for(const el of document.querySelectorAll('#district [aria-pressed=true]')){
    if(!pressed.has(+el.dataset.plot))el.setAttribute('aria-pressed','false');
  }
  for(const id of pressed)if(id>=0)$('#district [data-plot="'+id+'"]')?.setAttribute('aria-pressed','true');
  if($('#multi')){
    $('#multi').setAttribute('aria-pressed',String(multi));
    $('#multi').textContent=multi?'多选 '+selection.size:'多选';
  }
}
function confirmRemoval(message){
  const resume=playing;
  pause();
  try{return confirm(message)}finally{if(resume)togglePlay()}
}
function officePanel(m,r){
  const o=m.office,active=m.projects.filter(j=>j.start<=r.month).length;
  return `<section class="card">${title('town','工程调度',`<span>工速 ${o.speed}%</span>`)}
  <div class="quotes"><span>施工 <b>${active} / ${o.slots}</b></span><span>排队 <b>${m.projects.length-active}</b></span><span>建工所 <b>${o.slots-2} 座</b></span></div>
  <p>下个空位　${o.nextStart===r.month?'本月':date(o.nextStart)}　·　预付材料与工程款，按规划顺序排队。每座建工所增加一支队伍，基础工速 60%，最高等级每级加 20 个百分点。开工时按工速向上取整，拆除固定 1 个月。</p></section>`;
}
function batchPlan(){
  const m=result.map,k=batchKind,orders=[],plan=m.plans[k<0?9:k];
  let gold=0,wood=0,ore=0;
  for(const id of selection){
    const t=m.plots[id];
    if(!t||t.kind===9||t.unlock>m.peak||m.projects.some(p=>p.plot===id))continue;
    if(k<0?t.kind<0:(t.kind>=0&&t.kind!==k)||t.level>=m.maxLevel||
        (k<10&&!t.yield[k])||(k===12&&!t.water)||(k===6&&!m.resources.coal)||(k===1&&!m.resources.iron))continue;
    const f=k<0?1:t.level+1;
    gold+=plan.gold*f;wood+=plan.wood*f;ore+=plan.ore*f;
    orders.push({plot:id,kind:k});
  }
  return {orders,gold,wood,ore};
}
function batchPanel(m,r){
  const {orders,gold,wood,ore}=batchPlan(),now=r.current;
  const lack=gold>now.gold||wood>now.stock[2]||ore>now.stock[1];
  return `<section class="card batch">${title('map','批量规划',`<button data-multi>退出多选</button>`)}
    <p>点击加选或取消，Shift 连选矩形。已有同类建筑会升级，其余不符合条件的地块跳过。</p>
    <div class="chips">${[0,1,2,3,4,5,6,7,8,10,11,12,-1].map(k=>`<button data-kind="${k}" aria-pressed="${batchKind===k}">${k<0?'拆除':structure(k)}</button>`).join('')}</div>
    <p>已选 ${selection.size} 格 · 可执行 ${orders.length} 项 · 跳过 ${selection.size-orders.length} 格<br>
    ${orders.map(b=>coord(b.plot)).join('、')}<br>预付 ${fmt(gold)} 金　木材 ${wood}　矿石 ${ore}</p>
    <div class="hint"><button data-clear>清空</button><button class="primary" data-batch ${lack||!orders.length?'disabled':''}>${lack?'资金或材料不足':'确认'+(batchKind<0?'拆除':'规划')+' '+orders.length+' 项'}</button></div></section>`;
}
document.addEventListener('click',async e=>{
  if(!multi||!result?.preview||game.watch||cityId!==0||busy)return;
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.kind!==undefined){batchKind=+d.kind;render()}
  if(d.clear!==undefined){selection.clear();chosenPlot=-1;render()}
  if(d.batch!==undefined){
    const {orders}=batchPlan();
    if(!orders.length||batchKind<0&&!confirmRemoval('确认拆除 '+orders.length+' 处建筑？不返还材料。'))return;
    if(await submit({builds:[...(game.draft.builds||[]),...orders]},orders.length+' 项已排期，费用和材料已扣除')){
      resetSelection();render();
    }
  }
});
