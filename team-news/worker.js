import { createRemoteJWKSet, jwtVerify } from "jose";
import articles from "./articles.json" with { type: "json" };
const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const json = (data, status=200) => Response.json(data, {status});

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin");
    const path = new URL(req.url).pathname;
    if (!env.ORIGINS.split(",").includes(origin)) return json({},403);
    const headers = {
      "Access-Control-Allow-Origin":origin, "Vary":"Origin",
      "Access-Control-Allow-Headers":"Authorization, Content-Type",
      "Access-Control-Allow-Methods":"GET, POST, OPTIONS", "Cache-Control":"no-store"
    };
    if (req.method==="OPTIONS") return new Response(null,{headers});
    const send = (data,status) => Response.json(data,{status,headers});
    if (!["GET /posts","POST /view","GET /admin","POST /save"].includes(req.method+" "+path)) return send({},404);
    if (path==="/admin" || path==="/save") {
      try {
        const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
        const {payload} = await jwtVerify(token,keys,{
          issuer:["accounts.google.com","https://accounts.google.com"],audience:env.CLIENT_ID,
          algorithms:["RS256"],requiredClaims:["exp","iat","sub","email"]
        });
        if(payload.email_verified!==true || payload.email.toLowerCase()!==env.ADMIN_EMAIL?.trim().toLowerCase()) return send({},403);
      } catch {return send({},401)}
    }
    if (req.method==="POST" && (!req.headers.get("Content-Type")?.startsWith("application/json") || Number(req.headers.get("Content-Length"))>850000)) return send({},400);
    const obj=env.NEWS.getByName("team");
    const res=await obj.fetch(req);
    return send(await res.json(),res.status);
  }
};

export class News {
  constructor(state) {
    this.sql=state.storage.sql;
    const sql=this.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS articles(id TEXT PRIMARY KEY,title TEXT,content TEXT,imageUrl TEXT,published INTEGER,createdAt INTEGER,source TEXT,season TEXT)");
    sql.exec("CREATE TABLE IF NOT EXISTS hits(day TEXT,page TEXT,n INTEGER,PRIMARY KEY(day,page))");
    for(const a of articles) sql.exec("INSERT OR IGNORE INTO articles VALUES(?,?,?,'',1,0,?,?)",a.id,a.title,a.content,a.source,a.season);
  }
  async fetch(req) {
    const path=new URL(req.url).pathname;
    const run=(s,...args)=>this.sql.exec(s,...args).toArray();
    if (path==="/posts") return json(run("SELECT * FROM articles WHERE published=1 ORDER BY createdAt DESC,rowid"));
    if (path==="/admin") return json({
      posts:run("SELECT * FROM articles ORDER BY createdAt DESC,rowid"),
      total:run("SELECT coalesce(sum(n),0) AS n FROM hits")[0].n,
      days:run("SELECT day,sum(n) AS n FROM hits GROUP BY day ORDER BY day DESC LIMIT 14"),
      pages:run("SELECT page,sum(n) AS n FROM hits GROUP BY page ORDER BY n DESC")
    });
    const data=await req.json().catch(()=>null);
    if(!data) return json({},400);
    if (path==="/view") {
      if(!["Home","Posts","Article","Mechanical","Programme","Simulator","Pricing"].includes(data.page)) return json({},400);
      const day=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
      run("INSERT INTO hits VALUES(?,?,1) ON CONFLICT(day,page) DO UPDATE SET n=n+1",day,data.page);
      return json({ok:true});
    }
    const {title,content,imageUrl="",published,id}=data;
    if(typeof title!=="string" || !title.trim() || title.length>180 || typeof content!=="string" || !content.trim() || content.length>25000 ||
       typeof published!=="boolean" || typeof imageUrl!=="string" || imageUrl.length>700000 ||
       (imageUrl && !/^https:\/\/[^\s]+$|^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(imageUrl))) return json({},400);
    const fields=[title.trim(),content.trim(),imageUrl,Number(published)];
    if(id) {
      if(typeof id!=="string" || !run("SELECT id FROM articles WHERE id=?",id).length) return json({},404);
      run("UPDATE articles SET title=?,content=?,imageUrl=?,published=? WHERE id=?",...fields,id);
    } else run("INSERT INTO articles VALUES(?,?,?,?,?,?, '', '')",crypto.randomUUID(),...fields,Date.now());
    return json({ok:true});
  }
}
