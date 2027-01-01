'use strict';
window.createDuels=function(account,play){
  const $=id=>document.getElementById(id), dialog=$('duelDialog');
  let socket=null,heartbeat,playing=false;
  const msg=t=>$('duelMsg').textContent=t;
  function controls(){
    const logged=!!account.token();
    $('duelLogin').hidden=logged;
    $('duelActions').hidden=!logged||!!socket;
    $('duelCancel').hidden=!socket;
    $('duelRefresh').disabled=!logged||!!socket;
  }
  async function refresh(){
    await account.ready();
    controls();
    if(!account.token()){
      $('duelRows').replaceChildren();$('duelMe').textContent='Đăng nhập Google để đấu Elo.';return;
    }
    try{
      const {results,me}=await account.elo();
      $('duelMe').textContent=(me.place?'#'+me.place+' · ':'')+me.elo+' Elo · '+me.wins+' thắng · '+me.draws+' hòa · '+(me.games-me.wins-me.draws)+' thua';
      $('duelRows').replaceChildren(...results.map(p=>{
        const row=document.createElement('tr');
        if(p.mine)row.className='mine';
        for(const v of ['#'+p.place,p.name,p.elo,p.games])row.insertCell().textContent=v;
        return row;
      }));
    }catch(e){msg(e.message);controls()}
  }
  function disconnect(){
    clearInterval(heartbeat);
    const old=socket;socket=null;playing=false;
    if(old){if(old.readyState===1)old.send('{"leave":true}');old.close()}
    controls();
  }
  function open(){
    msg('Ghép ngẫu nhiên hoặc tạo phòng riêng để đấu với bạn.');
    dialog.showModal();refresh();
  }
  async function find(action){
    await account.ready();
    if(!dialog.open)return;
    if(socket||!account.token())return;
    const code=$('duelCode').value.trim();
    if(action==='join'&&!/^\d{6}$/.test(code))return msg('Nhập mã Elo gồm 6 chữ số.');
    const ws=socket=new WebSocket(window.rankConfig.api.replace(/^http/,'ws')+'/duel');
    controls();msg('Đang kết nối…');
    const send=data=>{if(ws.readyState===1)ws.send(JSON.stringify(data))};
    let receive;
    ws.onopen=()=>{
      if(socket!==ws)return;
      send({action,code,token:account.token()});
      heartbeat=setInterval(()=>send({ping:true}),5000);
    };
    ws.onmessage=e=>{
      if(socket!==ws)return;
      const data=JSON.parse(e.data);
      if(data.error){msg(data.error);disconnect();refresh();return}
      if(data.code)msg('Mã Elo  •  '+data.code+'  ·  Chờ đối thủ vào phòng');
      if(data.waiting)msg('Đang tìm đối thủ ngẫu nhiên…');
      if(data.match){
        playing=true;dialog.close();
        receive=play(data,send,disconnect);
      }else if(data.ended){
        disconnect();receive?.(data);
      }else if(!data.pong)receive?.(data);
    };
    ws.onclose=()=>{
      if(socket!==ws)return;
      disconnect();
      if(receive)receive({ended:true,reason:'lost'});
      else msg('Mất kết nối. Hãy thử lại.');
    };
  }
  $('duelOpen').onclick=open;
  $('duelLogin').onclick=()=>{dialog.close();account.open(open)};
  $('duelRefresh').onclick=refresh;
  $('duelClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(!playing)disconnect()};
  $('duelCancel').onclick=()=>{disconnect();msg('Đã hủy chờ.')};
  for(const b of dialog.querySelectorAll('[data-duel]'))b.onclick=()=>find(b.dataset.duel);
  return {open};
};
