// 地图只绘一次，商路和城镇坐标来自与内核寻路相同的图幅。
function paintAtlas(canvas,towns,network){
  if(canvas.width===4400&&canvas.dataset.seed===String(game.seed))return;
  canvas.dataset.seed=game.seed;
  canvas.width=4400;canvas.height=2480;
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(2,2);c.translate(300,170);
  let seed=628713;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const field=Array.from({length:65536},rnd);
  function noise(x,y,s){
    const u=x/s+256,v=y/s+256,i=Math.floor(u),j=Math.floor(v);
    const h=(a,b)=>field[((a&255)<<8)+(b&255)];
    const fade=t=>t*t*(3-2*t);
    const ax=fade(u-i),ay=fade(v-j);
    return ((1-ax)*h(i,j)+ax*h(i+1,j))*(1-ay)+((1-ax)*h(i,j+1)+ax*h(i+1,j+1))*ay;
  }
  function line(pts,ink,w){
    c.beginPath();for(const p of pts)c.lineTo(...p);
    c.strokeStyle=ink;c.lineWidth=w;c.stroke();
  }
  function poly(pts,ink){
    c.beginPath();for(const p of pts)c.lineTo(...p);
    c.closePath();c.fillStyle=ink;c.fill();
  }
  function oval(x,y,w,h,col){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  }
  const river=network.links.filter(e=>e.water).flatMap(e=>e.points.slice(0,-1));
  river.push([1220,484],[1280,525],[1352,514],[1408,552],[1502,532]);
  river.unshift([-330,724],[-122,691],[53,702],[134,642],[219,660],[280,632],[332,646]);
  const coast=y=>1390+113*Math.sin(y*.007+1.2)+75*noise(11,y,84)+24*noise(30,y,29);
  const shore=Array.from({length:311},(_,i)=>[coast(i*4-170),i*4-170]);
  const ridge=(x,y)=>Math.max(0,1-Math.hypot(x-520,y-177)/135,1-Math.hypot(x-245,y-309)/116,1-Math.abs(y-(65+44*Math.sin(x/80)))/135,
      1-Math.hypot(x-137,(y-284)*.68)/133,1-Math.hypot(x-655,(y-839)*1.6)/177);
  const forest=(x,y)=>noise(x,y,108)*.6+noise(x,y,41)*.25+noise(x,y,16)*.15+
     Math.max(0,.24-Math.hypot(x-1030,y-260)/1180);
  // 低频地貌及等距细网，地形纹理与建筑使用相同的投影。
  for(let y=-170;y<1070;y+=4)for(let x=-300;x<1900;x+=4){
    const f=forest(x,y),alt=ridge(x,y);
    const d=Math.round(18*noise(x,y,17)+33*noise(x,y,165)+rnd()*7-23);
    const a=Math.min(1,Math.max(0,(f-.37)*2.3));
    const r=190-102*a+alt*22,g=186-57*a-alt*11,b=108-22*a+alt*27;
    c.fillStyle='rgb('+[r+d,g+d,b+d].map(Math.round).join(',')+')';c.fillRect(x,y,4,4);
  }
  for(let i=0;i<25000;i++){
    const x=rnd()*2160-280,y=rnd()*1220-160;
    oval(x,y,rnd()*9+1,rnd()*2+.5,rnd()<.5?'#fff1a21a':'#403a2514');
  }
  c.lineCap=c.lineJoin='round';
  const sea=c.createLinearGradient(1290,350,1700,670);
  sea.addColorStop(0,'#6eafad');sea.addColorStop(1,'#326f80');
  poly([...shore,[1910,1070],[1910,-170]],sea);
  for(let i=0;i<4500;i++){
    const y=rnd()*1230-163,x=coast(y)+rnd()*610;
    line([[x,y],[x+rnd()*9,y]],'#e5f9e94a',1);
  }
  for(const [w,col] of [[16,'#486c5660'],[10,'#dec886'],[5,'#f7e9be'],[2,'#e3f8ef']])line(shore,col,w);
  const maps=districts(),span=network.tileSpan;
  const districtAt=(x,y)=>towns.some(t=>Math.max(Math.abs(x-t.x),Math.abs(y-t.y))<=maps[t.id].side*span/2);
  for(const t of towns){
    c.save();c.translate(t.x,t.y);c.rotate(t.id%2?.24:-.24);
    for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
      const x=i*30,y=j*20;
      if(Math.hypot(i,j)>4.7 || rnd()>(t.specialty===0?.89:t.id===0?.62:.25))continue;
      c.fillStyle=['#d3ae54','#b98946','#c09857','#d2ca74','#daba65','#94a358'][Math.floor(6*rnd())];
      c.fillRect(x,y,28,18);
      for(let k=3;k<28;k+=4)line([[x+k,y+1],[x+k,y+17]],'#fff4b745',1);
      line([[x,y+18],[x+28,y+18]],'#7c6a39a6',1);
    }
    c.restore();
  }
  for(let y=-167;y<1060;y+=9)for(let x=-293;x<coast(y)-16;x+=10){
    const xx=x+rnd()*13,yy=y+rnd()*9;
    const f=forest(xx,yy),a=ridge(xx,yy);
    if(districtAt(xx,yy))continue;
    if(a>.29 && rnd()<a*.23){
      const w=12+rnd()*17,h=w*(1+a*.8);
      oval(xx,yy,w*1.24,w*.27,'#544c342c');
      const peak=[xx,yy-h];
      poly([[xx-w,yy],peak,[xx+w,yy],[xx,yy-4]],'#625f50');
      poly([[xx-w,yy],peak,[xx-2,yy-h*.38],[xx+4,yy-h*.23]],'#b0a687');
      poly([peak,[xx+w*.7,yy-h*.3],[xx+w*.36,yy-h*.42],[xx+w*.13,yy-h*.24]],'#797c70');
      if(h>25)poly([[xx-w*.48,yy-h*.52],peak,[xx+w*.43,yy-h*.57],[xx+1,yy-h*.7],[xx-4,yy-h*.59],[xx-5,yy-h*.68]],'#f0ebcf');
    }else if(rnd()<Math.max(.017,(f-.49)*2.8)){
      const h=7+12*rnd(),w=h*.43;
      oval(xx+2,yy,w*1.1,2.8,'#233b2e55');
      c.fillStyle='#574c2d';c.fillRect(xx-1,yy-4,2,6);
      poly([[xx-w,yy],[xx-h*.22,yy-h*.37],[xx-w*.74,yy-h*.3],[xx,yy-h],[xx+w*.74,yy-h*.3],[xx+h*.22,yy-h*.37],[xx+w,yy]],'#275540');
      poly([[xx-w,yy],[xx-h*.22,yy-h*.37],[xx-w*.74,yy-h*.3],[xx,yy-h],[xx,yy-2]],rnd()>.54?'#719348':'#50804d');
    }
  }
  // 镇界以内用真实地块铺设底图。未开放的山林和农地同样来自内核。
  for(const town of towns){
    const m=maps[town.id],n=m.side;
    for(const p of m.plots){
      const x=town.x+(p.id%n-n/2)*span,y=town.y+(Math.floor(p.id/n)-n/2)*span;
      c.fillStyle=p.ore?'#a39a83':p.coal?'#878775':p.trees?'#759354':p.water?'#9ab37c':['','#c7b974','#b2bc69','#cfc561'][p.soil];
      c.fillRect(x,y,span,span);
      if(p.ore||p.coal){
        poly([[x,y+7],[x+4,y+1],[x+8,y+7]],p.ore?'#706c62':'#4b5049');
        poly([[x+1,y+6],[x+4,y+1],[x+5,y+5]],p.ore?'#dfdbbf':'#8e9689');
      }else if(p.trees){
        for(let j=0;j<p.trees;j++){
          const a=x+2+j*2;
          poly([[a-2,y+7],[a,y+1+j%2],[a+2,y+7]],j%2?'#42674c':'#27583b');
        }
      }else if(p.soil>1)line([[x+1,y+7],[x+7,y+1]],'#e0d586',1);
      if(p.water)line([[x+1,y],[x+1,y+8]],'#6fa7ad',1.3);
    }
  }
  for(const [w,color] of [[37,'#47614377'],[31,'#8c8a59'],[27,'#eed695'],[23,'#49909a'],[19,'#74bec2'],[12,'#4c9eaf']])line(river,color,w*.32);
  c.setLineDash([6,14,17,20]);line(river,'#c1eae3a1',1.6);c.setLineDash([]);
  for(const e of network.links.filter(e=>!e.water)){
    for(const [w,color] of [[11,'#63543166'],[8,'#926338'],[5.5,'#efcf8a']])line(e.points,color,w*.42);
    c.setLineDash([3,7]);line(e.points,'#a57a49',.65);c.setLineDash([]);
  }
  // 河口在海岸处汇入海面。
  c.save();
  c.beginPath();for(const p of shore)c.lineTo(...p);
  c.lineTo(1910,1070);c.lineTo(1910,-170);c.closePath();c.clip();
  c.fillStyle=sea;c.fillRect(1250,478,320,115);
  for(let i=0;i<90;i++){
    const x=1300+rnd()*270,y=480+rnd()*110;
    line([[x,y],[x+9,y-1]],'#e4f9ea55',1);
  }
  c.restore();
  for(const [x,y,name,angle] of [[783,112,'北  境  山  脉',-.08],[494,490,'金  穗  平  原',-.19],[1114,353,'苍  松  林',.15],[979,701,'南  溪  谷',-.11],[1454,423,'东  海',-.04],[642,566,'河  谷  水  道',-.32]]){
    c.save();c.translate(x,y);c.rotate(angle);c.font='bold 17px SimSun,serif';c.textAlign='center';
    c.strokeStyle='#f5ebc190';c.lineWidth=3;c.strokeText(name,0,0);c.fillStyle='#3a4633db';c.fillText(name,0,0);c.restore();
  }
}
