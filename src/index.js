import { encode as encodeO200k } from "gpt-tokenizer/encoding/o200k_base";
import { encode as encodeCl100k } from "gpt-tokenizer/encoding/cl100k_base";

// OpenAI models are counted locally with the official tiktoken encodings.
const OPENAI_MODELS = [
  { id: "gpt-5", label: "GPT-5", encoding: "o200k_base" },
  { id: "gpt-4.1", label: "GPT-4.1", encoding: "o200k_base" },
  { id: "gpt-4o", label: "GPT-4o", encoding: "o200k_base" },
  { id: "gpt-4o-mini", label: "GPT-4o mini", encoding: "o200k_base" },
  { id: "o3", label: "o3", encoding: "o200k_base" },
  { id: "gpt-4", label: "GPT-4 (cl100k)", encoding: "cl100k_base" },
];

// Gemini models are counted by Google's countTokens endpoint (needs GEMINI_API_KEY).
const GEMINI_MODELS = [
  { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
];

const MAX_CHARS = 200_000;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

function countOpenAI(text, encoding) {
  const encode = encoding === "cl100k_base" ? encodeCl100k : encodeO200k;
  return encode(text).length;
}

async function countGemini(model, text, apiKey) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:countTokens`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text }] }],
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini API antwortet mit ${res.status}`);
  const data = await res.json();
  if (typeof data.totalTokens !== "number") throw new Error("Unerwartete Antwort");
  return data.totalTokens;
}

async function countAll(text, selectedIds, env) {
  const wanted = (m) => !selectedIds || selectedIds.includes(m.id);

  const openai = OPENAI_MODELS.filter(wanted).map((m) => {
    try {
      return { ...m, provider: "OpenAI", exact: true, tokens: countOpenAI(text, m.encoding), error: null };
    } catch (err) {
      return { ...m, provider: "OpenAI", exact: true, tokens: null, error: err.message };
    }
  });

  const gemini = await Promise.all(
    GEMINI_MODELS.filter(wanted).map(async (m) => {
      const base = { ...m, provider: "Google", exact: true };
      if (!env.GEMINI_API_KEY) {
        return { ...base, tokens: null, error: "GEMINI_API_KEY ist nicht gesetzt" };
      }
      try {
        return { ...base, tokens: await countGemini(m.id, text, env.GEMINI_API_KEY), error: null };
      } catch (err) {
        return { ...base, tokens: null, error: err.message };
      }
    }),
  );

  return [...openai, ...gemini];
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/models" && request.method === "GET") {
      return json({
        models: [...OPENAI_MODELS, ...GEMINI_MODELS].map(({ id, label }) => ({ id, label })),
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
