'use strict';
window.createRanking = function(play) {
  const $=id=>document.getElementById(id);
  const {api,clientId}=window.rankConfig;
  const dialog=$('ranking'), notice=$('rankNotice');
  let session=null, active=null, pending=null, busy=false, loading=false;
  const status=text=>{notice.textContent=text};
  const summary=text=>{$('rankStatus').textContent=text};
  function display(){
    $('rankPlayer').textContent=session?.name || 'Chưa đăng nhập';
    $('rankLogin').hidden=!!session;
    $('rememberBox').hidden=!!session;
    if(session?.remembered)$('rankPlayer').textContent+=' · Đã ghi nhớ';
    $('rankLogout').hidden=!session||busy;
    $('rankStart').disabled=!session||busy||!!pending;
    $('rankRefresh').disabled=!session||busy;
    $('rankRetry').hidden=!pending||busy;
    $('rankOpen').textContent=session?'Xếp hạng · '+session.name:'Ranking đơn';
  }
  let restoring=null;
  async function ready(){
    if(session && session.expires>Date.now())return;
    if(restoring)return restoring;
    if(!api)return;
    restoring=post('restore').then(saved=>{
      session=saved.token?saved:null;
    }).catch(()=>{session=null}).finally(()=>{restoring=null;display()});
    return restoring;
  }
  async function post(path,data={}){
    if(session?.remembered && session.expires<=Date.now() && !['restore','login','logout'].includes(path))await ready();
    const account=session;
    const headers={'Content-Type':'application/json'};
    if(session)headers.Authorization='Bearer '+session.token;
    let response;
    try{response=await fetch(api+'/'+path,{method:'POST',credentials:'include',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)})}
    catch{throw Error('Không kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.')}
    const result=await response.json();
    if(!response.ok){
      if(response.status===401 && account===session){session=null;display();if(dialog.open)loadGoogle()}
      if(response.status===410||result.message?.includes('thay thế'))pending=null;
      throw Error(result.message||'Không tải được dữ liệu.');
    }
    return result;
  }
  async function board(){
    if(!session)return;
    await ready();
    if(!session){if(dialog.open)loadGoogle();return}
    const account=session;
    const {results,me}=await post('board');
    if(session!==account)return;
    $('rankMine').textContent=me?'Hạng #'+me.place+'  ·  '+me.best+' điểm  ·  '+me.games+' trận':'Hoàn thành trận đầu tiên để có thứ hạng.';
    $('rankRows').replaceChildren(...results.map(entry=>{
      const row=document.createElement('tr');
      if(entry.mine)row.className='mine';
      for(const value of ['#'+entry.place,entry.name,entry.best,entry.games])row.insertCell().textContent=value;
      return row;
    }));
    status(pending?'Có kết quả chưa gửi. Nhấn Gửi lại.':results.length?'':'Chưa có kết quả nào.');
  }
  async function submit(){
    if(!pending||busy||!session)return;
    busy=true;display();summary('Đang gửi điểm…');
    try{
      const result=await post('finish',pending);
      pending=null;
      summary('Đã ghi '+result.points+' điểm · Hạng #'+result.place+' · Kỷ lục '+result.best);
      if(dialog.open)await board();
    }catch(e){summary(e.message);status(e.message)}
    finally{busy=false;display()}
  }
  let afterLogin=null;
  async function login(response){
    try{
      const remember=$('rememberAccount').checked;
      session=await post('login',{credential:response.credential,remember});
      if(remember){
        let saved=false;
        try{saved=(await post('restore')).token===session.token}catch{}
        if(!saved){
          session.remembered=false;
          display();status('Đã đăng nhập phiên này. Trình duyệt không lưu được cookie ghi nhớ. Đóng bảng để tiếp tục chơi.');
          return;
        }
      }
      display();
      if(afterLogin && dialog.open){
        const resume=afterLogin;afterLogin=null;dialog.close();resume();return;
      }
      await board();
    }catch(e){status(e.message)}
  }
  function loadGoogle(){
    if(!api||!clientId){status('Chưa cấu hình Google và máy chủ xếp hạng. Bạn vẫn có thể chơi Đấu thử 2 phút.');return}
    if(loading)return;
    loading=true;status('Đang kết nối Google…');
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=()=>{
      google.accounts.id.initialize({client_id:clientId,callback:login,auto_select:false});
      google.accounts.id.renderButton($('rankLogin'),{theme:'outline',size:'large',locale:'vi'});
      status('');
    };
    script.onerror=()=>{loading=false;status('Không tải được Google. Đóng và mở lại để thử lại.')};
    document.head.append(script);
  }
  async function open(resume){
    afterLogin=typeof resume==="function"?resume:null;
    if(!dialog.open)dialog.showModal();
    status('Đang kiểm tra phiên…');await ready();
    if(!dialog.open)return;
    display();status('');
    if(!session)loadGoogle();else board().catch(e=>status(e.message));
  }
  async function start(){
    if(busy||pending||!session){open();return}
    busy=true;display();status('Đang tạo trận…');
    try{
      active=await post('start');
      if(!dialog.open)return;
      dialog.close();play();
    }catch(e){status(e.message)}
    finally{busy=false;display()}
  }
  $('rankOpen').onclick=$('rankView').onclick=open;
  $('rankClose').onclick=()=>dialog.close();
  $('rankStart').onclick=start;
  $('rankRefresh').onclick=()=>board().catch(e=>status(e.message));
  $('rankRetry').onclick=submit;
  $('rankLogout').onclick=async()=>{
    if(pending&&!confirm('Đăng xuất sẽ bỏ kết quả chưa gửi. Tiếp tục?'))return;
    busy=true;display();
    try{await post('logout')}catch{
      busy=false;display();status('Chưa đăng xuất được. Kiểm tra mạng và thử lại.');return;
    }
    $('rememberAccount').checked=false;
    session=pending=null;
    window.google?.accounts.id.disableAutoSelect();
    $('rankRows').replaceChildren();$('rankMine').textContent='';
    busy=false;display();loadGoogle();status('Đã đăng xuất.');
  };
  ready();
  return {open,ready,token:()=>session?.token,elo:()=>post("elo"),finish(stats){
    if(!active)return;
    pending={id:active.id,tips:stats.tips,balls:stats.cell,garden:stats.garden,flower:stats.flower,bottom:stats.bottom,park:Number(!!stats.park)};
    active=null;submit();
  }};
};
