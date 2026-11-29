![Logo](./logo.png)
# Token-Zähler (Cloudflare Worker)

Zeigt, wie viele Tokens ein Text bei verschiedenen Modellen ergibt. Die Ergebnisse stehen in drei Spalten: OpenAI, Google und Claude.

| Anbieter | Modelle | Zählung | Secret nötig |
| --- | --- | --- | --- |
| OpenAI | GPT-5, GPT-4.1, GPT-4o, GPT-4o mini, o3, GPT-4 | lokal im Worker (tiktoken) | nein |
| Google | Gemini 4, 3.8, 3.6, 3.5, 3.1, 3 | Googles countTokens-Endpunkt | `GEMINI_API_KEY` |
| Anthropic (Claude) | Claude Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5 | Anthropic count_tokens-Endpunkt | `ANTHROPIC_API_KEY` |

Anbieter ohne gesetzten Schlüssel werden nicht angezeigt.

Hinweis: Claude und Gemini zählen über die API, jede Zählung ist ein Aufruf beim Anbieter. Bei neueren Claude-Modellen (ab Opus 4.7) liefert derselbe Text laut Anthropic rund 30 % mehr Tokens als bei älteren Modellen.

## Einrichtung

1. Abhängigkeiten installieren: `npm install`
2. Bei Cloudflare anmelden: `npx wrangler login`
3. Optional Schlüssel setzen:
   - `npx wrangler secret put GEMINI_API_KEY`
   - `npx wrangler secret put ANTHROPIC_API_KEY`
4. Lokal testen: `npm run dev`
5. Veröffentlichen: `npm run deploy`

## API

```bash
curl -X POST https://<dein-worker>.workers.dev/api/count \
  -H "content-type: application/json" \
  -d '{"text":"Hallo Welt","models":["gpt-4o","claude-opus-5-5"]}'
```

`models` ist optional. `GET /api/models` listet alle Modelle mit dem Feld `available`, das angibt, ob der Anbieter konfiguriert ist.

## Hinweise

- **Zugriffsschutz:** Gemini- und Claude-Zählungen kosten API-Kontingent. Schütze den Worker über Cloudflare Access, bevor du ihn öffentlich machst.
- **Modellliste:** Modell-IDs stehen oben in `src/index.js`. Modelle ändern sich häufig, bitte gelegentlich gegen die Anbieter-Dokumentation prüfen.
- **Chat-Overhead:** Die Zählung umfasst nur den Text. Rollen, Nachrichtenformatierung und Tool-Definitionen erhöhen die tatsächliche Eingabe.
