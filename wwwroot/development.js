// 只使用本月预演或已结算的报表，不在前端重算经济。
function migrationPanel(r){
  const d=r.development;
  const rows=result.ledger.slice(Math.max(0,r.month-11),r.month).concat(r);
  const count=rows.reduce((n,x)=>n+x.development.arrivals,0);
  const peak=Math.max(1,...rows.map(x=>x.development.arrivals));
  return `<section class="card growth">${title('people','人口与迁入',`<span>${date(r.month)} · ${r===result.preview?'预计':'实绩'}</span>`)}
    <div class="migration"><div><small>本月迁入</small><b>+${fmt(d.arrivals)} 人</b>
    <small>成年 ${d.adults} · 儿童 ${d.children}</small></div>
    <div><small>近 ${rows.length} 个月共 ${fmt(count)} 人</small>
    <div class="sparkbars">${rows.map(x=>`<i style="height:${Math.max(4,x.development.arrivals*100/peak)}%" title="${date(x.month)} 迁入 ${x.development.arrivals} 人"></i>`).join('')}</div></div></div>
    <div class="terrain"><span>吸引力 <b>${d.appeal} / 100</b></span><span>净空岗 <b>${d.vacancies}</b></span>
    <span>购买力指数 <b>${d.purchasingPower}</b></span></div>
    <p>当前限制　<strong>${d.constraint}</strong>　·　${d.vacancies?'可用住房 '+fmt(Math.max(0,r.well.capacity-r.after.total))+' 人':'增建产业可吸引新家庭'}<br>
    出生 +${r.changes.born}　死亡 −${r.changes.natural+r.hungerDeaths}　净增长 ${delta(r.after.total-r.before.total)}</p>
    <details><summary>迁入条件与消费</summary><p>外地家庭在月末迁入，下个月开始消费和求职。净空岗已扣除本镇待业人口。住房、工作、口粮储备与财政须能支撑新家庭。居民税后收入相对生活成本越高，吸引力越强。出口、医疗、教育和驿道也能提升吸引力。下月衣物与器皿需求增加 ${d.comfort}%。</p></details></section>`;
}

function regionalPanel(map,id){
  const {region:r,resources:v}=map,t=mapData.towns[id];
  const stocks=[['铁矿',v.iron,v.ironMax,1],['煤层',v.coal,v.coalMax,6],['森林',v.timber,v.timberMax,2]];
  return `<section class="card geology">${title('map',r.name,`<span>${t.name} · ${map.side} × ${map.side}</span>`)}
    <p>${r.feature}。本月迁入 ${t.arrivals} 人，吸引力 ${t.appeal}。</p>
    ${stocks.map(([label,left,total,k])=>{
      const sites=map.plots.filter(p=>p.yield[k]>0);
      const changed=t.output[k]-(k===2?v.regrowth:0);
      const life=changed>0?Math.ceil(left/changed):null;
      return `<div class="deposit"><div>${art(k)} <b>${label}</b>　${sites.length} 格 · 已开放 ${sites.filter(p=>p.unlock<=map.peak).length} 格</div>
        ${total?`<div class="meter"><i style="width:${left/total*100}%"></i></div>
        <small>月末余 ${fmt(left)} / ${fmt(total)}　·　本月采出 ${fmt(t.output[k])}${k===2?'　再生 '+fmt(v.regrowth):''}</small>
        ${life!=null&&life<120?`<p class="down">按本月净消耗约可用 ${life} 个月，建议安排进口。</p>`:''}`:'<small>本地无矿源，需从外镇采购</small>'}
        ${!id&&result.preview?`<button data-source="${k}">查看货源 ›</button>`:''}</div>`;
    }).join('')}
    <p>全镇共享矿藏和林木。品位影响产能，采出量逐月扣减。煤、铁不可再生，林木可轮育。</p></section>`;
}
function projectHistory(r,id){
  if(cityId!==0)return '';
  const finished=[...result.ledger,...(result.preview?[r]:[])].findLast(row=>row.land.finished.some(j=>j.plot===id));
  if(!finished)return '';
  const prev=result.ledger[finished.month-1],b=finished.land.finished.find(j=>j.plot===id),k=b.kind;
  if(!prev)return '';
  return `<div class="work-note">${date(finished.month)} · ${actionName(b)}<p>完工当月较上月${k>=0&&k<8?'　'+names[k]+'实产 '+sign(finished.sectors[k].production-prev.sectors[k].production):''}
     　税收 ${sign(finished.account.money.tax-prev.account.money.tax)} 金　迁入 ${sign(finished.development.arrivals-prev.development.arrivals)} 人。含同期其他变化。</p></div>`;
}

async function forecast(decision){
  if(!result?.preview||busy)return;
  const {build,law}=decision;
  const name=build?(build.kind<0?'拆除':result.map.plans[build.kind].name)+' · '+coord(build.plot):result.rules[law].name;
  const original=game;
  modal(name+' · 决策对照','<p>正在用同一月初状态分别推演两种方案…</p>');
  const host=$('#dialog').firstElementChild;
  try{
    const response=await fetch('/forecast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({game,...decision})});
    const f=await response.json();
    if(!response.ok)throw Error(typeof f==='string'?f:'暂时无法试算');
    if(original!==game||host!==$('#dialog').firstElementChild||!$('dialog').open)return;
    const span=f.months-f.delay;
    const k=build?.kind;
    const product=k>=0&&k<8?k:f.output.reduce((best,v,i)=>Math.abs(v)>Math.abs(f.output[best])?i:best,0);
    const warning=k>=0&&k<8&&f.output[k]<=0?'新增产能没有带来净增产量。请检查库存、订单、原料和工人。':'';
    modal(name+' · 决策对照',`<p>相对于维持当前决定，推演 ${f.months} 个月。两组都履行现有合同，后续不追加操作。${f.delay?'排队及施工共 '+f.delay+' 个月。':''}</p>
      ${stats([[build?'完工后岗位':'生效月幸福度',build?sign(f.jobs):sign(f.happiness),build?'住房容量 '+sign(f.capacity):'期末失业 '+sign(f.unemployed)],
       [names[product]+'月均实产',sign(f.output[product]/span)+' '+units[product],'生效后 '+span+' 个月'],
       ['月均税收',sign(f.tax/span)+' 金','生效后 '+span+' 个月'],['期末镇库',sign(f.net)+' 金','已含建设与维护'],
       ['累计迁入',sign(f.arrivals)+' 人','出生 '+sign(f.born)+' 人'],['期末人口',sign(f.population)+' 人','失业 '+sign(f.unemployed)+' 人']])}
      ${f.cost?`<p>开工费 ${fmt(f.cost)} 金　·　${f.payback?'第 '+f.payback+' 个月镇库首次追平':'观察期内镇库尚未追平'}</p>`:''}
      ${warning?`<p class="down">${warning}</p>`:''}${f.shortage?'<p class="down">方案期末仍有居民物资短缺。</p>':''}
      <p>各业月均产量变化　${f.output.map((n,i)=>names[i]+' '+sign(n/span)).join('　')}</p>
      <button class="primary" data-apply-impact>确认${build?(k<0?'拆除':'开工'):'施行'}</button>　<button data-action="close">返回</button>`);
    $('[data-apply-impact]').onclick=()=>{
      $('dialog').close();
      if(game!==original)return;
      if(build)submit({builds:[...(game.draft.builds||[]),build]},name+' 已排期');
      else submit({acts:[...game.draft.acts,law]},name+' 已调整');
    };
  }catch(e){if(host===$('#dialog').firstElementChild)$('#dialog p').textContent=e.message}
}
document.addEventListener('click',e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||!result||busy)return;
  if(d.source!==undefined&&game.watch){setPriceSource(+d.source,+d.origin);return}
  if(d.source!==undefined){tradeItem=+d.source;tradeDir='buy';tradePartner=+d.origin||mapData.towns.slice(1).sort((a,b)=>b.supply[tradeItem]-a.supply[tradeItem])[0].id;openTrade('orders')}
  if(d.predict!==undefined)forecast({build:{plot:chosenPlot,kind:+d.predict}});
  if(d.assess!==undefined)forecast({law:+d.assess});
});
