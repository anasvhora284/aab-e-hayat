# Aab-e-Hayat Reading Edition

An offline, installable (PWA) reading site for the 145-chapter *Aab-e-Hayat* Roman English/Hinglish fan translation by Miss__Khan.

## Layout

- `site/` — static PWA, no build step. `data.js` holds the book.
  - `sw.js` precaches the whole book, so it works offline after the first visit (stale-while-revalidate: updates show on the next launch).
  - `manifest.webmanifest` + `icons/` make it installable ("Add to Home screen" / "Install app").
- `pipeline/` — turns raw Wattpad HTML into `site/data.js`.
  - `agy_pipeline.py` — LLM narration/dialogue segmentation via the `agy` CLI, parallel, cached per chapter in `agy_chapters/NNN.json`.
  - `build_site_data.py` — builds `site/data.js` from the caches (falls back to the heuristic `data_preview.json` for missing chapters).
  - `build_data2.py` — original heuristic parser (produces `data_preview.json`).
  - `tests/smoke_new.js` — jsdom smoke test.
- `CONVERSATION.md` — history and decisions from the original (Termux) session.

## Run

```bash
./site/start.sh          # http://localhost:8000
```

Service workers need `localhost` or HTTPS. To install on a phone, host `site/` on any static host (GitHub Pages, Netlify, Cloudflare Pages).

## Rebuild the book data

```bash
cd pipeline
python3 agy_pipeline.py --model gemini-3.8-flash-low --chapters 1-145 --jobs 8 --timeout 420
python3 build_site_data.py
```

- Already-cached chapters are skipped; use `--force` to redo one (`--chapters 3 --force`).
- Each call runs `agy --mode plan` in an empty temp dir, so the agent answers directly instead of writing helper scripts.
- Don't combine an explicit `gemini-3.8-flash-*` model with `--effort`; `agy` rejects it.
- Output is validated (≥ 97% text coverage vs. the raw chapter). Failed chapters retry, then fall back to the heuristic data.

## Test

```bash
cd pipeline/tests && npm install
python3 -m http.server 8123 --directory ../../site &
node smoke_new.js
```

## Deploy

Live at https://aabehayat.anasvhora.tech (Netlify site `aab-e-hayat-anasvhora`, DNS on Netlify).

```bash
netlify deploy --prod --dir site
```
