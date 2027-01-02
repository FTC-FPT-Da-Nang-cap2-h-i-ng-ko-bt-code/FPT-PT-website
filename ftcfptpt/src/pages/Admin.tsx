import { useEffect, useRef, useState } from "react";
import { news, type Article } from "../news";
import { currentPath, siteUrl } from "../site";
import "./Desk.css";

type Dashboard = { total: number; days: {day:string;n:number}[]; pages:{page:string;n:number}[]; posts:Article[] };
type Google = { accounts: { id: {
  initialize(options: {client_id:string;callback:(r:{credential:string})=>void}):void;
  renderButton(el:HTMLElement, options:object):void;
} } };
const blank = { id:"",title:"",content:"",imageUrl:"",published:0,createdAt:0,source:"",season:"" };
const adminUrl = "https://ftc-fpt-da-nang-cap2-h-i-ng-ko-bt-code.github.io/FPT-PT-website/admin/";

export default function Admin() {
  const login=useRef<HTMLDivElement>(null);
  const [data,setData]=useState<Dashboard>();
  const [token,setToken]=useState("");
  const [draft,edit]=useState<Article|null>(currentPath().endsWith("/create") ? blank : null);
  const [message,notify]=useState("");
  const [busy,setBusy]=useState(false);
  const onPages=location.origin===new URL(adminUrl).origin;

  async function refresh(key:string) {
    try {
      const result=await news<Dashboard>("/admin",key);
      setData(result); setToken(key); notify("");
      return true;
    } catch(e) { notify((e as Error).message); return false; }
  }
  useEffect(()=>{
    if(!onPages) return;
    const script=document.createElement("script");
    script.src="https://accounts.google.com/gsi/client";
    script.onload=()=>{
      if(!login.current) return;
      const {accounts}= (window as unknown as {google:Google}).google;
      accounts.id.initialize({
        client_id:"772439733097-e67ptk5oebrjv3rhdaitt76asmcoiibh.apps.googleusercontent.com",
        callback:({credential})=>void refresh(credential)
      });
      accounts.id.renderButton(login.current,{theme:"outline",size:"large",locale:"vi"});
    };
    script.onerror=()=>notify("Không tải được đăng nhập Google. Hãy tải lại trang.");
    document.head.append(script);
    return ()=>script.remove();
  },[onPages]);

  async function save(published:boolean) {
    if(!draft || busy) return;
    if(!draft.title.trim() || !draft.content.trim()) return notify("Hãy nhập tiêu đề và nội dung.");
    setBusy(true);
    try {
      await news("/save",token,{...draft,published});
      edit(null);
      if(await refresh(token)) notify(published ? "Đã đăng bài." : "Đã lưu bản nháp.");
    } catch(e){notify((e as Error).message)}
    finally {setBusy(false)}
  }
  const max=Math.max(1,...(data?.days.map(d=>d.n) || []));
  return <main className="desk">
    <header><a href={siteUrl("/posts/")}>← Xem Posts</a>
    {data && <button onClick={()=>location.reload()}>Đăng xuất</button>}</header>
    <small>FPT ROBOTICS / ADMIN</small>
    <h1>{draft && data ? "Soạn bài" : "Quản trị website"}</h1>
    {message && <p role="status">{message}</p>}
    {!data ? <section><h2>Đăng nhập quản trị</h2>
      <p>Chỉ tài khoản Google được cấp quyền mới xem được thống kê và quản lý bài viết.</p>
      {!onPages && <a href={adminUrl}>Mở trang đăng nhập quản trị →</a>}
    </section> : null}
    <div ref={login} hidden={!!data && !message.includes("đăng nhập lại")} />
    {data && (draft ? <section>
      <label>Tiêu đề<input maxLength={180} value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/></label>
      <label>Nội dung<textarea rows={12} maxLength={25000} value={draft.content} onChange={e=>edit({...draft,content:e.target.value})}/></label>
      <label>Ảnh bìa · JPG, PNG hoặc WebP, tối đa 500 KB
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{
          const file=e.target.files?.[0]; if(!file) return;
          if(file.size>500000 || !["image/png","image/jpeg","image/webp"].includes(file.type)) return notify("Hãy chọn ảnh hợp lệ dưới 500 KB.");
          const reader=new FileReader();
          reader.onload=()=>edit(prev=>prev && {...prev,imageUrl:String(reader.result)});
          reader.readAsDataURL(file);
        }}/>
      </label>
      {draft.imageUrl && <><img src={draft.imageUrl} alt="Ảnh bìa"/><button onClick={()=>edit({...draft,imageUrl:""})}>Bỏ ảnh</button></>}
      <footer><button disabled={busy} className="primary" onClick={()=>save(true)}>{draft.published?"Cập nhật":"Đăng bài"}</button>
      <button disabled={busy} onClick={()=>save(false)}>{draft.published?"Chuyển về nháp":"Lưu nháp"}</button>
      <button disabled={busy} onClick={()=>edit(null)}>Hủy</button></footer>
    </section> : <>
      <header><h2>{data.total.toLocaleString("vi-VN")} lượt xem</h2><button onClick={()=>refresh(token)}>Làm mới</button></header>
      <div className="metrics"><section><h3>14 ngày có truy cập gần nhất · UTC+7</h3>
        {data.days.map(d=><div className="stat" key={d.day}><span>{d.day}</span><meter min="0" max={max} value={d.n}/><b>{d.n}</b></div>)}
        {!data.days.length && <p>Chưa ghi nhận lượt xem.</p>}
      </section><section><h3>Lượt xem theo trang</h3>
        {data.pages.map(p=><div className="stat" key={p.page}><span>{p.page}</span><b>{p.n}</b></div>)}
      </section></div>
      <header><h2>Bài viết</h2><button className="primary" onClick={()=>{edit(blank);notify("")}}>+ Viết bài</button></header>
      {data.posts.map(p=><div className="stat" key={p.id}><span><small>{p.published?"ĐÃ ĐĂNG":"NHÁP"}</small><br/>{p.title}</span>
        <button onClick={()=>{edit(p);notify("")}}>Sửa</button></div>)}
    </>)}
  </main>;
}
