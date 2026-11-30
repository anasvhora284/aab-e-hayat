# Aab-e-Hayat — Read the Novel Online in Roman English / Hinglish

[![Aab-e-Hayat by Umera Ahmed — Roman English reading edition](.github/social-preview.png)](https://aabehayat.anasvhora.tech)

**[Read online → aabehayat.anasvhora.tech](https://aabehayat.anasvhora.tech)** · [All 145 chapters](https://aabehayat.anasvhora.tech/chapter/)

[![Live site](https://img.shields.io/badge/read-online-0f5c4e)](https://aabehayat.anasvhora.tech)
[![PWA](https://img.shields.io/badge/PWA-works%20offline-e8c547)](https://aabehayat.anasvhora.tech)
[![License: MIT (code)](https://img.shields.io/badge/license-MIT%20(code)-blue)](LICENSE)

A fast, offline-first reading app for *Aab-e-Hayat*, the Urdu novel by **Umera Ahmed** and sequel to *Peer-e-Kamil*. This edition presents the complete Roman English / Hinglish translation by **Miss__Khan**: the story of Salar Sikandar and Imama Hashim, in 145 chapters.

- **Complete novel:** 145 chapters, 882 pages, ~322k words, with narration and dialogue cleanly separated and speakers labelled.
- **Works offline:** installable as an app on Android, iOS and desktop. The whole book is cached after the first visit.
- **Comfortable reading:** paper, sepia and midnight themes, adjustable text size, resume where you left off, bookmarks, full-text search, keyboard and swipe navigation.
- **Every chapter has its own page:** e.g. [Aab-e-Hayat Chapter 1](https://aabehayat.anasvhora.tech/chapter/1/).

## Layout

- `site/` — static PWA, no build step. `data.js` holds the book.
  - `sw.js` precaches the whole book, so it works offline after the first visit (stale-while-revalidate: updates show on the next launch).
  - `manifest.webmanifest` + `icons/` make it installable ("Add to Home screen" / "Install app").
- `pipeline/` — turns raw Wattpad HTML into `site/data.js`. The book text inputs and caches (`pipeline/raw_chapters/`, `pipeline/agy_chapters/`, `pipeline/data_preview.json`) are not included in this repo; only the built `site/data.js` is.
  - `agy_pipeline.py` — LLM narration/dialogue segmentation via the `agy` CLI, parallel, cached per chapter in `agy_chapters/NNN.json`.
  - `build_site_data.py` — builds `site/data.js` from the caches (falls back to the heuristic `data_preview.json` for missing chapters).
  - `build_seo.py` — generates the static chapter pages (`site/chapter/N/`), `sitemap.xml` and `robots.txt` from `site/data.js`. Re-run and commit after any data change.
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
python3 build_seo.py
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

## Credits

- **Original novel:** *Aab-e-Hayat* by **Umera Ahmed**.
- **Roman English / Hinglish translation:** **Miss__Khan** ([Wattpad](https://www.wattpad.com/story/397760034-aab-e-hayat-roman-english-hinglish)).
- **Reading app, offline PWA and processing pipeline:** **Anas Vhora** ([anasvhora.tech](https://anasvhora.tech)).

The book text belongs to its authors. It is shared here for personal reading only, not for sale or redistribution. If you are a rights holder and want it removed, get in touch via [anasvhora.tech](https://anasvhora.tech) and it will be taken down.

## License

The code (app, styles, service worker, pipeline scripts) is MIT licensed, see [LICENSE](LICENSE). The license does **not** cover the book text in `site/data.js`, which belongs to its authors (see Credits).
