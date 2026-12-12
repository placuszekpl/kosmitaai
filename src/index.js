const MODEL = "@cf/zai-org/glm-4.7-flash";
const ALLOWED_ORIGIN = /^https:\/\/(?:[a-z0-9-]+\.)*vercel\.app$/i;
const SESSION_DAYS = 30;

function corsHeaders(origin) {
  const allowed = !origin || ALLOWED_ORIGIN.test(origin) || origin === "http://localhost:3000";
  return {
    "Access-Control-Allow-Origin": !origin ? "*" : (allowed ? origin : "null"),
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
}
function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...headers } });
}
const enc = new TextEncoder();
function b64(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""); }
async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return b64(digest);
}
async function passwordHash(password, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name:"PBKDF2", salt:enc.encode(salt), iterations:150000, hash:"SHA-256" }, key, 256);
  return b64(bits);
}
function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return b64(bytes); }

async function ensureSchema(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, created_at INTEGER NOT NULL, email TEXT)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, contents TEXT NOT NULL, updated INTEGER NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS conversations_user_updated_idx ON conversations(user_id, updated DESC)")
  ]);
  try { await env.DB.prepare("ALTER TABLE users ADD COLUMN email TEXT").run(); } catch (e) {}
  await env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email) WHERE email IS NOT NULL").run();
}

async function userFromRequest(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const row = await env.DB.prepare("SELECT users.id, users.username FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?").bind(await hash(token), Date.now()).first();
  return row || null;
}
async function createSession(user, env) {
  const token = randomToken();
  await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)").bind(await hash(token), user.id, Date.now()+SESSION_DAYS*86400000).run();
  return { token, user: { id:user.id, username:user.username } };
}
async function authRoutes(request, env, url) {
  if (!env.DB) return json({error:"Brak bazy D1. Administrator musi podłączyć binding DB."},503);
  const path=url.pathname;
  if (path==="/auth/config" && request.method==="GET") {
    return json({googleClientId:env.GOOGLE_CLIENT_ID || ""},200);
  }
  if (path==="/auth/google" && request.method==="POST") {
    if (!env.GOOGLE_CLIENT_ID) return json({error:"Logowanie Google nie jest jeszcze skonfigurowane."},503);
    const body=await request.json();
    const credential=String(body.credential||"");
    if (!credential) return json({error:"Brak potwierdzenia Google."},400);
    const verify=await fetch("https://oauth2.googleapis.com/tokeninfo?id_token="+encodeURIComponent(credential));
    if (!verify.ok) return json({error:"Nie udało się potwierdzić konta Google."},401);
    const claims=await verify.json();
    if (claims.aud!==env.GOOGLE_CLIENT_ID || !["accounts.google.com","https://accounts.google.com"].includes(claims.iss) || claims.email_verified!=="true" || !claims.email || Number(claims.exp)*1000<=Date.now()) {
      return json({error:"Nieprawidłowe potwierdzenie konta Google."},401);
    }
    const email=String(claims.email).trim().toLowerCase();
    let user=await env.DB.prepare("SELECT id,username FROM users WHERE email=?").bind(email).first();
    if (!user) {
      const base=(email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g,"").slice(0,12)||"google");
      let username=base+"_"+crypto.randomUUID().replace(/-/g,"").slice(0,6);
      const id=crypto.randomUUID();
      await env.DB.prepare("INSERT INTO users (id,username,password_hash,password_salt,created_at,email) VALUES (?,?,?,?,?,?)").bind(id,username,"","",Date.now(),email).run();
      user={id,username};
    }
    return json(await createSession(user,env));
  }
  if (path==="/auth/register" && request.method==="POST") {
    const body=await request.json(); const username=String(body.username||"").trim().toLowerCase(); const password=String(body.password||"");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return json({error:"Login musi mieć 3–20 znaków: litery, cyfry lub _."},400);
    if (password.length<8 || password.length>128) return json({error:"Hasło musi mieć od 8 do 128 znaków."},400);
    const exists=await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(username).first();
    if (exists) return json({error:"Ten login jest już zajęty."},409);
    const id=crypto.randomUUID(), salt=randomToken(), pwh=await passwordHash(password,salt);
    await env.DB.prepare("INSERT INTO users (id,username,password_hash,password_salt,created_at) VALUES (?,?,?,?,?)").bind(id,username,pwh,salt,Date.now()).run();
    return json(await createSession({id,username},env),201);
  }
  if (path==="/auth/login" && request.method==="POST") {
    const body=await request.json(); const username=String(body.username||"").trim().toLowerCase(); const password=String(body.password||"");
    const user=await env.DB.prepare("SELECT id,username,password_hash,password_salt FROM users WHERE username=?").bind(username).first();
    if (!user || await passwordHash(password,user.password_salt)!==user.password_hash) return json({error:"Nieprawidłowy login lub hasło."},401);
    return json(await createSession(user,env));
  }
  if (path==="/auth/me" && request.method==="GET") {
    const user=await userFromRequest(request,env); return user?json({user}):json({error:"Sesja wygasła."},401);
  }
  if (path==="/auth/logout" && request.method==="POST") {
    const token=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
    if(token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await hash(token)).run();
    return json({ok:true});
  }
  return null;
}
async function conversationRoutes(request, env) {
  if (!env.DB) return json({error:"Brak bazy D1. Administrator musi podłączyć binding DB."},503);
  const user=await userFromRequest(request,env); if(!user) return json({error:"Zaloguj się ponownie."},401);
  if(request.method==="GET"){
    const rows=await env.DB.prepare("SELECT id,title,contents,updated FROM conversations WHERE user_id=? ORDER BY updated DESC LIMIT 100").bind(user.id).all();
    return json({conversations:(rows.results||[]).map(r=>({...r,contents:JSON.parse(r.contents)}))});
  }
  if(request.method==="PUT"){
    const body=await request.json(); const items=Array.isArray(body.conversations)?body.conversations:[];
    if(items.length>100) return json({error:"Maksymalnie 100 rozmów."},400);
    const batch=[];
    for(const c of items){
      if(!c||typeof c.id!=="string"||!Array.isArray(c.contents)) continue;
      batch.push(env.DB.prepare("INSERT INTO conversations (id,user_id,title,contents,updated) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,contents=excluded.contents,updated=excluded.updated WHERE conversations.user_id=excluded.user_id").bind(c.id,user.id,String(c.title||"Nowa rozmowa").slice(0,100),JSON.stringify(c.contents).slice(0,500000),Number(c.updated)||Date.now()));
    }
    if(batch.length) await env.DB.batch(batch);
    return json({ok:true});
  }
  return json({error:"Niedozwolona metoda."},405);
}
export default {
  async fetch(request, env) {
    const origin=request.headers.get("Origin")||""; const cors=corsHeaders(origin);
    if(request.method==="OPTIONS") return new Response(null,{status:204,headers:cors});
    if(cors["Access-Control-Allow-Origin"]==="null") return json({error:"Niedozwolone źródło żądania."},403,cors);
    const url=new URL(request.url);
    try {
      if (env.DB) await ensureSchema(env);
      if(url.pathname.startsWith("/auth/")) { const r=await authRoutes(request,env,url); if(r) return new Response(r.body,{status:r.status,headers:{...Object.fromEntries(r.headers),...cors}}); }
      if(url.pathname==="/conversations") { const r=await conversationRoutes(request,env); return new Response(r.body,{status:r.status,headers:{...Object.fromEntries(r.headers),...cors}}); }
      if(request.method!=="POST") return json({error:"Dozwolone jest tylko POST."},405,cors);
      const user=await userFromRequest(request,env); if(!user) return json({error:"Zaloguj się, aby korzystać z KosmitaAI."},401,cors);
      const body=await request.json(); const contents=body?.contents;
      if(!Array.isArray(contents)||!contents.length) return json({error:"Napisz najpierw wiadomość."},400,cors);
      if(contents.length>20) return json({error:"Rozmowa jest za długa. Rozpocznij nową."},400,cors);
      if(!env.AI||typeof env.AI.run!=="function") return json({error:"Brak bindingu Workers AI (AI)."},503,cors);
      const messages=[
        {role:"system",content:"Jesteś Kosmita AI, pomocnym asystentem. Odpowiadaj po polsku, jasno, życzliwie i zgodnie z zasadami bezpieczeństwa."},
        ...contents.map(item=>({role:item.role==="model"||item.role==="assistant"?"assistant":"user",content:Array.isArray(item.parts)?item.parts.map(p=>typeof p.text==="string"?p.text:"").join("\n").slice(0,6000):String(item.content||"").slice(0,6000)})).filter(m=>m.content.trim())
      ];
      if(messages.length<2) return json({error:"Wiadomość jest pusta."},400,cors);
      const result=await env.AI.run(MODEL,{messages,max_completion_tokens:1400,temperature:0.7,chat_template_kwargs:{enable_thinking:false},response_format:{type:"text"}});
      const choice=result?.choices?.[0], content=choice?.message?.content;
      const candidates=[result?.response,result?.output_text,result?.text,content,Array.isArray(content)?content.map(p=>typeof p?.text==="string"?p.text:"").join("\n"):"",choice?.text,result?.result?.response,result?.result?.output_text];
      const answer=candidates.find(v=>typeof v==="string"&&v.trim())?.trim()||"";
      if(!answer) return json({error:"Model AI zwrócił pustą odpowiedź."},502,cors);
      return json({text:answer},200,cors);
    } catch(error) {
      return json({error:"Błąd serwera: "+(typeof error?.message==="string"?error.message.slice(0,200):"Nieznany błąd")},500,cors);
    }
  }
};
