const MODEL = "@cf/zai-org/glm-4.7-flash";
const GRAPH_VERSION = "v26.0";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

async function hmacSha256Hex(secret, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function isEnabled(env) {
  const row = await env.DB.prepare("SELECT enabled FROM whatsapp_config WHERE id=1").first();
  return Number(row?.enabled || 0) === 1;
}

function isAdmin(request, env) {
  const expected = String(env.WHATSAPP_ADMIN_TOKEN || "");
  const header = request.headers.get("Authorization") || "";
  const supplied = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return expected.length >= 32 && constantTimeEqual(supplied, expected);
}

async function generateReply(env, userText) {
  if (!env.AI || typeof env.AI.run !== "function") throw new Error("Workers AI is unavailable.");
  const result = await env.AI.run(MODEL, {
    messages: [
      {
        role: "system",
        content: "Jesteś KosmitaAI — przyjaznym, pomocnym asystentem. Odpowiadaj naturalnie w języku użytkownika, jasno i zgodnie z zasadami bezpieczeństwa. Dopasuj długość odpowiedzi do pytania. Nie udawaj, że masz dostęp do funkcji, których nie używasz."
      },
      { role: "user", content: userText.slice(0, 4000) }
    ],
    max_completion_tokens: 1200,
    temperature: 0.7,
    chat_template_kwargs: { enable_thinking: false },
    response_format: { type: "text" }
  });
  const choice = result?.choices?.[0];
  const content = choice?.message?.content;
  const candidates = [
    result?.response,
    result?.output_text,
    result?.text,
    content,
    Array.isArray(content) ? content.map(part => typeof part?.text === "string" ? part.text : "").join("\n") : "",
    choice?.text,
    result?.result?.response,
    result?.result?.output_text
  ];
  const answer = candidates.find(value => typeof value === "string" && value.trim())?.trim();
  if (!answer) throw new Error("The AI model returned an empty answer.");
  return answer.slice(0, 4000);
}

async function sendWhatsAppText(env, to, body) {
  const version = String(env.WHATSAPP_API_VERSION || GRAPH_VERSION).replace(/[^a-zA-Z0-9.]/g, "");
  const endpoint = "https://graph.facebook.com/" + version + "/" +
    encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID) + "/messages";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + env.WHATSAPP_ACCESS_TOKEN,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: String(body).slice(0, 4000) }
    })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("WhatsApp send failed:", response.status, String(result?.error?.message || "Unknown API error").slice(0, 180));
    throw new Error("WhatsApp message could not be sent.");
  }
}

async function processIncomingMessage(env, message) {
  const messageId = String(message?.id || "");
  const sender = String(message?.from || "");
  const text = message?.type === "text" ? String(message?.text?.body || "").trim() : "";
  if (!messageId || !sender || !text) return;

  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO whatsapp_processed_messages (message_id, received_at) VALUES (?, ?)"
  ).bind(messageId, Date.now()).run();
  if (!inserted?.meta?.changes) return;

  try {
    const answer = await generateReply(env, text);
    await sendWhatsAppText(env, sender, answer);
  } catch (error) {
    console.error("WhatsApp message processing failed:", error?.message || error);
  }
}

async function receiveWebhook(request, env, ctx) {
  if (!env.WHATSAPP_APP_SECRET) return json({ error: "WhatsApp webhook signature secret is not configured." }, 503);
  const rawBody = await request.text();
  const signature = request.headers.get("X-Hub-Signature-256") || "";
  const expected = "sha256=" + await hmacSha256Hex(env.WHATSAPP_APP_SECRET, rawBody);
  if (!constantTimeEqual(signature, expected)) return json({ error: "Invalid webhook signature." }, 401);

  let payload;
  try { payload = JSON.parse(rawBody); } catch (_) { return json({ error: "Invalid JSON." }, 400); }
  if (payload?.object !== "whatsapp_business_account") return json({ ok: true, ignored: true });

  if (!(await isEnabled(env))) return json({ ok: true, disabled: true });
  if (!ctx || typeof ctx.waitUntil !== "function") return json({ error: "Background tasks are unavailable." }, 503);

  const tasks = [];
  for (const entry of (Array.isArray(payload.entry) ? payload.entry : [])) {
    for (const change of (Array.isArray(entry?.changes) ? entry.changes : [])) {
      const value = change?.value || {};
      const receivedPhoneId = String(value?.metadata?.phone_number_id || "");
      if (receivedPhoneId && receivedPhoneId !== String(env.WHATSAPP_PHONE_NUMBER_ID || "")) continue;
      for (const message of (Array.isArray(value.messages) ? value.messages : [])) {
        tasks.push(processIncomingMessage(env, message));
      }
    }
  }
  ctx.waitUntil(Promise.allSettled(tasks));
  return json({ ok: true });
}

export async function handleWhatsAppRequest(request, env, ctx, url, cors = {}) {
  if (url.pathname === "/whatsapp/webhook" && request.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token") || "";
    const challenge = url.searchParams.get("hub.challenge") || "";
    if (!env.WHATSAPP_VERIFY_TOKEN) return new Response("WhatsApp verify token is not configured.", { status: 503 });
    if (mode === "subscribe" && constantTimeEqual(token, String(env.WHATSAPP_VERIFY_TOKEN))) {
      return new Response(challenge, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }
    return new Response("Forbidden", { status: 403 });
  }

  if (url.pathname === "/whatsapp/webhook" && request.method === "POST") {
    return receiveWebhook(request, env, ctx);
  }

  if (url.pathname === "/whatsapp/admin/status" && request.method === "GET") {
    if (!isAdmin(request, env)) return json({ error: "Unauthorized." }, 401, cors);
    return json({
      enabled: await isEnabled(env),
      configured: Boolean(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID &&
        env.WHATSAPP_VERIFY_TOKEN && env.WHATSAPP_APP_SECRET)
    }, 200, cors);
  }

  if (url.pathname === "/whatsapp/admin/toggle" && request.method === "POST") {
    if (!isAdmin(request, env)) return json({ error: "Unauthorized." }, 401, cors);
    const body = await request.json().catch(() => ({}));
    if (typeof body.enabled !== "boolean") return json({ error: "The enabled field must be a boolean." }, 400, cors);
    if (body.enabled && !(env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID &&
      env.WHATSAPP_VERIFY_TOKEN && env.WHATSAPP_APP_SECRET)) {
      return json({ error: "Najpierw skonfiguruj wymagane sekrety WhatsApp w Cloudflare Workers." }, 400, cors);
    }
    await env.DB.prepare(
      "INSERT INTO whatsapp_config (id, enabled, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET enabled=excluded.enabled, updated_at=excluded.updated_at"
    ).bind(body.enabled ? 1 : 0, Date.now()).run();
    return json({ enabled: body.enabled }, 200, cors);
  }

  return null;
}
