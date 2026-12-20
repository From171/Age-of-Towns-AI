// 地图 1 单位 = 600 米，1 个世界格 = 5×5 地块。所有层共用 project 和同一相机。
let tileSpan=8;
const colorsByTown=['#ffe179','#ffd795','#b6ddf1','#9ee0ac','#9ee0ee','#efb8de','#ffbe96'];
const districts=()=>[result.map,...result.others];
const borders=new Map(),computed=new WeakMap();
function geometry(id,m){
  if(computed.has(m))return computed.get(m);
  const key=game.seed+'-'+m.plots.filter(t=>t.unlock<=m.peak).length;
  if(borders.get(id)?.key===key){computed.set(m,borders.get(id));return borders.get(id)}
  const n=m.side,edges=[],walls=[];
  let bottom=0;
  for(const t of m.plots){
    const i=t.id,x=i%n,y=Math.floor(i/n);
    const closed=(u,v)=>u<0||v<0||u>=n||v>=n||m.plots[u+v*n].unlock>m.peak;
    const sides=[];
    if(!closed(x,y)){
      bottom=Math.max(bottom,y+1-n/2);
      if(closed(x,y-1)){edges.push([x,y,x+1,y]);sides.push('north')}
      if(closed(x+1,y)){edges.push([x+1,y,x+1,y+1]);sides.push('east')}
      if(closed(x,y+1)){edges.push([x,y+1,x+1,y+1]);sides.push('south')}
      if(closed(x-1,y)){edges.push([x,y,x,y+1]);sides.push('west')}
    }
    walls[i]=sides.join(' ');
  }
  const item={edges,walls,key,bottom};borders.set(id,item);computed.set(m,item);
  return item;
}

function paintTerritories(){
  const canvas=$('#territories'),w=viewport.clientWidth,h=viewport.clientHeight;
  const ratio=Math.min(devicePixelRatio||1,2);
  const maps=districts(),size=scale*tileSpan;
  const stamp=[w,h,ratio,cx,cy,scale,cityId,game.seed,...maps.map((m,i)=>mapData.towns[i].openPlots+':'+m.buildings.map(b=>b.plot+'-'+m.plots[b.plot].kind+'-'+m.plots[b.plot].level).join()+':'+m.plots.filter(t=>t.kind===8||t.kind===10).map(t=>t.id+'-'+t.kind+'-'+t.level).join()+':'+m.projects.map(p=>p.plot).join())].join('|');
  if(canvas.dataset.stamp===stamp)return;
  canvas.dataset.stamp=stamp;
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  const c=canvas.getContext('2d');
  c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
  const fine=size>=17;
  $('#scaleKey').innerHTML='<b>'+(fine?'地块 · 4.8 km':'世界格 · 24 km')+'</b><span>1 格 = 5 × 5 地块</span>';
  const grid=fine?size:5*size;
  const [x0,y0]=project({x:0,y:0});
  c.beginPath();
  for(let x=x0%grid;x<w;x+=grid){c.moveTo(x,0);c.lineTo(x,h)}
  for(let y=y0%grid;y<h;y+=grid){c.moveTo(0,y);c.lineTo(w,y)}
  c.strokeStyle=fine?'#142f251f':'#30271835';c.lineWidth=.8;c.stroke();
  for(const t of mapData.towns){
    const m=maps[t.id],n=m.side,[x,y]=project(t),a=n*size/2;
    if(x+a<0||x-a>w||y+a<0||y-a>h)continue;
    const {edges}=geometry(t.id,m),color=colorsByTown[t.id];
    c.save();c.translate(x-a,y-a);
    c.lineJoin='round';c.lineWidth=1.2;
    c.setLineDash([5,5]);c.strokeStyle='#243729a8';c.strokeRect(0,0,a*2,a*2);
    c.strokeStyle=color+'c0';c.lineDashOffset=5;c.strokeRect(0,0,a*2,a*2);
    c.lineDashOffset=0;c.setLineDash([]);
    if(cityId!==t.id){
      const sites=new Set(m.projects.map(p=>p.plot));
      for(const p of m.plots){
        const u=p.id%n*size,v=Math.floor(p.id/n)*size,open=p.unlock<=m.peak;
        if(!open)continue;
        c.globalAlpha=p.kind>=0?1:.64;
        c.fillStyle=p.kind>=0?'#cead70':p.ore?'#92947c':p.coal?'#757663':p.trees?'#487148':p.water?'#8fb995':['','#b7ad68','#a2b560','#aecc6a'][p.soil];
        c.fillRect(u,v,size+.25,size+.25);
        if(p.kind>=0){
          const s=size*(p.kind===9?1:.54+p.level*.105),dx=u+(size-s)/2,dy=v+(size-s)/2;
          c.fillStyle='#66482f';c.fillRect(dx,dy+s*.26,s,s*.78);
          c.fillStyle='#f4d6a2';c.fillRect(dx+.5,dy+s*.28,s*.72,s*.61);
          c.fillStyle=p.kind===9?'#385a64':p.kind===8?'#b65533':p.kind===10?'#be7923':colors[p.kind];
          c.beginPath();c.moveTo(dx-s*.1,dy+s*.5);c.lineTo(dx+s*.25,dy);c.lineTo(dx+s*.78,dy);c.lineTo(dx+s*1.1,dy+s*.5);c.fill();
          if(p.kind===9){
            c.fillStyle='#644127';c.fillRect(u+size*.5,v-size*.95,1.8,size);
            c.fillStyle='#ad3924';c.fillRect(u+size*.5,v-size*.95,size*.85,size*.48);
          }
        }else if(p.trees||p.ore||p.coal){
          c.fillStyle=p.ore?'#c9d1cd':p.coal?'#353e3f':'#244d39';
          c.beginPath();c.moveTo(u+size*.14,v+size*.8);c.lineTo(u+size*.5,v+size*.1);c.lineTo(u+size*.86,v+size*.8);c.fill();
        }
        if(sites.has(p.id)){c.fillStyle='#ffc54d';c.fillRect(u+size*.6,v,size*.38,size*.4)}
      }
      c.globalAlpha=1;
      c.beginPath();
      for(const [i,j,k,l] of edges){c.moveTo(i*size,j*size);c.lineTo(k*size,l*size)}
      c.lineCap='round';c.strokeStyle='#3a3424';c.lineWidth=4.6;c.stroke();
      c.lineWidth=2.2;c.strokeStyle=color;c.stroke();
      if(size<14){
        // 小尺度保留聚落地标，周围缩略格仍反映实际建筑和最新开放区域。
        c.save();c.translate(a,a);
        const z=Math.max(.52,size/9);c.scale(z,z);
        c.fillStyle='#38281766';c.beginPath();c.ellipse(0,6,19,7,0,0,Math.PI*2);c.fill();
        const roof=['#a9492b','#b96c30','#5b6574','#366348','#39657b','#88648b','#9f492b'][t.id];
        for(const [dx,dy,k] of [[-12,5,.68],[12,5,.65],[0,8,1]]){
          c.save();c.translate(dx,dy);c.scale(k,k);
          c.fillStyle='#52391c';c.fillRect(-9,-18,18,19);
          c.fillStyle='#fae4b0';c.fillRect(-8,-16,16,16);
          c.fillStyle='#ad8253';c.fillRect(4,-16,4,16);
          c.fillStyle='#594833';c.fillRect(-3,-7,5,7);c.fillRect(-4,-13,2,4);
          c.beginPath();c.moveTo(-12,-16);c.lineTo(0,-30);c.lineTo(12,-16);c.closePath();
          c.fillStyle=roof;c.fill();c.lineWidth=1.4;c.strokeStyle='#57371e';c.stroke();c.restore();
        }
        c.fillStyle='#483a27';c.fillRect(0,-35,2,14);
        c.fillStyle=color;c.fillRect(2,-35,10,6);
        c.restore();
      }
      if(size>=10){
        c.fillStyle='#5f513d';
        for(const [i,j] of edges)c.fillRect(i*size-1.5,j*size-1.5,3,3);
      }
    }
    c.restore();
  }
}
function syncDistrict(){
  const city=cityId>=0;
  $('#district').hidden=$('#cityBar').hidden=!city;
  $('#world').classList.toggle('city',city);
  $('#markers').hidden=city;
  $('#routes').hidden=city;
  if(city){
    const m=cityMap(),[x,y]=project(mapData.towns[cityId]);
    const size=scale*tileSpan,span=m.side*size,board=$('#district .board');
    board.style.width=board.style.height=span+'px';
    board.style.transform='translate('+(x-span/2)+'px,'+(y-span/2)+'px)';
    board.classList.toggle('mini',size<43);
    board.style.opacity=clamp((size-14)/7,.2,1);
    const wall=$('#walls'),outline=geometry(cityId,m);
    wall.style.transform=board.style.transform;
    wall.style.width=wall.style.height=span+'px';
    if(wall.dataset.key!==cityId+'-'+outline.key){
      wall.dataset.key=cityId+'-'+outline.key;
      wall.setAttribute('viewBox','0 0 '+m.side*100+' '+m.side*100);
      wall.innerHTML=drawWalls(outline);
    }
  }
}

// 顶点同时接有横墙与竖墙时设角楼。所有墙段直接从地块边界生成。
function drawWalls({edges}){
  const corners=new Map();
  const d=edges.map(([x,y,u,v])=>{
    for(const [a,b] of [[x,y],[u,v]]){
      const key=[a*100,b*100].join(',');
      corners.set(key,(corners.get(key)||0)|(x===u?1:2));
    }
    return 'M'+x*100+' '+y*100+'L'+u*100+' '+v*100;
  }).join('');
  return `<g fill="none" stroke-linecap="square">
    <path d="${d}" stroke="#3e311e88" stroke-width="21" transform="translate(3 6)"/>
    <path d="${d}" stroke="#5f4931" stroke-width="19"/>
    <path d="${d}" stroke="#a3845c" stroke-width="14"/>
    <path d="${d}" stroke="#ecdcb1" stroke-width="9"/>
    <path d="${d}" stroke="#816b49" stroke-linecap="butt" stroke-dasharray="7 13" stroke-width="10"/>
    </g>`+[...corners].filter(([,n])=>n===3).map(([pos])=>`<g transform="translate(${pos})">
    <rect x="-16" y="-12" width="32" height="34" rx="4" fill="#5b4633"/>
    <rect x="-14" y="-16" width="28" height="30" rx="3" fill="#fff0c6" stroke="#5b4633" stroke-width="3"/>
    <path fill="#9d623b" stroke="#71462a" stroke-width="2" d="M-13 0L0-14 13 0 0 11Z"/>
    <path fill="#d29b56" d="M-12 0L0-13 0 2Z"/></g>`).join('');
}

// 按世界折线与地块边缘的交点绘制近景河道与道路。小格 SVG 自身负责裁切。
const atlasLines=new Map();
function connections(id){
  const key=cityId+'-'+tileSpan;
  if(!atlasLines.has(key)){
    const center=mapData.towns[cityId],n=cityMap().side;
    const layers=Array.from({length:n*n},()=>['','']);
    const local=(v,c)=>(v-c)/tileSpan+n/2;
    for(const edge of result.network.links){
      const pts=edge.points.map(([x,y])=>[local(x,center.x),local(y,center.y)]);
      for(let j=1;j<pts.length;j++){
        const [a,b]=pts[j-1],[c,d]=pts[j];
        for(let y=Math.max(0,Math.floor(Math.min(b,d)-.5));y<Math.min(n,Math.ceil(Math.max(b,d)+.5));y++)
        for(let x=Math.max(0,Math.floor(Math.min(a,c)-.5));x<Math.min(n,Math.ceil(Math.max(a,c)+.5));x++){
          const dx=c-a,dy=d-b,u=clamp(((x+.5-a)*dx+(y+.5-b)*dy)/(dx*dx+dy*dy),0,1);
          if(Math.hypot(x+.5-a-dx*u,y+.5-b-dy*u)>1.25)continue;
          layers[y*n+x][edge.water?0:1]+='M'+(a-x)*100+' '+(b-y)*100+'L'+(c-x)*100+' '+(d-y)*100;
        }
      }
    }
    atlasLines.set(key,layers);
  }
  const [water,road]=atlasLines.get(key)[id];
  return `<g fill="none" stroke-linecap="round" opacity=".88">
    ${water?`<path d="${water}" stroke="#9fd6dc" stroke-width="76"/><path d="${water}" stroke="#589faa" stroke-width="62"/>`:''}
    ${road?`<path d="${road}" stroke="#a3814e" stroke-width="32"/><path d="${road}" stroke="#f3cf84" stroke-width="24"/>`:''}</g>`;
}
