// Server-side proxy for the Gemini API. The API key never reaches the browser.
// Env vars (set in Netlify > Site configuration > Environment variables):
//   GEMINI_API_KEY   required
//   APP_ACCESS_CODE  strongly recommended: shared code the UI must send, stops strangers using your key
//   GEMINI_MODEL     optional, default gemini-2.5-flash
const crypto = require('crypto');

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || '')); const bb = Buffer.from(String(b || ''));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(500, { error: 'GEMINI_API_KEY is not set on the server.' });

  const code = process.env.APP_ACCESS_CODE;
  if (code && !safeEqual(event.headers['x-access-code'], code)) return json(401, { error: 'Access code missing or wrong.' });

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch (e) { return json(400, { error: 'Invalid JSON body.' }); }

  const system = typeof body.system === 'string' ? body.system : '';
  const prompt = typeof body.prompt === 'string' ? body.prompt : '';
  if (!prompt) return json(400, { error: 'prompt is required.' });
  if (prompt.length > 60000 || system.length > 8000) return json(413, { error: 'Prompt too large.' });

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const maxTokens = Math.min(Math.max(parseInt(body.maxTokens, 10) || 2048, 256), 4096);
  const generationConfig = { temperature: 0.3, responseMimeType: 'application/json', maxOutputTokens: maxTokens };
  // Flash models can skip "thinking" for speed, which keeps us inside Netlify's function time limit.
  if (/gemini-2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 };

  const payload = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 24000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || ('Gemini returned HTTP ' + res.status);
      return json(502, { error: msg });
    }
    const cand = data.candidates && data.candidates[0];
    const text = cand && cand.content && cand.content.parts ? cand.content.parts.map((p) => p.text || '').join('') : '';
    if (!text) return json(502, { error: 'Gemini returned no content.' + (data.promptFeedback ? ' (blocked by safety filter)' : '') });
    return json(200, { text, truncated: cand.finishReason === 'MAX_TOKENS' });
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return json(504, { error: aborted ? 'Gemini took too long. Try again or use a smaller input.' : 'Could not reach Gemini.' });
  } finally {
    clearTimeout(timer);
  }
};
