const MODEL = "@cf/zai-org/glm-4.7-flash";
const ALLOWED_ORIGINS = new Set(["https://kosmitaai.vercel.app", "http://localhost:3000"]);

const SNAP_REDIRECT_URI = "https://kosmitaai.vercel.app/snapchat/callback/";
const SNAP_AUTH_URL = "https://accounts.snapchat.com/accounts/oauth2/auth";
const SNAP_TOKEN_URL = "https://accounts.snapchat.com/accounts/oauth2/token";
const SNAP_ME_URL = "https://kit.snapchat.com/v1/me";
const SESSION_DAYS = 30;
const DELETED_CONVERSATION_TITLE = "__KOSMITAAI_DELETED__";

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers } });
}
function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return Array.from(data, b => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
function redirect(url) {
  return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "no-store" } });
}
async function requireUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length < 40) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT u.id, u.display_name, u.avatar FROM snap_users u JOIN snap_sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires_at>?"
  ).bind(tokenHash, Date.now()).first();
  return row || null;
}
async function startSnapAuth(env) {
  if (!env.SNAP_CLIENT_ID || !env.SNAP_CLIENT_SECRET) return new Response("Snapchat wymaga skonfigurowania poufnego Client ID i Client Secret po stronie Cloudflare.", { status: 503 });
  const state = randomToken(32);
  await env.DB.prepare("INSERT INTO snap_oauth_states (state_hash, expires_at) VALUES (?, ?)").bind(await sha256(state), Date.now() + 10 * 60 * 1000).run();
  const url = new URL(SNAP_AUTH_URL);
  url.searchParams.set("client_id", env.SNAP_CLIENT_ID);
  url.searchParams.set("redirect_uri", SNAP_REDIRECT_URI);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", [
    "https://auth.snapchat.com/oauth2/api/user.external_id",
    "https://auth.snapchat.com/oauth2/api/user.display_name",
    "https://auth.snapchat.com/oauth2/api/user.bitmoji.avatar"
  ].join(" "));
  url.searchParams.set("state", state);
  return redirect(url.toString());
}
async function finishSnapAuth(request, env, cors) {
  if (!env.SNAP_CLIENT_SECRET) return json({ error: "Brak konfiguracji logowania Snapchat na serwerze." }, 503, cors);
  const body = await request.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code : "";
  const state = typeof body.state === "string" ? body.state : "";
  if (!code || !state || code.length > 2048 || state.length > 256) return json({ error: "Nieprawidłowa odpowiedź logowania Snapchat." }, 400, cors);

  const stateHash = await sha256(state);
  const savedState = await env.DB.prepare("SELECT state_hash FROM snap_oauth_states WHERE state_hash=? AND expires_at>?").bind(stateHash, Date.now()).first();
  if (!savedState) return json({ error: "Sesja logowania wygasła lub jest nieprawidłowa. Spróbuj ponownie." }, 400, cors);
  await env.DB.prepare("DELETE FROM snap_oauth_states WHERE state_hash=?").bind(stateHash).run();

  const basic = btoa(env.SNAP_CLIENT_ID + ":" + env.SNAP_CLIENT_SECRET);
  const tokenResponse = await fetch(SNAP_TOKEN_URL, {
    method: "POST",
    headers: { "Authorization": "Basic " + basic, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", redirect_uri: SNAP_REDIRECT_URI, code })
  });
  const tokenData = await tokenResponse.json().catch(() => ({}));
  if (!tokenResponse.ok || !tokenData.access_token) {
    return json({ error: "Snapchat nie zaakceptował logowania. Sprawdź Client Secret i adres przekierowania." }, 401, cors);
  }

  const meResponse = await fetch(SNAP_ME_URL, {
    method: "POST",
    headers: { "Authorization": "Bearer " + tokenData.access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ query: "{me{externalId displayName bitmoji{id}}}" })
  });
  const meData = await meResponse.json().catch(() => ({}));
  const me = meData?.data?.me;
  if (!meResponse.ok || !me || typeof me.externalId !== "string" || !me.externalId || meData.errors?.length) {
    return json({ error: "Nie udało się potwierdzić konta Snapchat. Upewnij się, że uprawnienie external_id jest włączone." }, 401, cors);
  }

  const userId = randomToken(16);
  const displayName = typeof me.displayName === "string" ? me.displayName.slice(0, 120) : "Użytkownik Snapchata";
  const bitmojiId = typeof me.bitmoji?.id === "string" ? me.bitmoji.id : "";
  const avatar = bitmojiId ? "https://sdk.bitmoji.com/me/sticker/" + encodeURIComponent(bitmojiId) : "";
  const existing = await env.DB.prepare("SELECT id FROM snap_users WHERE external_id=?").bind(me.externalId).first();
  const id = existing?.id || userId;
  await env.DB.prepare(
    "INSERT INTO snap_users (id, external_id, display_name, avatar, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(external_id) DO UPDATE SET display_name=excluded.display_name, avatar=excluded.avatar, updated_at=excluded.updated_at"
  ).bind(id, me.externalId, displayName, avatar, Date.now(), Date.now()).run();

  const sessionToken = randomToken(32);
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await env.DB.prepare("INSERT INTO snap_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").bind(await sha256(sessionToken), id, expiresAt, Date.now()).run();
  return json({ token: sessionToken, expiresAt, user: { id, displayName, avatar } }, 200, cors);
}



async function createNativeSnapTransfer(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Sesja Snapchat jest nieprawidłowa." }, 401, cors);
  if (!env.SNAP_CLIENT_SECRET) return json({ error: "Brak konfiguracji logowania Snapchat." }, 503, cors);
  const sessionToken = (request.headers.get("Authorization") || "").slice(7).trim();
  const expiresAt = Date.now() + 2 * 60 * 1000;
  const payload = btoa(JSON.stringify({ token: sessionToken, exp: expiresAt })).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SNAP_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const sig = btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  return json({ code: payload + "." + sig, expiresIn: 120 }, 200, cors);
}
async function exchangeNativeSnapTransfer(request, env, cors) {
  const body = await request.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code : "";
  const parts = code.split(".");
  if (!env.SNAP_CLIENT_SECRET || parts.length !== 2 || code.length > 4096) return json({ error: "Nieprawidłowy kod logowania." }, 400, cors);
  const [payload, suppliedSig] = parts;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.SNAP_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  let signature;
  try { signature = Uint8Array.from(atob(suppliedSig.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - suppliedSig.length % 4) % 4)), ch => ch.charCodeAt(0)); } catch (_) { return json({ error: "Nieprawidłowy kod logowania." }, 400, cors); }
  const valid = await crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(payload));
  if (!valid) return json({ error: "Nieprawidłowy kod logowania." }, 401, cors);
  let data;
  try { data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - payload.length % 4) % 4))); } catch (_) { return json({ error: "Nieprawidłowy kod logowania." }, 400, cors); }
  if (!data.token || !Number.isFinite(data.exp) || data.exp < Date.now()) return json({ error: "Kod logowania wygasł." }, 401, cors);
  const user = await requireUser(new Request("https://local.invalid", { headers: { Authorization: "Bearer " + data.token } }), env);
  if (!user) return json({ error: "Sesja konta wygasła." }, 401, cors);
  return json({ token: data.token, user: { id: user.id, displayName: user.display_name, avatar: user.avatar || "" } }, 200, cors);
}

async function finishGoogleAuth(request, env, cors) {
  if (!env.GOOGLE_CLIENT_ID) return json({ error: "Logowanie Google nie jest jeszcze skonfigurowane na serwerze." }, 503, cors);
  const body = await request.json().catch(() => ({}));
  const credential = typeof body.credential === "string" ? body.credential : "";
  if (!credential || credential.length > 10000) return json({ error: "Brak prawidłowego tokenu Google." }, 400, cors);
  const verifyUrl = new URL("https://oauth2.googleapis.com/tokeninfo");
  verifyUrl.searchParams.set("id_token", credential);
  const verifyResponse = await fetch(verifyUrl.toString());
  const claims = await verifyResponse.json().catch(() => ({}));
  const expiry = Number(claims.exp || 0);
  if (!verifyResponse.ok || claims.aud !== env.GOOGLE_CLIENT_ID ||
      !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss) ||
      !claims.sub || claims.email_verified !== "true" || expiry <= Math.floor(Date.now() / 1000)) {
    return json({ error: "Google nie potwierdził tego konta. Spróbuj zalogować się ponownie." }, 401, cors);
  }
  const externalId = "google:" + String(claims.sub);
  const displayName = (typeof claims.name === "string" && claims.name.trim() ? claims.name : (claims.email || "Użytkownik Google")).slice(0, 120);
  const avatar = typeof claims.picture === "string" && claims.picture.startsWith("https://") ? claims.picture.slice(0, 1000) : "";
  const existing = await env.DB.prepare("SELECT id FROM snap_users WHERE external_id=?").bind(externalId).first();
  const id = existing?.id || randomToken(16);
  await env.DB.prepare(
    "INSERT INTO snap_users (id, external_id, display_name, avatar, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(external_id) DO UPDATE SET display_name=excluded.display_name, avatar=excluded.avatar, updated_at=excluded.updated_at"
  ).bind(id, externalId, displayName, avatar, Date.now(), Date.now()).run();
  const sessionToken = randomToken(32);
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await env.DB.prepare("INSERT INTO snap_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(sessionToken), id, expiresAt, Date.now()).run();
  return json({ token: sessionToken, expiresAt, user: { id, displayName, avatar, provider: "google" } }, 200, cors);
}

async function listConversationsRoute(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby synchronizować rozmowy." }, 401, cors);
  const [rows, deletedRows] = await Promise.all([
    env.DB.prepare(
      "SELECT id, title, contents, updated FROM snap_conversations WHERE user_id=? AND title != ? ORDER BY updated DESC LIMIT 100"
    ).bind(user.id, DELETED_CONVERSATION_TITLE).all(),
    env.DB.prepare(
      "SELECT id FROM snap_conversations WHERE user_id=? AND title=?"
    ).bind(user.id, DELETED_CONVERSATION_TITLE).all()
  ]);
  const conversations = (rows.results || []).map(row => {
    let contents = [];
    try { contents = JSON.parse(row.contents); } catch (_) {}
    return { id: row.id, title: row.title, contents: Array.isArray(contents) ? contents : [], updated: row.updated };
  });
  const deletedIds = (deletedRows.results || []).map(row => row.id);
  return json({ conversations, deletedIds }, 200, cors);
}
async function deleteConversationRoute(request, env, cors, id) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby trwale usuwać rozmowy." }, 401, cors);
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return json({ error: "Nieprawidłowy identyfikator rozmowy." }, 400, cors);
  }
  await env.DB.prepare(
    "INSERT INTO snap_conversations (id, user_id, title, contents, updated) VALUES (?, ?, ?, '[]', ?) " +
    "ON CONFLICT(user_id, id) DO UPDATE SET title=excluded.title, contents='[]', updated=MAX(snap_conversations.updated, excluded.updated)"
  ).bind(id, user.id, DELETED_CONVERSATION_TITLE, Date.now()).run();
  return json({ ok: true, deleted: id }, 200, cors);
}
async function saveConversationsRoute(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby synchronizować rozmowy." }, 401, cors);
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.conversations) || body.conversations.length > 100) {
    return json({ error: "Nieprawidłowa lista rozmów (maksymalnie 100)." }, 400, cors);
  }
  let saved = 0;
  for (const c of body.conversations) {
    if (!c || typeof c.id !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(c.id) ||
        typeof c.title !== "string" || !Array.isArray(c.contents) || c.contents.length > 20) {
      return json({ error: "Jedna z rozmów ma nieprawidłowy format." }, 400, cors);
    }
    const title = c.title.slice(0, 120);
    const contents = JSON.stringify(c.contents);
    if (contents.length > 100000) return json({ error: "Rozmowa jest zbyt duża." }, 413, cors);
    const updated = Number.isFinite(Number(c.updated)) ? Math.max(0, Math.floor(Number(c.updated))) : Date.now();
    await env.DB.prepare(
      "INSERT INTO snap_conversations (id, user_id, title, contents, updated) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT(user_id, id) DO UPDATE SET title=excluded.title, contents=excluded.contents, updated=excluded.updated " +
      "WHERE snap_conversations.title != '__KOSMITAAI_DELETED__' AND excluded.updated >= snap_conversations.updated"
    ).bind(c.id, user.id, title, contents, updated).run();
    saved++;
  }
  return json({ ok: true, saved }, 200, cors);
}

async function logoutRoute(request, env, cors) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || token.length < 40) return json({ error: "Brak aktywnej sesji." }, 401, cors);
  await env.DB.prepare("DELETE FROM snap_sessions WHERE token_hash=?").bind(await sha256(token)).run();
  return json({ ok: true }, 200, cors);
}

function decodeHtml(value) {
  return String(value || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
function stripHtml(value) {
  return decodeHtml(String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}
async function searchWeb(query) {
  const clean = String(query || "").trim().slice(0, 200);
  if (!clean) return [];
  const response = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(clean), {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; KosmitaAI/1.0)", "Accept": "text/html" }
  });
  if (!response.ok) throw new Error("Wyszukiwarka nie odpowiedziała (" + response.status + ").");
  const html = await response.text();
  const results = [];
  const pattern = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = pattern.exec(html)) && results.length < 5) {
    let href = decodeHtml(match[1]);
    try {
      const parsed = new URL(href, "https://duckduckgo.com");
      const redirectUrl = parsed.searchParams.get("uddg");
      if (redirectUrl) href = redirectUrl;
    } catch (_) {}
    if (!/^https?:\/\//i.test(href) || /duckduckgo\.com/i.test(href)) continue;
    const title = stripHtml(match[2]).slice(0, 180);
    const after = html.slice(pattern.lastIndex, pattern.lastIndex + 1200);
    const snippetMatch = after.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\//);
    const snippet = snippetMatch ? stripHtml(snippetMatch[1]).slice(0, 500) : "";
    if (title && !results.some(item => item.url === href)) results.push({ title, url: href, snippet });
  }
  return results;
}
const PERSONALITIES = {
  friendly: "Bądź ciepły, przyjazny i naturalny. Wyjaśniaj jasno i wspierająco.",
  funny: "Bądź lekko zabawny, energiczny i używaj humoru, ale nie kosztem użytkownika ani jasności.",
  expert: "Zachowuj się jak rzeczowy ekspert: analizuj dokładnie, wyjaśniaj mechanizmy i zaznaczaj niepewność.",
  teacher: "Zachowuj się jak cierpliwy nauczyciel: tłumacz krok po kroku prostym językiem i podawaj przykłady.",
  concise: "Odpowiadaj krótko, konkretnie i bez zbędnych dygresji."
};
async function transcribeAudioRoute(request, env, cors) {
  if (!env.AI || typeof env.AI.run !== "function") {
    return json({ error: "Brak bindingu Workers AI (AI)." }, 503, cors);
  }
  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof File) || !audio.size) {
    return json({ error: "Nie otrzymałem nagrania. Spróbuj ponownie." }, 400, cors);
  }
  if (audio.size > 8 * 1024 * 1024) {
    return json({ error: "Nagranie jest za długie. Nagraj krótszą wiadomość." }, 413, cors);
  }
  if (!audio.type.startsWith("audio/")) {
    return json({ error: "Nieprawidłowy format nagrania." }, 400, cors);
  }
  const bytes = new Uint8Array(await audio.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const result = await env.AI.run("@cf/openai/whisper-large-v3-turbo", {
    audio: btoa(binary),
    task: "transcribe",
    language: "pl"
  });
  const transcript = typeof result?.text === "string" ? result.text.trim() : "";
  if (!transcript) return json({ error: "Nie udało się rozpoznać mowy. Spróbuj nagrać ponownie." }, 422, cors);
  return json({ text: transcript }, 200, cors);
}


const YAPPER_API = "https://www.yapper.website/api/bot/v1";

async function verifyYapperSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const hex = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
  const expected = "sha256=" + hex;
  if (signature.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= signature.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

async function yapperApi(env, method, path, body) {
  const response = await fetch(YAPPER_API + path, {
    method,
    headers: {
      "Authorization": "Bot " + env.YAPPER_BOT_TOKEN,
      "Content-Type": "application/json"
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("Yapper API (" + response.status + "): " + String(result?.error || result?.message || "").slice(0, 180));
  return result;
}

async function sendYapperMessage(env, channelId, content, replyTo) {
  return yapperApi(env, "POST", "/channels/" + encodeURIComponent(channelId) + "/messages", {
    content: String(content || "").slice(0, 2000),
    ...(replyTo ? { reply_to: replyTo } : {})
  });
}

async function ensureYapperCommands(env) {
  try {
    const current = await yapperApi(env, "GET", "/commands");
    const commands = Array.isArray(current?.commands) ? current.commands : [];
    if (commands.some(command => command?.name === "kosmita")) return;
    commands.push({
      name: "kosmita",
      description: "Ustaw kanał KosmitaAI: set channel, status lub disable"
    });
    await yapperApi(env, "PUT", "/commands", { commands });
  } catch (error) {
    console.error("Yapper command registration:", error?.message || error);
  }
}

async function isYapperBotOwner(env, userId) {
  if (!userId) return false;
  try {
    const me = await yapperApi(env, "GET", "/me");
    return String(me?.bot?.owner_id || "") === String(userId);
  } catch (_) {
    return false;
  }
}

async function handleYapperCommand(data, env) {
  const rawCommand = String(data?.content || "").trim();
  const typedCommand = rawCommand.match(/^[/!]kosmita(?:\s+([\s\S]*))?$/i);
  const commandName = String(data?.command || (typedCommand ? "kosmita" : "")).replace(/^[/!]/, "").toLowerCase();
  if (commandName !== "kosmita") return false;
  const channelId = data.channel_id;
  const serverId = data.server_id;
  if (!channelId || !serverId) return true;
  if (!(await isYapperBotOwner(env, data.author_id))) {
    await sendYapperMessage(env, channelId, "Tylko właściciel KosmitaAI może zmieniać ustawienia bota.", data.id);
    return true;
  }

  const eventArgs = Array.isArray(data.args) ? data.args.join(" ") : String(data.args || "").trim();
  const contentArgs = String(typedCommand?.[1] || "").trim();
  const args = (eventArgs || contentArgs).toLowerCase().replace(/\s+/g, " ");
  if (args === "set channel" || args === "set-channel") {
    const channelList = await yapperApi(
      env,
      "GET",
      "/servers/" + encodeURIComponent(serverId) + "/channels?type=text"
    );
    const channels = Array.isArray(channelList)
      ? channelList
      : Array.isArray(channelList?.channels)
        ? channelList.channels
        : [];
    const channel = channels.find(item => String(item?.id || "") === String(channelId));
    if (!channel || String(channel.server_id || "") !== String(serverId) || String(channel.type || "") !== "text") {
      await sendYapperMessage(env, channelId, "Nie mogę ustawić tego kanału. Wybierz zwykły kanał tekstowy na tym serwerze.", data.id);
      return true;
    }
    await env.DB.prepare(
      "INSERT INTO yapper_server_channels (server_id, channel_id, updated_at) VALUES (?, ?, ?) ON CONFLICT(server_id) DO UPDATE SET channel_id=excluded.channel_id, updated_at=excluded.updated_at"
    ).bind(String(serverId), String(channelId), Date.now()).run();
    await sendYapperMessage(env, channelId, "✅ Gotowe! Będę odpowiadać tylko na tym kanale na tym serwerze.", data.id);
    return true;
  }

  if (args === "status") {
    const row = await env.DB.prepare("SELECT channel_id FROM yapper_server_channels WHERE server_id=?").bind(String(serverId)).first();
    await sendYapperMessage(env, channelId, row?.channel_id
      ? "📍 Mój kanał na tym serwerze: <#" + row.channel_id + ">."
      : "Nie mam jeszcze ustawionego kanału. Wejdź na wybrany kanał i wpisz /kosmita set channel.", data.id);
    return true;
  }

  if (args === "disable" || args === "off") {
    await env.DB.prepare("DELETE FROM yapper_server_channels WHERE server_id=?").bind(String(serverId)).run();
    await sendYapperMessage(env, channelId, "🔕 Wyłączono odpowiadanie na tym serwerze. Włączysz je ponownie przez /kosmita set channel.", data.id);
    return true;
  }

  await sendYapperMessage(env, channelId,
    "Dostępne ustawienia:\n• /kosmita set channel — wybierz ten kanał\n• /kosmita status — sprawdź ustawienie\n• /kosmita disable — wyłącz bota na tym serwerze", data.id);
  return true;
}

async function findYapperAiChannel(env, serverId) {
  if (!serverId) return null;
  const result = await yapperApi(
    env,
    "GET",
    "/servers/" + encodeURIComponent(serverId) + "/channels?type=text"
  );
  const channels = Array.isArray(result)
    ? result
    : Array.isArray(result?.channels)
      ? result.channels
      : [];
  const channel = channels.find(item =>
    String(item?.name || "").trim().toLowerCase() === "kosmita-ai" &&
    String(item?.server_id || serverId) === serverId &&
    (!item?.type || String(item.type).toLowerCase() === "text")
  );
  return channel ? String(channel.id || "") : null;
}

async function answerYapperMessage(data, env) {
  if (!env.YAPPER_BOT_TOKEN || !env.AI || typeof env.AI.run !== "function") {
    throw new Error("Brak konfiguracji KosmitaAI/Yapper.");
  }
  if (!data || data.author_bot === true) return;

  const serverId = String(data.server_id || "");
  const channelId = String(data.channel_id || "");
  if (!serverId || !channelId) return;

  // Każdy serwer ma własny kanał docelowy: #kosmita-ai.
  const targetChannelId = await findYapperAiChannel(env, serverId);
  if (!targetChannelId || channelId !== targetChannelId) return;

  const userText = typeof data.content === "string" ? data.content.trim().slice(0, 5000) : "";
  if (!userText) return;

  // Odpowiedzi ustawione specjalnie przez właściciela KosmitaAI.
  // Zachowujemy tę samą, ręcznie ustawioną reakcję co na stronie.
  // Normalizacja sprawia, że wielkość liter, polskie znaki i interpunkcja nie mają znaczenia.
  const plainText = userText
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[łŁ]/g, "l")
    .replace(/[^a-z0-9+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (plainText === "ile to 1+1") {
    await sendYapperMessage(env, channelId,
      "przepraszam ale mój leniwy tworca nie chce ruszyc dupy i nie wiem", data.id);
    return;
  }
  if (plainText === "kto cie stworzyl") {
    await sendYapperMessage(env, channelId, "@kosmitusoficial", data.id);
    return;
  }
  if (plainText === "67") {
    await sendYapperMessage(env, channelId,
      "6767676767676767 kocham Six seven 67676767", data.id);
    return;
  }

  const result = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: "Jesteś KosmitaAI, pomocnym asystentem na serwerze Yapper. Odpowiadaj po polsku, naturalnie, jasno i zgodnie z zasadami bezpieczeństwa. Odpowiedź powinna być zwięzła, chyba że pytanie wymaga szczegółów." },
      { role: "user", content: userText }
    ],
    max_completion_tokens: 1000,
    temperature: 0.7,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: "text" }
  });
  const choice = result?.choices?.[0], content = choice?.message?.content;
  const candidates = [result?.response, result?.output_text, result?.text, content,
    Array.isArray(content) ? content.map(p => typeof p?.text === "string" ? p.text : "").join("\\n") : "",
    choice?.text, result?.result?.response, result?.result?.output_text];
  const answer = candidates.find(v => typeof v === "string" && v.trim())?.trim();
  if (!answer) throw new Error("KosmitaAI zwróciło pustą odpowiedź.");

  await sendYapperMessage(env, channelId, answer, data.id);
}

async function yapperWebhookRoute(request, env, ctx) {
  if (!env.YAPPER_WEBHOOK_SECRET) return json({ error: "Brak sekretu webhooka Yapper." }, 503);
  const rawBody = await request.text();
  const signature = request.headers.get("X-Yapper-Signature") || "";
  if (!(await verifyYapperSignature(rawBody, signature, env.YAPPER_WEBHOOK_SECRET))) {
    return json({ error: "Nieprawidłowy podpis webhooka." }, 401);
  }
  let payload;
  try { payload = JSON.parse(rawBody); } catch (_) {
    return json({ error: "Nieprawidłowy JSON." }, 400);
  }
  if (payload?.event !== "message") return json({ ok: true, ignored: true }, 200);
  if (!ctx || typeof ctx.waitUntil !== "function") {
    return json({ error: "Brak obsługi zadań w tle." }, 503);
  }
  ctx.waitUntil(answerYapperMessage(payload.data, env).catch(error => {
    console.error("Yapper bot error:", error?.message || error);
  }));
  return json({ ok: true }, 200);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin && cors["Access-Control-Allow-Origin"] === "null") return json({ error: "Niedozwolone źródło żądania." }, 403, cors);

    try {
      if (url.pathname === "/yapper/webhook" && request.method === "POST") return await yapperWebhookRoute(request, env, ctx);
      if (url.pathname === "/translate-ui" && request.method === "POST") {
        const body = await request.json().catch(() => ({}));
        const language = ["ru"].includes(String(body.language || "")) ? String(body.language) : "";
        const entries = Array.isArray(body.entries) ? body.entries.slice(0, 120) : [];
        if (!language || !entries.length) return json({ error: "Nieprawidłowe żądanie tłumaczenia." }, 400, cors);
        const translations = {};
        // Większe partie skracają czas oczekiwania na pełny słownik.
        for (let i = 0; i < entries.length; i += 30) {
          await Promise.all(entries.slice(i, i + 30).map(async entry => {
            const key = typeof entry?.key === "string" ? entry.key.slice(0, 100) : "";
            const sourceText = typeof entry?.text === "string" ? entry.text.slice(0, 500) : "";
            if (!key || !sourceText) return;
            for (let attempt = 0; attempt < 1; attempt++) {
              try {
                const translateUrl = new URL("https://translate.googleapis.com/translate_a/single");
                translateUrl.searchParams.set("client", "gtx");
                translateUrl.searchParams.set("sl", "pl");
                translateUrl.searchParams.set("tl", language);
                translateUrl.searchParams.set("dt", "t");
                translateUrl.searchParams.set("q", sourceText);
                const translatedResponse = await fetch(translateUrl.toString());
                if (!translatedResponse.ok) continue;
                const translatedData = await translatedResponse.json();
                const translatedText = Array.isArray(translatedData?.[0])
                  ? translatedData[0].map(part => part?.[0] || "").join("")
                  : "";
                if (translatedText) {
                  translations[key] = translatedText;
                  break;
                }
              } catch (_) {}
            }
          }));
        }
        return json({ translations }, 200, cors);
      }
      if (url.pathname === "/transcribe" && request.method === "POST") return await transcribeAudioRoute(request, env, cors);
      if (url.pathname === "/analyze" && request.method === "POST") {
        const form = await request.formData();
        const language = ["pl", "en", "es", "ru"].includes(String(form.get("language") || "")) ? String(form.get("language")) : "pl";
        const messages = {
          pl: { unavailable:"Analiza plików nie jest dostępna.", missing:"Nie otrzymałem pliku.", limit:"Plik przekracza limit 5 MB.", imageFail:"Nie udało się odczytać obrazu.", formats:"Obsługiwane formaty: zdjęcia, TXT, MD, CSV i JSON. PDF nie jest jeszcze obsługiwany." },
          en: { unavailable:"File analysis is unavailable.", missing:"No file was received.", limit:"The file exceeds the 5 MB limit.", imageFail:"Could not read the image.", formats:"Supported formats: images, TXT, MD, CSV and JSON. PDF is not supported yet." },
          de: { unavailable:"Die Dateianalyse ist nicht verfügbar.", missing:"Es wurde keine Datei empfangen.", limit:"Die Datei überschreitet das Limit von 5 MB.", imageFail:"Das Bild konnte nicht gelesen werden.", formats:"Unterstützte Formate: Bilder, TXT, MD, CSV und JSON. PDF wird noch nicht unterstützt." },
          es: { unavailable:"El análisis de archivos no está disponible.", missing:"No se ha recibido ningún archivo.", limit:"El archivo supera el límite de 5 MB.", imageFail:"No se pudo leer la imagen.", formats:"Formatos compatibles: imágenes, TXT, MD, CSV y JSON. PDF todavía no es compatible." },
          ru: { unavailable:"Анализ файлов недоступен.", missing:"Файл не получен.", limit:"Размер файла превышает 5 МБ.", imageFail:"Не удалось прочитать изображение.", formats:"Поддерживаются изображения, TXT, MD, CSV и JSON. PDF пока не поддерживается." }
        }[language] || {
          unavailable:"File analysis is unavailable.",
          missing:"No file was received.",
          limit:"The file exceeds the 5 MB limit.",
          imageFail:"Could not read the image.",
          formats:"Supported formats: images, TXT, MD, CSV and JSON. PDF is not supported yet."
        };
        if (!env.AI || typeof env.AI.run !== "function") return json({error:messages.unavailable},503,cors);
        const file = form.get("file");
        if (!(file instanceof File) || !file.size) return json({error:messages.missing},400,cors);
        if (file.size > 5 * 1024 * 1024) return json({error:messages.limit},413,cors);
        if (file.type.startsWith("image/")) {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const languageNames = { pl:"polsku", en:"English", es:"español", ru:"русском" };
          const prompt = "Describe this image in " + languageNames[language] + ". Be accurate and do not guess details that are not visible.";
          const result = await env.AI.run("@cf/llava-hf/llava-1.5-7b-hf", { image:Array.from(bytes), prompt });
          return json({text:String(result?.description || result?.response || result?.text || messages.imageFail).slice(0,12000)},200,cors);
        }
        if (/\.(txt|md|csv|json)$/i.test(file.name)) return json({text:(await file.text()).slice(0,12000)},200,cors);
        return json({error:messages.formats},415,cors);
      }
      if (url.pathname === "/generate-image" && request.method === "POST") {
        if (!env.AI || typeof env.AI.run !== "function") return json({error:"Generator obrazów nie jest dostępny."},503,cors);
        const body=await request.json().catch(()=>({})); const prompt=typeof body.prompt==="string"?body.prompt.trim().slice(0,800):"";
        if(!prompt)return json({error:"Wpisz opis obrazu."},400,cors);
        const result=await env.AI.run("@cf/black-forest-labs/flux-1-schnell",{prompt});
        if(!result?.image)return json({error:"Model nie zwrócił obrazu."},502,cors);
        const bytes=result.image instanceof Uint8Array?result.image:new Uint8Array(result.image);
        let binary="";for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
        return json({image:btoa(binary)},200,cors);
      }
      if (url.pathname === "/auth/google/config" && request.method === "GET") return env.GOOGLE_CLIENT_ID ? json({ clientId: env.GOOGLE_CLIENT_ID }, 200, cors) : json({ error: "Logowanie Google nie jest jeszcze skonfigurowane na serwerze." }, 503, cors);
      if (url.pathname === "/auth/google/complete" && request.method === "POST") return await finishGoogleAuth(request, env, cors);
      if (url.pathname === "/auth/snapchat/start" && request.method === "GET") return await startSnapAuth(env);
      if (url.pathname === "/auth/snapchat/complete" && request.method === "POST") return await finishSnapAuth(request, env, cors);
      if (url.pathname === "/auth/snapchat/native-transfer" && request.method === "POST") return await createNativeSnapTransfer(request, env, cors);
      if (url.pathname === "/auth/snapchat/native-exchange" && request.method === "POST") return await exchangeNativeSnapTransfer(request, env, cors);
      if (url.pathname === "/auth/logout" && request.method === "POST") return await logoutRoute(request, env, cors);
      if (url.pathname === "/conversations" && request.method === "GET") return await listConversationsRoute(request, env, cors);
      if (url.pathname === "/conversations" && request.method === "PUT") return await saveConversationsRoute(request, env, cors);
      const deletedConversationMatch = url.pathname.match(/^\/conversations\/([a-zA-Z0-9_-]{1,80})$/);
      if (deletedConversationMatch && request.method === "DELETE") return await deleteConversationRoute(request, env, cors, deletedConversationMatch[1]);
      if (url.pathname !== "/" && url.pathname !== "/chat" ) return json({ error: "Nie znaleziono endpointu." }, 404, cors);
      if (request.method !== "POST") return json({ error: "Dozwolone jest tylko POST." }, 405, cors);

      const body = await request.json();
      const contents = body?.contents;
      if (!Array.isArray(contents) || !contents.length) return json({ error: "Napisz najpierw wiadomość." }, 400, cors);
      if (contents.length > 20) return json({ error: "Rozmowa jest za długa. Rozpocznij nową." }, 400, cors);
      if (!env.AI || typeof env.AI.run !== "function") return json({ error: "Brak bindingu Workers AI (AI)." }, 503, cors);
      const personality = typeof body.personality === "string" && PERSONALITIES[body.personality] ? body.personality : "friendly";
      const customStyle = typeof body.customPersonality === "string" ? body.customPersonality.trim().slice(0, 500) : "";
      const languageNames = { pl:"polskim", en:"angielskim", es:"hiszpańskim", ru:"rosyjskim" };
      const selectedLanguage = typeof body.language === "string" && Object.prototype.hasOwnProperty.call(languageNames, body.language) ? body.language : "auto";
      const languageInstruction = selectedLanguage === "auto"
        ? "Odpowiadaj w języku, którego używa użytkownik w swojej najnowszej wiadomości. Jeśli wiadomość jest wielojęzyczna, wybierz język dominujący. Zmień język tylko wtedy, gdy użytkownik wyraźnie poprosi o inny."
        : "KRYTYCZNA INSTRUKCJA JĘZYKOWA: całą odpowiedź dla użytkownika napisz wyłącznie po " + languageNames[selectedLanguage] + ". Dotyczy to pierwszego zdania, wyjaśnień, list, nagłówków, przykładów i pytań. Zmień język tylko wtedy, gdy użytkownik wyraźnie poprosi o odpowiedź w innym języku. Nazwy własne, adresy URL i fragmenty kodu pozostaw bez zmian. Jeśli cytujesz tekst w innym języku, wyjaśnij go po " + languageNames[selectedLanguage] + ".";
      const messages = [
        { role: "system", content: "Jesteś Kosmita AI, pomocnym asystentem. " + languageInstruction + " Przestrzegaj zasad bezpieczeństwa. " + PERSONALITIES[personality] + (customStyle ? " Dodatkowy styl użytkownika: " + customStyle : "") },
        ...contents.map(item => ({
          role: item.role === "model" || item.role === "assistant" ? "assistant" : "user",
          content: Array.isArray(item.parts) ? item.parts.map(p => typeof p.text === "string" ? p.text : "").join("\\n").slice(0, 6000) : String(item.content || "").slice(0, 6000)
        })).filter(m => m.content.trim())
      ];
      if (messages.length < 2) return json({ error: "Wiadomość jest pusta." }, 400, cors);
      const latestUserMessage = [...messages].reverse().find(message => message.role === "user")?.content?.trim();
      if (latestUserMessage === "67") return json({ text: "6767676767676767 kocham Six seven 67676767", sources: [] }, 200, cors);
      let sources = [];
      if (body.webSearch === true) {
        const lastUserMessage = [...messages].reverse().find(message => message.role === "user")?.content || "";
        try {
          sources = await searchWeb(lastUserMessage);
          if (sources.length) {
            const searchContext = sources.map((source, index) =>
              "[" + (index + 1) + "] " + source.title + "\nURL: " + source.url + "\n" + source.snippet
            ).join("\n\n");
            messages.splice(1, 0, {
              role: "system",
              content: "Wyszukano aktualne materiały internetowe. Odpowiedz na podstawie tych wyników, jeśli są przydatne. Nie wymyślaj faktów ani źródeł. Przy twierdzeniach opartych na wynikach oznacz źródło numerem [1], [2] itd. Jeśli wyniki nie wystarczają, powiedz to.\n\n" + searchContext
            });
          }
        } catch (searchError) {
          sources = [];
        }
      }
      const result = await env.AI.run(MODEL, {
        messages, max_completion_tokens: 1400, temperature: 0.7,
        chat_template_kwargs: { enable_thinking: false }, response_format: { type: "text" }
      });
      const choice = result?.choices?.[0], content = choice?.message?.content;
      const candidates = [result?.response, result?.output_text, result?.text, content,
        Array.isArray(content) ? content.map(p => typeof p?.text === "string" ? p.text : "").join("\\n") : "",
        choice?.text, result?.result?.response, result?.result?.output_text];
      const answer = candidates.find(v => typeof v === "string" && v.trim())?.trim() || "";
      if (!answer) return json({ error: "Model AI zwrócił pustą odpowiedź." }, 502, cors);
      return json({ text: answer, sources }, 200, cors);
    } catch (error) {
      return json({ error: "Błąd serwera: " + (typeof error?.message === "string" ? error.message.slice(0, 200) : "Nieznany błąd") }, 500, cors);
    }
  }
};
