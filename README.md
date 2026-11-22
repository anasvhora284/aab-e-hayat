# Aab-e-Hayat Reading Edition

A local, offline reading website for the 145-chapter *Aab-e-Hayat* Roman English/Hinglish fan translation by Miss__Khan.

## What is in this archive

- `site/` — the complete reading website.
  - Open `index.html` through a local web server.
  - Current `data.js` is the heuristic build (145 chapters, 756 pages).
- `pipeline/` — the data pipeline and research artifacts.
  - `agy_pipeline.py` — LLM chapter segmentation using the `agy` CLI.
  - `build_site_data.py` — builds `site/data.js` from LLM caches, with heuristic fallback.
  - `build_data2.py` — original heuristic parser.
  - `raw_chapters/` — raw Wattpad chapter HTML and metadata.
  - `agy_chapters/` — per-chapter LLM output caches.
  - `agywork/schema.json` — structured-output schema.
  - `agent_frontend_review.md`, `agent_test_report.md` — review and test reports.
  - `tests/` — jsdom smoke tests.
- `old_site_backup/` — the previous site version, kept for reference.
- `CONVERSATION.md` — the full session log and decision history.

## Run the site

```bash
cd site
python3 -m http.server 8000
```

Open:

```
http://127.0.0.1:8000/
```

## Build new site data

After processing chapters with `agy_pipeline.py`:

```bash
cd pipeline
python3 build_site_data.py
```

This writes `site/data.js`.

## Process chapters

Low-effort model (recommended for speed):

```bash
cd pipeline
python3 agy_pipeline.py --model gemini-3.8-flash-low --chapters 1-145 --timeout 420
```

Single chapter:

```bash
python3 agy_pipeline.py --model gemini-3.8-flash-low --chapters 3 --force --timeout 420
```

Do not combine an explicit `gemini-3.8-flash-*` model with `--effort`; `agy` rejects that combination.

## Run the smoke test

```bash
cd pipeline/tests
npm install
python3 -m http.server 8123 --directory ../../site &
node smoke_new.js
```

## Status

- Site v2 is built and passes the jsdom smoke test.
- LLM segmentation works; chapter 22 is clean.
- Chapter 1 needs reprocessing after an artifact-regex fix.
- Chapter 3 needs processing with a valid model/effort combination.
- Full 145-chapter LLM run is pending.

See `CONVERSATION.md` for the complete history, known issues, and next steps.
