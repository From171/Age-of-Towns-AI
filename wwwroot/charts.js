// 行情与账本共用图幅。实际测量容器，字号、边距、刻度间距均按屏幕像素计算。
const inks=['#006857','#c25116','#3255ba','#767a07','#bb2859','#693ba5','#057eab','#79472c'];
let plotsData,probe=-1,seriesPage=0,lockedLine=-1,chartStyle='line';
function choice(attr,values,value,label){
  return `<select aria-label="${label}" data-${attr}>${values.map(([k,v])=>`<option value="${k}" ${k==value?'selected':''}>${v}</option>`).join('')}</select>`;
}
function chart(lines,labels,unit){
  if(!lines.length)return '<div class="emptyPlot">请选择要查看的城镇和物资。</div>';
  const pages=Math.ceil(lines.length/8);
  seriesPage=clamp(seriesPage,0,pages-1);
  const group=lines.slice(seriesPage*8,seriesPage*8+8);
  const at=probe<0?labels.length-1:Math.min(probe,labels.length-1);
  if(lockedLine>=group.length)lockedLine=-1;
  plotsData={lines:group,labels,at,unit};
  return `<div class="dataPlot"><div class="plotHead"><strong class="chartTime">${labels[at]}</strong>
    <span>${unit}</span>${pages>1?`<button data-series="-1" ${seriesPage?'':'disabled'}>‹</button>${seriesPage+1}/${pages}<button data-series="1" ${seriesPage+1===pages?'disabled':''}>›</button>`:''}
    ${group.length>1?`<button data-split>${chartStyle==='line'?'分图显示':'合并曲线'}</button>`:''}</div>
    <div class="plotFrame" role="img" aria-label="${labels[0]} 至 ${labels.at(-1)} · ${unit}"></div>
    <input aria-label="查阅各期数值" type="range" min="0" max="${labels.length-1}" value="${at}" ${labels.length===1?'disabled':''}>
    <div class="plotKeys">${group.map((l,i)=>`<button data-line="${i}" style="--ink:${l.color}" title="点击突出显示，再次点击恢复"><i></i>${l.label} <b>${fmt(l.data[at])}</b></button>`).join('')}</div></div>`;
}
function drawPlot(){
  const frame=$('.plotFrame');
  if(!frame||!plotsData)return;
  const {lines,labels,at,unit}=plotsData,n=labels.length;
  const w=frame.clientWidth,h=frame.clientHeight;
  if(w<=0||h<=0)return;
  const low=Math.min(...lines.map(l=>Math.min(...l.data))),high=Math.max(...lines.map(l=>Math.max(...l.data)));
  const split=chartStyle==='split'&&lines.length>1&&h>95;
  const raw=(high-low||Math.max(1,Math.abs(high)*.05))/clamp(Math.floor(h/55),2,8);
  const base=10**Math.floor(Math.log10(raw)),tick=([1,2,2.5,5,10].find(v=>v*base>=raw)||10)*base;
  const step=unit==='%'?Math.max(.01,tick):Math.ceil(tick);
  const lo=Math.floor(low/step)*step-(low===high?step:0),hi=Math.ceil(high/step)*step+(low===high?step:0);
  const cols=split?Math.min(lines.length,w<610?2:w<920?3:4):1;
  const rows=split?Math.ceil(lines.length/cols):1;
  const cw=w/cols,ch=h/rows;
  const margin=16+Math.max(fmt(lo).length,fmt(hi).length)*9;
  const direct=!split&&w>600&&h>lines.length*20+30;
  const left=split?9:margin,right=cw-(direct?Math.max(...lines.map(l=>l.label.length*14+fmt(l.data.at(-1)).length*9))+43:split?9:12);
  const top=split?Math.min(27,ch*.55):Math.min(15,h*.2),bottom=ch-(split?5:Math.min(29,h*.24));
  const x=i=>n===1?(left+right)/2:left+(right-left)*i/(n-1);
  const y=v=>bottom-(bottom-top)*(v-lo)/(hi-lo);
  plotsData.axis={x,y,left,right,cw,cols,split};
  const slider=$('.dataPlot input');
  slider.style.marginLeft=(left-6)+'px';
  slider.style.width=(split?w-left*2+12:right-left+12)+'px';
  const axis=()=>{
    const ticks=Math.round((hi-lo)/step),count=Math.min(n,Math.max(2,Math.floor((right-left)/115)));
    return Array.from({length:ticks+1},(_,j)=>{
      const value=lo+step*j;
      return `<path d="M${left} ${y(value)}H${right}" stroke="${Math.abs(value)<1e-9?'#958b75':'#d8dbcf'}"/><text text-anchor="end" x="${left-9}" y="${y(value)+4}">${fmt(value)}</text>`;
    }).join('')+Array.from({length:count},(_,k)=>{
      const j=Math.round(k*(n-1)/Math.max(1,count-1));
      return `<text x="${x(j)}" y="${bottom+21}" text-anchor="${count===1?'middle':k===0?'start':k===count-1?'end':'middle'}">${labels[j].replace(/[ 第·]/g,'')}</text>`;
    }).join('');
  };
  const ends=lines.map((l,i)=>({i,v:y(l.data.at(-1))})).sort((a,b)=>a.v-b.v);
  let last=top-20;
  for(const p of ends){p.label=last=Math.max(last+20,p.v)}
  last=bottom+20;
  for(const p of ends.reverse()){p.label=last=Math.min(last-20,p.label)}
  frame.innerHTML=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    ${split?'':axis()}
    ${lines.map((l,i)=>{
      const end=ends.find(p=>p.i===i);
      const pts=l.data.map((v,k)=>x(k).toFixed(2)+','+y(v).toFixed(2)).join(' ');
      return `<g data-track="${i}" transform="translate(${split?i%cols*cw:0} ${split?Math.floor(i/cols)*ch:0})">
        ${split?`<rect x="3" y="2" rx="5" width="${cw-6}" height="${Math.max(1,ch-4)}" fill="#f2f2e9"/><text class="direct" style="fill:${l.color}" x="9" y="17">${l.label}</text><text class="splitValue" style="fill:${l.color}" x="${cw-9}" y="17" text-anchor="end">${fmt(l.data[at])}</text>`:''}
        <polyline points="${pts}" stroke="${l.color}" stroke-linejoin="round" stroke-width="${split?1.8:w>1200?3.2:2.5}" fill="none"/>
        ${!split&&n<=24?l.data.map((v,k)=>`<circle cx="${x(k)}" cy="${y(v)}" r="2.4" fill="${l.color}"/>`).join(''):''}
        ${direct?`<path d="M${x(n-1)} ${end.v}L${right+13} ${end.label}h7" fill="none" stroke="${l.color}"/><text class="direct" x="${right+24}" y="${end.label+4}" style="fill:${l.color}">${l.label} ${fmt(l.data.at(-1))}</text>`:''}
        <circle class="reading" cx="${x(at)}" cy="${y(l.data[at])}" r="${split?3:4.5}" fill="${l.color}" stroke="white" stroke-width="1.5"/></g>`;
    }).join('')}
    ${split?'':`<line class="guide" x1="${x(at)}" x2="${x(at)}" y1="${top}" y2="${bottom}" stroke="#505e55" stroke-dasharray="3 4"/>`}</svg>`;
  emphasize(lockedLine);
}
function emphasize(index){
  document.querySelectorAll('[data-track]').forEach((el,i)=>el.style.opacity=index<0||i===index?1:.14);
  document.querySelectorAll('[data-line]').forEach((el,i)=>el.setAttribute('aria-pressed',i===index));
}
function inspectPlot(i){
  const {lines,labels,axis}=plotsData;if(!axis)return;
  i=clamp(i,0,labels.length-1);
  plotsData.at=i;probe=i===labels.length-1?-1:i;
  $('.dataPlot input').value=i;
  $('.chartTime').textContent=labels[i];
  for(const attr of ['x1','x2'])$('.guide')?.setAttribute(attr,axis.x(i));
  const keys=document.querySelectorAll('.plotKeys b');
  document.querySelectorAll('.splitValue').forEach((el,j)=>el.textContent=fmt(lines[j].data[i]));
  document.querySelectorAll('.reading').forEach((dot,j)=>{
    dot.setAttribute('cx',axis.x(i));dot.setAttribute('cy',axis.y(lines[j].data[i]));
    keys[j].textContent=fmt(lines[j].data[i]);
  });
}
document.addEventListener('pointermove',e=>{
  const frame=e.target.closest('.plotFrame');
  if(!frame||!plotsData?.axis)return;
  const {left,right,cw}=plotsData.axis;
  const px=(e.clientX-frame.getBoundingClientRect().left)%cw;
  inspectPlot(Math.round((px-left)/(right-left)*(plotsData.labels.length-1)));
});
document.addEventListener('input',e=>{
  if(e.target.matches('.dataPlot input'))inspectPlot(+e.target.value);
});
for(const type of ['pointerover','pointerout','focusin','focusout'])document.addEventListener(type,e=>{
  const row=e.target.closest('[data-line]');if(!row||row.contains(e.relatedTarget))return;
  emphasize(type==='pointerover'||type==='focusin'?+row.dataset.line:lockedLine);
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;if(!d)return;
  if(d.line!==undefined){lockedLine=lockedLine===+d.line?-1:+d.line;emphasize(lockedLine);return}
  if(d.split!==undefined){chartStyle=chartStyle==='line'?'split':'line';render(true);return}
  if(d.series){seriesPage+=+d.series;lockedLine=-1;render(true);return}
  if(d.tradeview||d.page||d.report){probe=lockedLine=-1;seriesPage=0}
});
const quote={towns:[0,1,2,3,4,5,6],items:[0],kind:'ask',span:12,unit:'gold'};
function setPriceSource(i,id){
  quote.items=[i];quote.towns=id?[id]:[1,2,3,4,5,6];probe=lockedLine=-1;openTrade('prices');
}
function priceComparison(r){
  const rows=(result.preview?[...result.ledger,r]:result.ledger).slice(-quote.span);
  const towns=r.world.towns;
  const chips=(key,label,values)=>`<div class="quoteSet"><b>${label}</b><button data-all="${key}">全选</button><button data-clear-quote="${key}">清空</button>
    <div class="chips">${values.map((v,k)=>`<button data-filter="${key}" data-id="${k}" aria-pressed="${quote[key].includes(k)}">${v}</button>`).join('')}</div></div>`;
  const lines=quote.towns.flatMap(id=>quote.items.map(i=>{
    const raw=rows.map(row=>row.world.towns[id][quote.kind][i]);
    const data=quote.unit==='gold'?raw:raw.map(p=>(p/raw[0]-1)*100);
    return {label:(quote.towns.length===1?'':towns[id].name)+(quote.items.length===1?quote.towns.length===1?names[i]:'':(quote.towns.length===1?'':' · ')+names[i]),data,color:inks[quote.items.length===1?id:i]};
  }));
  if(quote.towns.length>1&&quote.items.length>1)lines.forEach((l,i)=>l.color=inks[i%8]);
  return `<section class="card pricesPanel"><div class="plotHead"><h2>${quote.items.length===1?names[quote.items[0]]:quote.towns.length===1?towns[quote.towns[0]].name:'七镇'}行情</h2>
    ${choice('chart="kind"',[['ask','卖方要价'],['bid','收购出价'],['prices','本地估价']],quote.kind,'口径')}
    ${choice('chart="span"',[[6,'半年'],[12,'一年'],[36,'三年'],[120,'十年'],[0,'全部']],quote.span,'区间')}
    ${choice('chart="unit"',[['gold','单价'],['change','涨跌幅']],quote.unit,'显示')}</div>
    <div class="quoteBody"><div class="quoteFilters">
    ${chips('towns','城镇',towns.map(t=>t.name))}${chips('items','物资',names.slice(0,8))}
    <div class="chips"><button data-preset="one">当前商品</button><button data-preset="town">本镇全品类</button><button data-preset="save">保存自选</button><button data-preset="load">恢复自选</button></div></div>
    ${chart(lines,rows.map(row=>date(row.month)),quote.unit==='gold'?'金 / 单位':'%')}</div>
    <small>月初报价不含运费。涨跌幅相对区间首月。点击图例可单独突出曲线，右端标注为末期值。</small></section>`;
}
document.addEventListener('change',e=>{
  const key=e.target.dataset.chart;if(!key)return;
  quote[key]=key==='span'?+e.target.value:e.target.value;probe=lockedLine=-1;render();
});
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||(!d.filter&&!d.clearQuote&&!d.all&&!d.preset))return;
  seriesPage=0;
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
  probe=lockedLine=-1;render();
});
