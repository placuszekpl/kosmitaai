export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Dozwolone jest tylko POST." });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "AI nie jest jeszcze skonfigurowane. Administrator musi dodać GEMINI_API_KEY w ustawieniach serwera." });
  try {
    const contents = req.body?.contents;
    if (!Array.isArray(contents) || contents.length === 0) return res.status(400).json({ error: "Brak wiadomości." });
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents, generationConfig: { temperature: 0.8, maxOutputTokens: 1200 } })
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ error: data.error?.message || "Błąd usługi AI." });
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    return res.status(200).json({ text });
  } catch {
    return res.status(500).json({ error: "Wystąpił błąd serwera. Spróbuj ponownie." });
  }
}