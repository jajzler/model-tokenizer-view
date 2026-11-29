# Token-Zähler (Cloudflare Worker)

Zeigt, wie viele Tokens ein Text bei verschiedenen Modellen ergibt.

- **OpenAI** (GPT-5, GPT-4.1, GPT-4o, GPT-4o mini, o3, GPT-4): exakt, lokal im Worker mit den tiktoken-Encodings `o200k_base` und `cl100k_base`.
- **Google Gemini**: exakt über Googles `countTokens`-Endpunkt. Dafür wird ein API-Schlüssel benötigt, und jede Zählung ist ein Aufruf bei Google (kostet ggf. minimal).

## Einrichtung

1. Abhängigkeiten installieren (`npm install`)
2. Bei Cloudflare anmelden (`npx wrangler login`)
3. Optional, nur für Gemini: `npx wrangler secret put GEMINI_API_KEY`
4. Lokal testen: `npm run dev`
5. Veröffentlichen: `npm run deploy`

## API

```bash
curl -X POST https://<dein-worker>.workers.dev/api/count \
  -H "content-type: application/json" \
  -d '{"text":"Hallo Welt","models":["gpt-4o","gemini-2.5-flash"]}'
```

`models` ist optional; ohne Angabe werden alle Modelle gezählt.

## Hinweise

- **Zugriffsschutz:** Die Gemini-Zählung kostet API-Kontingent. Schütze den Worker über Cloudflare Access (Zero Trust), bevor du ihn öffentlich machst.
- **Modellliste:** Modell-IDs stehen in `src/index.js`. Neue Modelle dort ergänzen; Gemini-IDs ändern sich häufiger.
- **Chat-Overhead:** Die Zählung umfasst nur den Text. Rollen, Nachrichtenformatierung und Tool-Definitionen erhöhen die tatsächliche Eingabe.
