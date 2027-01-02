import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import worker,{News} from "./worker.js";

const origin="https://example.org";
const env={ORIGINS:origin};
const request=(path,body)=>new Request(origin+path,{
  method:body?"POST":"GET",headers:{Origin:origin,"Content-Type":"application/json"},
  body:JSON.stringify(body)
});
function local(){
  const db=new DatabaseSync(":memory:");
  const obj=new News({storage:{sql:{exec:(query,...args)=>{ const rows=db.prepare(query).all(...args); return {toArray:()=>rows}; }}}});
  return async (path,body)=>(await obj.fetch(request(path,body))).json();
}
test("Anonymous visitors cannot access stats or write",async()=>{
  for(const req of [request("/admin"),request("/save",{title:"test"})])
    assert.equal((await worker.fetch(req,env)).status,401);
});
test("Draft, publish and unpublish",async()=>{
  const call=local();
  const posts=await call("/posts");
  assert.equal(posts.length,3);
  const article={title:"Bài thử",content:"Tin mới",published:false};
  await call("/save",article);
  assert.equal((await call("/posts")).length,3);
  const id=(await call("/admin")).posts[0].id;
  await call("/save",{...article,id,published:true});
  assert.equal((await call("/posts"))[0].title,article.title);
  await call("/save",{...article,id});
  assert.equal((await call("/posts")).length,3);
});
test("Only aggregate supported page views",async()=>{
  const call=local();
  for(const page of ["Home","Posts","Posts","Admin"]) await call("/view",{page});
  const stats=await call("/admin");
  assert.equal(stats.total,3);
  assert.equal(stats.pages[0].n,2);
});
