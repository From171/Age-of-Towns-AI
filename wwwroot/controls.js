function stepper(field,label,value,max,caption){
  const locked=max===1?'disabled':'';
  return `<div class="stepper" title="${label}，可输入、滚轮或点击加减">
    <small>${caption}</small>
    <button data-step="-1" aria-label="减少${label}" ${locked}>−</button>
    <input class="${field}" type="number" inputmode="numeric" aria-label="${label}" min="1" max="${max}" step="1" value="${value}" ${locked}>
    <button data-step="1" aria-label="增加${label}" ${locked}>＋</button>
  </div>`;
}

function periodPicker(index,monthly){
  const last=result.ledger.length-1,year=Math.floor(index/12),start=year*12;
  const step=(offset,label)=>`<button data-month="${index+offset}" ${index+offset<0||index+offset>last?'disabled':''}>${label}</button>`;
  const months=Array.from({length:12},(_,i)=>{
    const row=result.ledger[start+i],short=row&&!row.supplied;
    return `<button data-month="${start+i}" aria-pressed="${start+i===index}" ${row?'':'disabled'} ${short?'class="short" title="当月有物资短缺"':''}>${i+1} 月</button>`;
  });
  return `<div class="period">
    ${stepper('yearInput','报告年份',year+1,result.years.length,'年份')}
    ${monthly?step(-1,'‹ 上月')+step(1,'下月 ›'):''}
    <button data-month="${last}" data-latest ${(monthly?selected<0:reportYear<0)?'disabled':''}>最新</button>
    ${monthly&&result.ledger.slice(start,start+12).some(r=>!r.supplied)?'<small class="down">● 物资短缺</small>':''}
    ${monthly?'<div class="months">'+months.join('')+'</div>':''}
  </div>`;
}
function showMonth(index){
  selected=index;
  reportYear=Math.floor(index/12);
  render();
}
function setYear(input){
  const year=Math.min(+input.max,Math.max(1,Math.trunc(+input.value)||+input.defaultValue));
  input.value=year;
  if(year===+input.defaultValue)return;
  const month=(selected<0?result.ledger.length-1:selected)%12;
  showMonth(Math.min((year-1)*12+month,result.ledger.length-1));
}
function adjust(control,amount){
  const input=control.querySelector('input');
  if(input.disabled)return;
  input.value=Math.min(+input.max,Math.max(+input.min,Math.trunc(+input.value)+amount));
  if(input.classList.contains('yearInput'))setYear(input);
  else priceDeal(control.closest('.offer'));
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.step)adjust(b.closest('.stepper'),+b.dataset.step);
  if(b.dataset.month!==undefined){
    if(b.dataset.latest!==undefined){selected=reportYear=-1;render()}
    else showMonth(+b.dataset.month);
  }
});
document.addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY)return;
  const control=e.target.closest('.stepper');
  if(!control||control.querySelector('input').disabled)return;
  e.preventDefault();
  adjust(control,-Math.sign(e.deltaY));
},{passive:false});
document.addEventListener('change',e=>{
  if(e.target.matches('.yearInput'))setYear(e.target);
});
document.addEventListener('keydown',e=>{
  if(e.target.matches('.yearInput')&&e.key==='Enter')e.target.blur();
});
