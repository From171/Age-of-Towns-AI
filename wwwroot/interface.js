// 侧栏随时间更新，保留输入、选中月份、滚动位置。原生下拉框操作期间不替换控件。
let draftRate=null,pressingPanel=false;
document.addEventListener('pointerdown',e=>pressingPanel=!!e.target.closest('#panels'));
for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>pressingPanel=false);
function deferPanel(){
  if(pressingPanel)return true;
  if(page==='market'&&tradeView==='prices'&&quote.towns.length*quote.items.length>12&&result.ledger.length%3!==0)return true;
  if(page==='book'&&((reportType==='month'&&selected>=0)||(reportType==='year'&&reportYear>=0&&reportYear<result.years.length-1)))return true;
  if(page==='market'&&tradeView==='history'&&tradeMonth===-2)return result.ledger.length%6!==0;
  return document.activeElement?.matches('#panels .yearInput')|| (CSS.supports('selector(select:open)')&&document.activeElement?.matches('#panels select:open'));
}
function refreshPanel(panel,html,tick){
  const scroll=$('#scrollPane'),offset=scroll.scrollTop;
  const details=[...panel.querySelectorAll('details')].map(d=>d.open);
  const offsets=[...panel.querySelectorAll('.scroll,.ages')].map(el=>[el.scrollLeft,el.scrollTop]);
  const active=document.activeElement;
  const qty=panel.querySelector('.qty'),term=panel.querySelector('.term');
  const saved=qty?.value;
  const tmpl=document.createElement('template');
  tmpl.innerHTML=html;
  const next=tmpl.content;
  if(tick){
    for(const selector of ['.qty','.term']){
      const old=panel.querySelector(selector),field=next.querySelector(selector);
      if(!old||!field)continue;
      if(selector==='.qty')field.value=saved;
      if(selector==='.term'){
        if(field.querySelector('option[value="'+term.value+'"]'))field.value=term.value;
        else if(+term.value>1){field.selectedIndex=-1;toast('剩余月份不足，请重新选择期限')}
      }
    }
  }
  panel.replaceChildren(next);
  if(tick){
    panel.querySelectorAll('details').forEach((d,i)=>d.open=!!details[i]);
    panel.querySelectorAll('.scroll,.ages').forEach((el,i)=>{if(offsets[i])el.scrollTo(...offsets[i])});
    if(active===qty)panel.querySelector('.qty')?.focus({preventScroll:true});
    scroll.scrollTop=offset;
  }
}
function clearViews(){
  resetSelection();draftRate=null;selected=reportYear=populationMonth=-1;tradeMonth=-1;
  page='world';cityId=-1;focusTown=0;routesOn=false;shownMap=null;resetMap();
}
function modeMenu(){
  const entry=(watch,label,copy)=>{
    const old=savedGame(watch);
    return `<button data-mode="${watch?'watch':'player'}" class="modeChoice">
      <b>${icon(watch?'map':'town')} ${label}</b><span>${copy}</span>
      <strong>${old?.history?.length?'继续 · '+(old.history.length>=result.limit?'本局结束':date(old.history.length)):'开始新局'}　›</strong></button>`;
  };
  modal('七镇河谷 · 选择模式',`<p>两种模式各自保存进度，可从顶部随时切换。</p>
    <div class="modeGrid">${entry(false,'玩家经营','经营河谷镇，规划建设、调整政策，与六座自治镇贸易。')}
    ${entry(true,'看海','七镇全部交给 AI。自由移动视角，查看商路、物价与地区排名。')}</div>
    <p>空格 播放 / 暂停　·　1–4 变速　·　F 聚焦　·　? 玩法指南</p>`);
}
document.addEventListener('click',e=>{
  const mode=e.target.closest('[data-mode]')?.dataset.mode;
  if(!mode||busy)return;
  const watch=mode==='watch';
  if(watch===game.watch){$('dialog').close();return}
  resumeOnClose=false;$('dialog').close();
  clearViews();commit(savedGame(watch)||fresh(watch),watch?'看海 · 七镇自主经营':'经营 · 河谷镇');
});
document.addEventListener('keydown',e=>{
  if(!result||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||
      $('dialog').open||e.target.closest('input,textarea,select,[contenteditable]'))return;
  const commands={Space:'#play',Period:'#step',KeyF:'#focus',KeyB:'nav [data-page=land]',
    KeyT:'nav [data-page=market]',KeyR:'nav [data-page=book]',KeyM:'[data-view=realm]',
    Slash:'[data-action=help]',Digit1:'[data-speed="1"]',Digit2:'[data-speed="2"]',Digit3:'[data-speed="4"]',Digit4:'[data-speed="8"]'};
  const selector=commands[e.code];if(!selector)return;
  e.preventDefault();
  if(e.repeat)return;
  const target=$(selector);
  if(target&&!target.hidden)target.click();
});
