const MODEL = "@cf/zai-org/glm-4.7-flash";
const ALLOWED_ORIGIN = /^https:\/\/(?:[a-z0-9-]+\.)*vercel\.app$/i;

function corsHeaders(origin) {
  const allowed = !origin || ALLOWED_ORIGIN.test(origin) || origin === "http://localhost:3000";
  return {
    "Access-Control-Allow-Origin": !origin ? "*" : (allowed ? origin : "null"),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin);

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return json({ error: "Dozwolone jest tylko POST." }, 405, cors);
    if (cors["Access-Control-Allow-Origin"] === "null") return json({ error: "Niedozwolone źródło żądania." }, 403, cors);

    try {
      const body = await request.json();
      const contents = body?.contents;
      if (!Array.isArray(contents) || contents.length === 0) return json({ error: "Napisz najpierw wiadomość." }, 400, cors);
      if (contents.length > 20) return json({ error: "Rozmowa jest za długa. Rozpocznij nową." }, 400, cors);
      if (!env.AI || typeof env.AI.run !== "function") {
        return json({ error: "Cloudflare Worker nie ma podłączonego bindingu Workers AI (AI)." }, 503, cors);
      }

      const messages = [
        { role: "system", content: "Jesteś Kosmita AI, pomocnym asystentem. Odpowiadaj po polsku, jasno, życzliwie i zgodnie z zasadami bezpieczeństwa." },
        ...contents.map((item) => ({
          role: item.role === "model" || item.role === "assistant" ? "assistant" : "user",
          content: Array.isArray(item.parts)
            ? item.parts.map((part) => typeof part.text === "string" ? part.text : "").join("\n").slice(0, 6000)
            : String(item.content || "").slice(0, 6000)
        })).filter((item) => item.content.trim())
      ];

      if (messages.length < 2) return json({ error: "Wiadomość jest pusta." }, 400, cors);

      const result = await env.AI.run(MODEL, {
        messages,
        max_completion_tokens: 1400,
        temperature: 0.7,
        chat_template_kwargs: { enable_thinking: false },
        response_format: { type: "text" }
      });

      const choice = result?.choices?.[0];
      const messageContent = choice?.message?.content;
      const candidates = [
        result?.response,
        result?.output_text,
        result?.text,
        messageContent,
        Array.isArray(messageContent) ? messageContent.map(part => typeof part?.text === "string" ? part.text : "").join("\\n") : "",
        choice?.text,
        result?.result?.response,
        result?.result?.output_text
      ];
      const answer = candidates.find(value => typeof value === "string" && value.trim())?.trim() || "";
      if (!answer) {
        return json({
          error: "Model AI zwrócił pustą odpowiedź.",
          diagnostic: { resultKeys: result && typeof result === "object" ? Object.keys(result) : [], choiceKeys: choice && typeof choice === "object" ? Object.keys(choice) : [], finishReason: choice?.finish_reason || null, usage: result?.usage || null }
        }, 502, cors);
      }
      return json({ text: answer }, 200, cors);
    } catch (error) {
      const detail = typeof error?.message === "string" ? error.message.slice(0, 240) : "Nieznany błąd";
      return json({ error: "Błąd Workers AI: " + detail }, 500, cors);
    }
  }
};
