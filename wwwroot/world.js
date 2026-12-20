// 摄像机使用图幅坐标。城镇铭牌保持屏幕尺寸，地形、商路及锚点共用同一投影。
const viewport=document.querySelector('#map');
let focusTown=0, routesOn=false, mapData, zoom=1, cx=760,cy=428,scale=1;
const labels={military:'军事与商路',home:'河谷镇',land:'土地规划',people:'人口',market:'城际贸易',book:'账本',policy:'政策'};
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const project=t=>[viewport.clientWidth/2+(t.x-cx)*scale, viewport.clientHeight/2+(t.y-cy)*scale];
function positionMap(){
  if(!mapData)return;
  paintAtlas($("#atlas"),mapData.towns,result.network);
  const w=viewport.clientWidth,h=viewport.clientHeight;
  const fit=baseFit();
  scale=fit*zoom;
  cx=clamp(cx,-300+w/(2*scale),1900-w/(2*scale));
  cy=h/scale>=1180?428:clamp(cy,-170+h/(2*scale),1070-h/(2*scale));
  const [left,top]=project({x:-300,y:-170});
  $('#terrain').style.transform=`translate(${left}px,${top}px) scale(${scale})`;
  paintTerritories();syncDistrict();
  $('#zoomLevel').value=Math.round(zoom*100)+'%';
  const points=mapData.towns.map(project);
  for(const t of mapData.towns){
    const marker=$('#town'+t.id), [x,y]=points[t.id];
    marker.style.left=x+'px';marker.style.top=y+'px';
    marker.style.setProperty('--offset',Math.max(22,(geometry(t.id,districts()[t.id]).bottom*tileSpan+7)*scale)+'px');
    marker.style.setProperty('--townSize',Math.max(52,scale*60)+'px');
  }
  drawCamps();
  const lines=[],badges=[];
  result.network.links.forEach((leg,j)=>{
    const ships=mapData.inTransit.filter(t=>routeBetween(t.seller,t.buyer,t.strategy).legs.some(k=>Math.abs(k)===j+1));
    if(!ships.length&&!routesOn)return;
    const own=ships.some(t=>!t.seller||!t.buyer);
    const path=leg.points.map(([x,y],k)=>(k?'L':'M')+project({x,y}).join(' ')).join(' ');
    if(!routesOn){
      lines.push(`<g class="moving ${leg.water?'waterway':'highway'}" data-leg="${j}"><path d="${path}" class="road"/><path class="flow ${own?'own':''}" d="${path}"/></g>`);
      return;
    }
    const label=mapData.towns[leg.a].name+' ↔ '+mapData.towns[leg.b].name+' · '+(leg.water?'水路':'陆路')+' '+leg.km+' km · '+ships.length+' 笔在途';
    const risk=mapData.defense.dangers[j];
    const status=risk.raid?(leg.water?'海盗':'劫匪'):risk.guardUntil?'护送中':risk.safeUntil?'安全':'';
    // 给固定宽度的地名牌让出空间，在折线上寻找最清楚的里程标位置。
    const pts=leg.points.map(([x,y])=>project({x,y}));
    const candidates=pts.slice(1).flatMap(([x,y],i)=>[.25,.5,.75].map(v=>
      [x*v+pts[i][0]*(1-v),y*v+pts[i][1]*(1-v)]));
    const score=([x,y],i)=>{
      const clear=Math.min(...points.map(([u,v])=>Math.max(
        Math.abs(x-u)/Math.min(115,55+scale*60),Math.abs(y-v-16)/52)));
      const overlap=mapData.defense.camps.some(c=>{const [u,v]=project(c);return Math.abs(x-u)<72&&Math.abs(y-v)<40})||badges.some(([u,v])=>Math.abs(x-u)<64&&Math.abs(y-v)<26);
      return clear-.05*Math.abs(i-candidates.length/2)-(overlap?100:0);
    };
    const [x,y]=candidates.map((p,i)=>[p,score(p,i)]).sort((a,b)=>b[1]-a[1])[0][0];
    badges.push([x,y]);
    lines.push(`<g data-route="leg${j}" tabindex="0" role="button" class="${leg.water?'waterway':'highway'} ${ships.length?'':'unused'} ${risk.raid?'risk':risk.guardUntil?'secure':''}" aria-label="商路 ${label}">
      <title>${label} ${status} · 点击查看在途货物</title><path d="${path}" class="road"/>
      <path class="flow ${own?'own':''}" d="${path}"/><path class="hit" d="${path}"/>
      <g transform="translate(${x} ${y})" class="km"><rect x="-29" y="-10" width="58" height="20" rx="5"/><text y="4">${status||leg.km+" km"}</text></g></g>`);
  });
  $('#routes').innerHTML=lines.join('');
}
function focusOn(id,plot=-1){
  const t=mapData.towns[id],m=districts()[id],f=cityFrame();
  const target=plot>=0?{x:t.x+(plot%m.side+.5-m.side/2)*tileSpan,
    y:t.y+(Math.floor(plot/m.side)+.5-m.side/2)*tileSpan}:t;
  const city=cityId===id;
  const z=city?Math.max(zoom,(plot>=0?54:32)/(tileSpan*baseFit())):
    clamp(Math.min(f.w,f.h)/(tileSpan*10*baseFit()),1.1,16/(baseFit()*tileSpan));
  const ratio=z*baseFit();
  flyTo(target.x+(viewport.clientWidth/2-f.x)/ratio,target.y+(viewport.clientHeight/2-f.y)/ratio,z,city?id:-1);
}
function backToWorld(){
  if(!mapData)return;
  resetSelection();focusTown=0;routesOn=false;page='world';chosenPlot=-1;
  flyTo(760,428,1,-1);
}
function resetMap(){
  cancelAnimationFrame(flight);
  zoom=1;cx=760;cy=428;positionMap();
}
let flight;
function flyTo(x,y,z,id){
  cancelAnimationFrame(flight);
  const start=performance.now(),from=[cx,cy,zoom],duration=matchMedia('(prefers-reduced-motion: reduce)').matches?0:420;
  function animate(now){
    const u=duration?clamp((now-start)/duration,0,1):1,t=u*u*(3-2*u);
    zoom=from[2]*Math.pow(z/from[2],t);
    // 在世界坐标内插中心，放大时先平移到目的地。
    const k=z>from[2]?1-Math.pow(1-t,3):t*t*t;
    cx=from[0]+(x-from[0])*k;cy=from[1]+(y-from[1])*k;
    const target=id>=0&&t>.35&&zoom*baseFit()*tileSpan>=17?id:
      (cityId>=0&&zoom*baseFit()*tileSpan>=17&&t<1?cityId:-1);
    if(target!==cityId||u===1){cityId=target;render()}else positionMap();
    if(u<1)flight=requestAnimationFrame(animate);
  }
  flight=requestAnimationFrame(animate);
}
function baseFit(){
  const w=viewport.clientWidth,h=viewport.clientHeight;
  return Math.max(Math.min(w/1460,h/820),w/2110,Math.min((w-94)/920,h/1170),Math.min(w/1220,.42));
}
function zoomAt(by,x,y){
  if(!mapData)return;
  cancelAnimationFrame(flight);
  const auto=x==null;
  x??=viewport.clientWidth/2;y??=viewport.clientHeight/2;
  const old=scale, target=clamp(zoom*by,1,145/(baseFit()*tileSpan));
  if(target===1){resetSelection();cityId=-1;page='world';resetMap();render();return}
  const diff=(1-zoom/target)/old;
  cx+=(x-viewport.clientWidth/2)*diff;
  cy+=(y-viewport.clientHeight/2)*diff;
  zoom=target;
  const size=zoom*baseFit()*tileSpan;
  if(cityId>=0&&size<17){
    resetSelection();cityId=-1;chosenPlot=-1;page='world';render();return;
  }
  if(cityId<0&&!routesOn&&size>=17){
    const distance=t=>{const [u,v]=project(t);return Math.max(Math.abs(x-u),Math.abs(y-v))};
    const near=mapData.towns.slice().sort((a,b)=>distance(a)-distance(b))[0];
    if(distance(near)<old*tileSpan*districts()[near.id].side/2+20){
      resetSelection();cityId=focusTown=near.id;landLayer='town';chosenPlot=-1;page='world';render();return;
    }
    if(auto){openCity(near.id);return}
  }
  positionMap();
}
function showWorld(r){
  mapData=r.world;tileSpan=result.network.tileSpan;
  $('#drawer').hidden=page==='world';
  const full=expanded[page]??false;
  $('#world').classList.toggle('full',full);
  $('#expand').textContent=full?'侧栏':'全屏';
  $('#focus').hidden=!['home','neighbor','land'].includes(page);
  $('#world').dataset.page=page;
  $('#world').classList.toggle('pricesOpen',page==='market'&&tradeView==='prices');
  $('#heading').textContent=page==='neighbor'?mapData.towns[focusTown].name:labels[page]||'';
  $('#count').textContent=mapData.inTransit.length;
  $('.routeInfo').hidden=!routesOn;
  $('[data-view="routes"]').classList.toggle('active',routesOn);
  $('[data-view="realm"]').classList.toggle('active',!routesOn);
  const markers=$('#markers');
  if(!markers.children.length)markers.innerHTML=mapData.towns.map(t=>
    `<button id="town${t.id}" data-town="${t.id}" class="marker ${!t.id?'capital':''}" aria-label="进入${t.name}">
      <span>${t.id?art(t.specialty):icon('town')}${t.name}<small>${icon('people')}<b></b></small></span></button>`).join('');
  for(const t of mapData.towns){
    const marker=markers.children[t.id],population=fmt(result.preview?t.population:t.endPopulation);
    marker.classList.toggle('target',page==='neighbor'&&focusTown===t.id);
    marker.title=t.name+' · '+population+' 人 · '+(t.id?names[t.specialty]+'产区':'我的城镇');
    const value=marker.querySelector('small b');
    if(value.textContent!==population)value.textContent=population;
  }
  const city=cityId>=0;
  $('#world').classList.toggle('city',city);
  $('#district').hidden=$('#cityBar').hidden=!city;
  $('#markers').hidden=city;
  $('[data-view="city"]').classList.toggle('active',city);
  $('[data-view="realm"]').classList.toggle('active',!city&&!routesOn);
  $('nav [data-page="land"]').classList.toggle('active',city&&cityId===0);
  const pending=pendingRequests(r).length;
  $('#pending').hidden=!pending||!result.preview;
  $('#pending').textContent=pending;
  if(page==='land')$('#heading').textContent=mapData.towns[cityId].name+' · '+(cityId||game.watch?'查看地块':'土地规划');
  if(city)drawCity();
  positionMap();
}
function neighbor(r){
  const t=r.world.towns[focusTown];
  return `${regionalPanel(districts()[t.id],t.id)}<section class="card">${title('town',t.name,`<span>AI 自治 · ${names[t.specialty]}产区</span>`)}
    ${stats([['月初人口',fmt(t.population)+' 人','月末 '+fmt(t.endPopulation)],['交易后镇库',fmt(t.gold)+' 金','净收支 '+sign(t.netTrade-t.freight)+' 金']])}
    <div class="scroll"><table><thead><tr><th>物资</th><th>在途</th><th>库存</th><th>生产</th><th>耗用</th><th>缺口</th><th>月末</th></tr></thead><tbody>
    ${t.output.map((q,i)=>`<tr><td>${art(i)}${names[i]}</td><td>${fmt(t.transit[i])}</td><td>${fmt(t.stock[i])}</td><td>${fmt(q)}</td><td>${fmt(t.used[i])}</td><td class="${t.shortage[i]?'down':''}">${t.shortage[i]}</td><td>${fmt(t.endStock[i])}</td></tr>`).join('')}</tbody></table></div>
    <p>利润税 ${t.tax}% · ${t.rationing?"节粮令执行中":"正常口粮"}。运费支出 ${fmt(t.freight)} 金。库存为本月到货与发运后、生产前的可用量。耗用包括生产投入和居民消费。</p>
    <p>执行法案　${t.laws.map(id=>result.rules[id].name).join('、')||'无'}<br>战略储备　粮食 ${fmt(t.reserves[0])} 千克 · 工具 ${fmt(t.reserves[3])} 件</p>
    <div class="hint"><button class="primary" data-city="${t.id}">查看建设地图</button>
    <button data-partner="${t.id}">${game.watch?'查看行情':'与'+t.name+'贸易'} ${icon('right')}</button>
    <button data-trades="${t.id}">贸易明细 ${icon('right')}</button></div></section>`;
}
const expanded={};
function hideDrawer(){
  page='world';previewId++;render();
}
let drag=null, moved=false;
viewport.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  cancelAnimationFrame(flight);moved=false;drag={x:e.clientX,y:e.clientY,cx,cy,id:e.pointerId};
});
viewport.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=drag.x-e.clientX,dy=drag.y-e.clientY;
  if(!moved&&Math.hypot(dx,dy)<4)return;
  moved=true;viewport.setPointerCapture(e.pointerId);
  cx=drag.cx+dx/scale;cy=drag.cy+dy/scale;
  if(mapData&&page==='world'&&!routesOn&&scale*tileSpan>=17){
    const inside=mapData.towns.find(t=>Math.max(Math.abs(cx-t.x),Math.abs(cy-t.y))<districts()[t.id].side*tileSpan/2);
    if(inside&&cityId!==inside.id){resetSelection();cityId=focusTown=inside.id;chosenPlot=-1;render();return}
  }
  positionMap();
});
for(const event of ['pointercancel','pointerup'])viewport.addEventListener(event,()=>drag=null);
viewport.addEventListener('wheel',e=>{
  if(e.ctrlKey||!mapData||busy)return;
  e.preventDefault();
  const box=viewport.getBoundingClientRect();
  zoomAt(Math.exp(clamp(-e.deltaY*.0018,-.45,.45)),e.clientX-box.left,e.clientY-box.top);
},{passive:false});
window.addEventListener('resize',()=>positionMap());
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('dialog').open&&result)hideDrawer();
  const route=e.target.closest('[data-route]');
  if(route&&['Enter',' '].includes(e.key)){e.preventDefault();openTrade('history',route.dataset.route,-3);return}
  if(e.target!==viewport)return;
  if(['+','=','-'].includes(e.key))zoomAt(e.key==='-'?.8:1.25);
  if(e.key==='Home')backToWorld();
});
document.addEventListener('click',e=>{
  if(!result||busy)return;
  const route=e.target.closest('[data-route]');
  if(route&&!moved){openTrade('history',route.dataset.route,-3);return}
  const d=e.target.closest('button')?.dataset;
  if(!d)return;
  if(d.town!==undefined){
    if(moved&&e.detail)return;
    focusTown=+d.town;
    navigate(focusTown?'neighbor':'home');
  }
  if(d.city!==undefined){openCity(+d.city);return}
  if(d.partner){
    tradePartner=+d.partner;
    const t=mapData.towns[tradePartner];
    tradeItem=t.specialty;
    tradeDir=t.supply[tradeItem]?'buy':'sell';
    openTrade(game.watch?'prices':'orders');
  }
  switch(d.view){
    case 'expand':expanded[page]=!$('#world').classList.contains('full');render(true);break;
    case 'focus':expanded[page]=false;render(true);focusOn(page==='land'?cityId:page==='home'?0:focusTown,page==='land'?chosenPlot:-1);break;
    case 'hide':hideDrawer();break;
    case 'realm':case 'reset':backToWorld();break;
    case 'city':openCity(focusTown);break;
    case 'routes':
      resetSelection();cityId=-1;routesOn=!routesOn;
      hideDrawer();
      if(routesOn)flyTo(760,428,1,-1);
      break;
    case 'in':zoomAt(1.3);break;
    case 'out':zoomAt(1/1.3);break;
  }
});
