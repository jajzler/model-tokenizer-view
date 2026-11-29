import { encode as encodeO200k } from "gpt-tokenizer/encoding/o200k_base";
import { encode as encodeCl100k } from "gpt-tokenizer/encoding/cl100k_base";

// Each model has a provider. Providers without an API key are hidden.
//   local:  counted inside the Worker (no key needed)
//   gemini: counted via Google's countTokens endpoint (GEMINI_API_KEY)
//   claude: counted via Anthropic's count_tokens endpoint (ANTHROPIC_API_KEY)
const MODELS = [
  { id: "gpt-5", label: "GPT-5", provider: "OpenAI", kind: "local", encoding: "o200k_base" },
  { id: "gpt-4.1", label: "GPT-4.1", provider: "OpenAI", kind: "local", encoding: "o200k_base" },
  { id: "gpt-4o", label: "GPT-4o", provider: "OpenAI", kind: "local", encoding: "o200k_base" },
  { id: "gpt-4o-mini", label: "GPT-4o mini", provider: "OpenAI", kind: "local", encoding: "o200k_base" },
  { id: "o3", label: "o3", provider: "OpenAI", kind: "local", encoding: "o200k_base" },
  { id: "gpt-4", label: "GPT-4 (cl100k)", provider: "OpenAI", kind: "local", encoding: "cl100k_base" },
  { id: "gpt-6.2-astra", label: "GPT-6.2 Astra", provider: "OpenAI", kind: "openai" },
  { id: "gpt-6.2-sol", label: "GPT-6.2 Sol", provider: "OpenAI", kind: "openai" },
  { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", provider: "OpenAI", kind: "openai" },
  { id: "gpt-6-luna", label: "GPT-6 Luna", provider: "OpenAI", kind: "openai" },

  { id: "gemini-4-carbon", label: "Gemini 4 Carbon", provider: "Google", kind: "gemini" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon", provider: "Google", kind: "gemini" },
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", provider: "Google", kind: "gemini" },
  { id: "gemini-4-argon", label: "Gemini 4 Argon", provider: "Google", kind: "gemini" },
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", provider: "Google", kind: "gemini" },
  { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash", provider: "Google", kind: "gemini" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", provider: "Google", kind: "gemini" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", provider: "Google", kind: "gemini" },
  { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (Preview)", provider: "Google", kind: "gemini" },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash (Preview)", provider: "Google", kind: "gemini" },

  { id: "claude-fable-5-2", label: "Claude Fable 5.2", provider: "Anthropic", kind: "claude" },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", provider: "Anthropic", kind: "claude" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", provider: "Anthropic", kind: "claude" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", provider: "Anthropic", kind: "claude" },
];

const MAX_CHARS = 200_000;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

function hasKey(model, env) {
  if (model.kind === "gemini") return Boolean(env.GEMINI_API_KEY);
  if (model.kind === "claude") return Boolean(env.ANTHROPIC_API_KEY);
  return true;
}

function countOpenAI(text, encoding) {
  const encode = encoding === "cl100k_base" ? encodeCl100k : encodeO200k;
  return encode(text).length;
}

async function countGemini(model, text, apiKey) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:countTokens`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }] }),
    },
  );
  if (!res.ok) throw new Error(`Gemini API antwortet mit ${res.status}`);
  const data = await res.json();
  if (typeof data.totalTokens !== "number") throw new Error("Unerwartete Antwort");
  return data.totalTokens;
}

async function countClaude(model, text, apiKey) {
  const res = await fetch("https://api.anthropic.com/v1/messages/count_tokens", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2026-10-21",
    },
    body: JSON.stringify({ model, messages: [{ role: "user", content: text }] }),
  });
  if (!res.ok) throw new Error(`Anthropic API antwortet mit ${res.status}`);
  const data = await res.json();
  if (typeof data.input_tokens !== "number") throw new Error("Unerwartete Antwort");
  return data.input_tokens;
}

async function countOne(model, text, env) {
  const base = { id: model.id, label: model.label, provider: model.provider, exact: true };
  try {
    if (model.kind === "local") {
      return { ...base, tokens: countOpenAI(text, model.encoding), error: null };
    }
    if (model.kind === "gemini") {
      return { ...base, tokens: await countGemini(model.id, text, env.GEMINI_API_KEY), error: null };
    }
    return { ...base, tokens: await countClaude(model.id, text, env.ANTHROPIC_API_KEY), error: null };
  } catch (err) {
    return { ...base, tokens: null, error: err.message };
  }
}

async function countAll(text, selectedIds, env) {
  // Only models whose provider is configured are counted and shown.
  const models = MODELS.filter(
    (m) => (!selectedIds || selectedIds.includes(m.id)) && hasKey(m, env),
  );
  return Promise.all(models.map((m) => countOne(m, text, env)));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/models" && request.method === "GET") {
      return json({
        models: MODELS.map((m) => ({
          id: m.id,
          label: m.label,
          provider: m.provider,
          available: hasKey(m, env),
        })),
      });
    }

    if (url.pathname === "/api/count") {
      if (request.method !== "POST") return json({ error: "Nur POST erlaubt" }, 405);

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "Ungültiges JSON" }, 400);
      }

      const text = body?.text;
      if (typeof text !== "string") return json({ error: 'Feld "text" fehlt' }, 400);
      if (text.length > MAX_CHARS) {
        return json({ error: `Text ist zu lang (max. ${MAX_CHARS} Zeichen)` }, 413);
      }

      const selected = Array.isArray(body.models) ? body.models : null;
      const results = await countAll(text, selected, env);
      return json({ chars: text.length, results });
    }

    return env.ASSETS.fetch(request);
  },
};
