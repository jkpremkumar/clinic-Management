import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const aiConfigured = () => !!env.openaiApiKey;

async function post(path, body, attempt = 1) {
  const res = await fetch(`https://api.openai.com/v1${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.openaiApiKey}` },
    body: JSON.stringify(body),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
    return post(path, body, attempt + 1);
  }
  if (!res.ok) {
    // Log status only: never the request body (may hold clinical questions).
    logger.error('openai request failed', { path, status: res.status });
    throw Object.assign(new Error(`OpenAI request failed (${res.status})`), { status: 502 });
  }
  return res.json();
}

export async function embed(texts) {
  const data = await post('/embeddings', { model: env.embeddingModel, input: texts });
  return data.data.sort((a, b) => a.index - b.index).map((d) => Float32Array.from(d.embedding));
}

export async function chat(messages, { temperature = 0.2, maxTokens = 900 } = {}) {
  const data = await post('/chat/completions', { model: env.chatModel, messages, temperature, max_tokens: maxTokens });
  return data.choices[0].message.content.trim();
}
