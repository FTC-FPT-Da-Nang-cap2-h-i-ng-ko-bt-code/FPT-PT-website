'use strict';
window.createBindings = function(rows, clear, changed) {
  const byId = id => document.getElementById(id);
  const dialog = byId('bindings'), grid = byId('bindGrid'), hint = byId('bindHint');
  const groups = [
    ['KeyW','KeyA','KeyS','KeyD'], ['KeyQ','KeyE'], ['KeyF'], ['Space'],
    ['KeyR'], ['KeyT'], ['KeyG'], ['KeyX'], ['KeyV'], ['ShiftLeft'],
    ['ArrowLeft','ArrowRight'], ['ArrowUp','ArrowDown'], ['KeyC'], ['KeyP']
  ];
  const names = ['Tiến','Sang trái','Lùi','Sang phải','Xoay trái','Xoay phải','Hút bóng','Bắn','Quay bánh bắn','Tự ngắm','Nhả bóng','Nâng / hạ đầu hút','Đổi hệ lái','Đi chậm','Mâm trái','Mâm phải','Tăng tốc bắn','Giảm tốc bắn','Góc nhìn','Tạm dừng'];
  const actions = groups.flat(), store = 'ftc23321.bindings.v1';
  const normalize = code => code === 'ShiftRight' ? 'ShiftLeft' : code;
  const label = code => ({Space:'Space',ShiftLeft:'Shift',ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→'}[code] || code.replace(/^(Key|Digit)/,''));
  const valid = code => /^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Arrow(Up|Down|Left|Right)|Space|ShiftLeft|Enter|Comma|Period|Slash|Minus|Equal|BracketLeft|BracketRight)$/.test(code);
  let keys = actions.slice(), draft, target = -1;
  try {
    const saved = JSON.parse(localStorage.getItem(store));
    if (Array.isArray(saved) && saved.length === actions.length && new Set(saved).size === actions.length && saved.every(valid)) keys = saved;
  } catch {}
  const describe = i => groups[i].map(k => label(keys[actions.indexOf(k)])).join(' ');
  function refresh(){
    byId('kb').replaceChildren(...rows.map(([name,pad],i)=>{
      const row=document.createElement('tr');
      for(const t of [name,pad,describe(i)])row.insertCell().textContent=t;
      return row;
    }));
  }
  const buttons = names.map((name,i)=>{
    const btn=document.createElement('button');
    btn.type='button'; btn.append(name,document.createElement('kbd'));
    btn.onclick=()=>{target=i;render('Nhấn phím mới cho “'+name+'”. Esc để hủy chọn.')};
    grid.append(btn); return btn;
  });
  function render(message){
    buttons.forEach((b,i)=>{
      b.setAttribute('aria-pressed',String(i===target));
      b.lastChild.textContent=i===target?'…':label(draft[i]);
    });
    hint.textContent=message;
  }
  for(const btn of document.querySelectorAll('[data-bindings]')) btn.onclick=()=>{
    clear();draft=keys.slice();target=-1;
    render('Chọn thao tác rồi nhấn phím mới. Esc luôn dùng để tạm dừng.');
    dialog.showModal();
  };
  dialog.onclose=clear;
  byId('bindCancel').onclick=()=>dialog.close();
  byId('bindReset').onclick=()=>{target=-1;draft=actions.slice();render('Đã đặt lại. Nhấn Lưu để áp dụng.')};
  byId('bindSave').onclick=()=>{
    try {localStorage.setItem(store,JSON.stringify(draft))}
    catch {hint.textContent='Không thể lưu. Hãy cho phép trang sử dụng bộ nhớ trình duyệt.';return}
    keys=draft.slice();refresh();dialog.close();changed();
  };
  dialog.addEventListener('keydown',e=>{
    if(target<0 || e.code==='Tab')return;
    e.preventDefault(); e.stopPropagation();
    if(e.repeat)return;
    const code=normalize(e.code);
    if(code==='Escape'){target=-1;render('Đã hủy chọn.');return}
    if(!valid(code)||e.altKey||e.metaKey||e.ctrlKey){hint.textContent='Chọn một phím chữ, số, mũi tên, Shift hoặc Space.';return}
    const other=draft.indexOf(code);
    if(other>=0 && other!==target){hint.textContent=label(code)+' đang dùng cho “'+names[other]+'”. Chọn phím khác.';return}
    draft[target]=code;target=-1;render('Nhấn Lưu để áp dụng thay đổi.');
  });
  refresh();
  return {describe,resolve(code){return code==='Escape'?code:actions[keys.indexOf(normalize(code))]}};
};
