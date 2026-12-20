function stepper(field,label,value,max,caption){
  const locked=max===1?'disabled':'';
  return `<div class="stepper" title="${label}，可输入、滚轮或点击加减">
    <small>${caption}</small>
    <button data-step="-1" aria-label="减少${label}" ${locked}>−</button>
    <input class="${field}" type="number" inputmode="numeric" aria-label="${label}" min="1" max="${max}" step="1" value="${value}" ${locked}>
    <button data-step="1" aria-label="增加${label}" ${locked}>＋</button>
  </div>`;
}

function adjust(control,amount){
  const input=control.querySelector('input');
  if(input.disabled)return;
  input.value=Math.min(+input.max,Math.max(+input.min,Math.trunc(+input.value)+amount));
  priceDeal(control.closest('.offer'));
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.step)adjust(b.closest('.stepper'),+b.dataset.step);
});
document.addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY)return;
  const control=e.target.closest('.stepper');
  if(!control||control.querySelector('input').disabled)return;
  e.preventDefault();
  adjust(control,-Math.sign(e.deltaY));
},{passive:false});
