const MODEL = "@cf/zai-org/glm-4.7-flash";
const ALLOWED_ORIGINS = new Set(["https://kosmitaai.vercel.app", "http://localhost:3000"]);

const SNAP_REDIRECT_URI = "https://kosmitaai.vercel.app/snapchat/callback/";
const SNAP_AUTH_URL = "https://accounts.snapchat.com/accounts/oauth2/auth";
const SNAP_TOKEN_URL = "https://accounts.snapchat.com/accounts/oauth2/token";
const SNAP_ME_URL = "https://kit.snapchat.com/v1/me";
const SESSION_DAYS = 30;

function corsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.has(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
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
  const rows = await env.DB.prepare(
    "SELECT id, title, contents, updated FROM snap_conversations WHERE user_id=? ORDER BY updated DESC LIMIT 100"
  ).bind(user.id).all();
  const conversations = (rows.results || []).map(row => {
    let contents = [];
    try { contents = JSON.parse(row.contents); } catch (_) {}
    return { id: row.id, title: row.title, contents: Array.isArray(contents) ? contents : [], updated: row.updated };
  });
  return json({ conversations }, 200, cors);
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
      "WHERE excluded.updated >= snap_conversations.updated"
    ).bind(c.id, user.id, title, contents, updated).run();
    saved++;
  }
  return json({ ok: true, saved }, 200, cors);
}

function makeInviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
}
async function getRoomMembership(env, roomId, userId) {
  return env.DB.prepare(
    "SELECT role FROM shared_room_members WHERE room_id=? AND user_id=?"
  ).bind(roomId, userId).first();
}
async function listSharedRoomsRoute(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się przez Google lub Snapchat, aby korzystać ze wspólnych rozmów." }, 401, cors);
  const rows = await env.DB.prepare(
    "SELECT r.id, r.title, r.invite_code, r.owner_id, r.created_at, r.updated_at, m.role, " +
    "(SELECT COUNT(*) FROM shared_room_members cm WHERE cm.room_id=r.id) AS member_count, " +
    "(SELECT content FROM shared_room_messages msg WHERE msg.room_id=r.id ORDER BY msg.created_at DESC LIMIT 1) AS last_message " +
    "FROM shared_rooms r JOIN shared_room_members m ON m.room_id=r.id " +
    "WHERE m.user_id=? ORDER BY r.updated_at DESC LIMIT 100"
  ).bind(user.id).all();
  const rooms = (rows.results || []).map(row => ({
    id: row.id, title: row.title, invite_code: row.invite_code, owner_id: row.owner_id,
    role: row.role, member_count: row.member_count, created_at: row.created_at,
    updated_at: row.updated_at, last_message: String(row.last_message || "").slice(0, 64)
  }));
  return json({ rooms }, 200, cors);
}
async function createSharedRoomRoute(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby utworzyć wspólny pokój." }, 401, cors);
  const body = await request.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.trim().slice(0, 60) : "";
  if (title.length < 2) return json({ error: "Nazwa pokoju musi mieć co najmniej 2 znaki." }, 400, cors);
  const roomId = randomToken(16);
  const inviteCode = makeInviteCode();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO shared_rooms (id, owner_id, title, invite_code, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(roomId, user.id, title, inviteCode, now, now),
    env.DB.prepare(
      "INSERT INTO shared_room_members (room_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)"
    ).bind(roomId, user.id, now)
  ]);
  return json({ room: {
    id: roomId, title, invite_code: inviteCode, owner_id: user.id,
    role: "owner", member_count: 1, created_at: now, updated_at: now
  } }, 201, cors);
}
async function joinSharedRoomRoute(request, env, cors) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby dołączyć do pokoju." }, 401, cors);
  const body = await request.json().catch(() => ({}));
  const inviteCode = typeof body.inviteCode === "string"
    ? body.inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20) : "";
  if (inviteCode.length < 6) return json({ error: "Wpisz prawidłowy kod zaproszenia." }, 400, cors);
  const room = await env.DB.prepare(
    "SELECT id, title, invite_code, owner_id, created_at, updated_at FROM shared_rooms WHERE invite_code=?"
  ).bind(inviteCode).first();
  if (!room) return json({ error: "Nie znaleziono pokoju z takim kodem." }, 404, cors);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO shared_room_members (room_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)"
  ).bind(room.id, user.id, Date.now()).run();
  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS member_count FROM shared_room_members WHERE room_id=?"
  ).bind(room.id).first();
  return json({ room: {
    ...room, role: room.owner_id === user.id ? "owner" : "member",
    member_count: count?.member_count || 1
  } }, 200, cors);
}
async function listSharedRoomMessagesRoute(request, env, cors, roomId) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby odczytać wspólną rozmowę." }, 401, cors);
  const membership = await getRoomMembership(env, roomId, user.id);
  if (!membership) return json({ error: "Nie masz dostępu do tego pokoju." }, 403, cors);
  const rows = await env.DB.prepare(
    "SELECT id, user_id, display_name, role, content, created_at FROM (" +
    "SELECT id, user_id, display_name, role, content, created_at FROM shared_room_messages " +
    "WHERE room_id=? ORDER BY created_at DESC LIMIT 100) ORDER BY created_at ASC"
  ).bind(roomId).all();
  return json({ messages: rows.results || [] }, 200, cors);
}
async function sendSharedRoomMessageRoute(request, env, cors, roomId) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby wysłać wiadomość." }, 401, cors);
  const membership = await getRoomMembership(env, roomId, user.id);
  if (!membership) return json({ error: "Nie masz dostępu do tego pokoju." }, 403, cors);
  const body = await request.json().catch(() => ({}));
  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content) return json({ error: "Wiadomość nie może być pusta." }, 400, cors);
  if (content.length > 4000) return json({ error: "Wiadomość może mieć maksymalnie 4000 znaków." }, 413, cors);
  const message = {
    id: randomToken(12), user_id: user.id,
    display_name: String(user.display_name || "Użytkownik").slice(0, 120),
    role: "user", content, created_at: Date.now()
  };
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO shared_room_messages (id, room_id, user_id, display_name, role, content, created_at) VALUES (?, ?, ?, ?, 'user', ?, ?)"
    ).bind(message.id, roomId, message.user_id, message.display_name, message.content, message.created_at),
    env.DB.prepare("UPDATE shared_rooms SET updated_at=? WHERE id=?").bind(message.created_at, roomId)
  ]);
  return json({ message }, 201, cors);
}
async function askSharedRoomAIRoute(request, env, cors, roomId) {
  const user = await requireUser(request, env);
  if (!user) return json({ error: "Zaloguj się, aby zapytać KosmitaAI w pokoju." }, 401, cors);
  const membership = await getRoomMembership(env, roomId, user.id);
  if (!membership) return json({ error: "Nie masz dostępu do tego pokoju." }, 403, cors);
  if (!env.AI || typeof env.AI.run !== "function") return json({ error: "KosmitaAI jest teraz niedostępny." }, 503, cors);
  const room = await env.DB.prepare("SELECT title FROM shared_rooms WHERE id=?").bind(roomId).first();
  if (!room) return json({ error: "Pokój nie istnieje." }, 404, cors);
  const rows = await env.DB.prepare(
    "SELECT display_name, role, content FROM shared_room_messages WHERE room_id=? ORDER BY created_at DESC LIMIT 20"
  ).bind(roomId).all();
  const history = (rows.results || []).reverse().map(row => ({
    role: row.role === "assistant" ? "assistant" : "user",
    content: (row.role === "assistant" ? "KosmitaAI" : String(row.display_name || "Użytkownik")) +
      ": " + String(row.content || "").slice(0, 3000)
  })).filter(message => message.content.trim());
  if (!history.length) return json({ error: "Najpierw napiszcie wiadomość w pokoju." }, 400, cors);
  const result = await env.AI.run(MODEL, {
    messages: [
      { role: "system", content: "Jesteś KosmitaAI w pokoju grupowym o nazwie „" +
        String(room.title || "Wspólna rozmowa").slice(0, 60) +
        "”. Odpowiadasz wszystkim uczestnikom. Rozpoznawaj, kto napisał daną wiadomość. Odpowiadaj po polsku, naturalnie i zwięźle. Nie udawaj uczestnika. Jeśli pytanie jest skierowane do konkretnej osoby, nie odpowiadaj w jej imieniu." },
      ...history
    ],
    max_completion_tokens: 1200, temperature: 0.7,
    chat_template_kwargs: { enable_thinking: false }, response_format: { type: "text" }
  });
  const choice = result?.choices?.[0], candidate = choice?.message?.content;
  const answer = [result?.response, result?.output_text, result?.text, candidate,
    Array.isArray(candidate) ? candidate.map(part => typeof part?.text === "string" ? part.text : "").join("\\n") : "",
    choice?.text, result?.result?.response].find(value => typeof value === "string" && value.trim())?.trim() || "";
  if (!answer) return json({ error: "KosmitaAI zwrócił pustą odpowiedź." }, 502, cors);
  const message = {
    id: randomToken(12), user_id: null, display_name: "KosmitaAI",
    role: "assistant", content: answer.slice(0, 12000), created_at: Date.now()
  };
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO shared_room_messages (id, room_id, user_id, display_name, role, content, created_at) VALUES (?, ?, NULL, 'KosmitaAI', 'assistant', ?, ?)"
    ).bind(message.id, roomId, message.content, message.created_at),
    env.DB.prepare("UPDATE shared_rooms SET updated_at=? WHERE id=?").bind(message.created_at, roomId)
  ]);
  return json({ message }, 200, cors);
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (origin && cors["Access-Control-Allow-Origin"] === "null") return json({ error: "Niedozwolone źródło żądania." }, 403, cors);

    try {
      if (url.pathname === "/transcribe" && request.method === "POST") return await transcribeAudioRoute(request, env, cors);
      if (url.pathname === "/analyze" && request.method === "POST") {
        if (!env.AI || typeof env.AI.run !== "function") return json({error:"Analiza plików nie jest dostępna."},503,cors);
        const form=await request.formData(); const file=form.get("file");
        if (!(file instanceof File) || !file.size) return json({error:"Nie otrzymałem pliku."},400,cors);
        if (file.size>5*1024*1024) return json({error:"Plik przekracza limit 5 MB."},413,cors);
        if (file.type.startsWith("image/")) {
          const bytes=new Uint8Array(await file.arrayBuffer());
          const result=await env.AI.run("@cf/llava-hf/llava-1.5-7b-hf",{image:Array.from(bytes),prompt:"Opisz obraz po polsku, bez zgadywania niewidocznych szczegółów."});
          return json({text:String(result?.description||result?.response||result?.text||"Nie udało się odczytać obrazu.").slice(0,12000)},200,cors);
        }
        if (/\.(txt|md|csv|json)$/i.test(file.name)) return json({text:(await file.text()).slice(0,12000)},200,cors);
        return json({error:"Obsługiwane formaty: zdjęcia, TXT, MD, CSV i JSON. PDF nie jest jeszcze obsługiwany."},415,cors);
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
      if (url.pathname === "/auth/logout" && request.method === "POST") return await logoutRoute(request, env, cors);
      if (url.pathname === "/conversations" && request.method === "GET") return await listConversationsRoute(request, env, cors);
      if (url.pathname === "/conversations" && request.method === "PUT") return await saveConversationsRoute(request, env, cors);
      if (url.pathname === "/rooms" && request.method === "GET") return await listSharedRoomsRoute(request, env, cors);
      if (url.pathname === "/rooms" && request.method === "POST") return await createSharedRoomRoute(request, env, cors);
      if (url.pathname === "/rooms/join" && request.method === "POST") return await joinSharedRoomRoute(request, env, cors);
      const sharedRoomMatch = url.pathname.match(/^\\/rooms\\/([a-f0-9]{32})\\/(messages|ask)$/);
      if (sharedRoomMatch && sharedRoomMatch[2] === "messages" && request.method === "GET") {
        return await listSharedRoomMessagesRoute(request, env, cors, sharedRoomMatch[1]);
      }
      if (sharedRoomMatch && sharedRoomMatch[2] === "messages" && request.method === "POST") {
        return await sendSharedRoomMessageRoute(request, env, cors, sharedRoomMatch[1]);
      }
      if (sharedRoomMatch && sharedRoomMatch[2] === "ask" && request.method === "POST") {
        return await askSharedRoomAIRoute(request, env, cors, sharedRoomMatch[1]);
      }
      if (url.pathname !== "/" && url.pathname !== "/chat" ) return json({ error: "Nie znaleziono endpointu." }, 404, cors);
      if (request.method !== "POST") return json({ error: "Dozwolone jest tylko POST." }, 405, cors);

      const body = await request.json();
      const contents = body?.contents;
      if (!Array.isArray(contents) || !contents.length) return json({ error: "Napisz najpierw wiadomość." }, 400, cors);
      if (contents.length > 20) return json({ error: "Rozmowa jest za długa. Rozpocznij nową." }, 400, cors);
      if (!env.AI || typeof env.AI.run !== "function") return json({ error: "Brak bindingu Workers AI (AI)." }, 503, cors);
      const personality = typeof body.personality === "string" && PERSONALITIES[body.personality] ? body.personality : "friendly";
      const customStyle = typeof body.customPersonality === "string" ? body.customPersonality.trim().slice(0, 500) : "";
      const messages = [
        { role: "system", content: "Jesteś Kosmita AI, pomocnym asystentem. Odpowiadaj po polsku i zgodnie z zasadami bezpieczeństwa. " + PERSONALITIES[personality] + (customStyle ? " Dodatkowy styl użytkownika: " + customStyle : "") },
        ...contents.map(item => ({
          role: item.role === "model" || item.role === "assistant" ? "assistant" : "user",
          content: Array.isArray(item.parts) ? item.parts.map(p => typeof p.text === "string" ? p.text : "").join("\\n").slice(0, 6000) : String(item.content || "").slice(0, 6000)
        })).filter(m => m.content.trim())
      ];
      if (messages.length < 2) return json({ error: "Wiadomość jest pusta." }, 400, cors);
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
