import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

// The AI model behind the assistant. OpenAI when OPENAI_API_KEY is set, else Google Gemini
// (GEMINI_API_KEY) through its OpenAI-compatible endpoint. Only the question and book
// passages are ever sent: never patient data.
function provider() {
  if (env.openaiApiKey) {
    return { name: 'openai', base: 'https://api.openai.com/v1', key: env.openaiApiKey,
      chat: [env.chatModel], embed: env.embeddingModel, batch: 64 };
  }
  return { name: 'gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', key: env.geminiApiKey,
    chat: [env.geminiChatModel, env.geminiFallbackModel].filter(Boolean), embed: env.geminiEmbeddingModel, dims: 768, batch: 20 };
}

export const aiConfigured = () => !!(env.openaiApiKey || env.geminiApiKey);
export const embeddingModel = () => provider().embed;
export const embedBatchSize = () => provider().batch;
// lowest meaning-similarity for a passage to count as relevant (differs per embedding model)
export const minScore = () => (env.openaiApiKey ? env.aiMinScore : env.geminiMinScore);

async function post(p, path, body, attempt = 1) {
  const res = await fetch(`${p.base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
    body: JSON.stringify(body),
  });
  // Busy or rate-limited: wait and try again (longer waits for Gemini's per-minute free quota).
  if ((res.status === 429 || res.status >= 500) && attempt < (p.name === 'gemini' ? 5 : 4)) {
    const wait = p.name === 'gemini' && res.status === 429 ? 15000 * attempt : 800 * 2 ** attempt;
    await new Promise((r) => setTimeout(r, wait));
    return post(p, path, body, attempt + 1);
  }
  if (!res.ok) {
    // Log status only: never the request body (may hold clinical questions).
    logger.error('ai request failed', { provider: p.name, path, model: body.model, status: res.status });
    throw Object.assign(new Error(`AI request failed (${res.status})`), { status: 502, upstream: res.status });
  }
  return res.json();
}

export async function embed(texts) {
  const p = provider();
  const body = { model: p.embed, input: texts, ...(p.dims ? { dimensions: p.dims } : {}) };
  const data = await post(p, '/embeddings', body);
  return data.data.sort((a, b) => a.index - b.index).map((d) => Float32Array.from(d.embedding));
}

export async function chat(messages, { temperature = 0.2, maxTokens = 900 } = {}) {
  const p = provider();
  let lastError;
  for (const model of p.chat) {   // fall back to a second model if the first is unavailable
    try {
      const data = await post(p, '/chat/completions', { model, messages, temperature, max_tokens: maxTokens });
      const text = data.choices?.[0]?.message?.content;
      if (typeof text === 'string' && text.trim()) return text.trim();
      lastError = Object.assign(new Error('AI returned an empty answer'), { status: 502 });
    } catch (e) { lastError = e; }
  }
  throw lastError;
}
