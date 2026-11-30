# Aab-e-Hayat Reading Edition

An offline, installable (PWA) reading site for the 145-chapter *Aab-e-Hayat* Roman English/Hinglish fan translation by Miss__Khan.

Live: https://aabehayat.anasvhora.tech

## Layout

- `site/` — static PWA, no build step. `data.js` holds the book.
  - `sw.js` precaches the whole book, so it works offline after the first visit (stale-while-revalidate: updates show on the next launch).
  - `manifest.webmanifest` + `icons/` make it installable ("Add to Home screen" / "Install app").
- `pipeline/` — turns raw Wattpad HTML into `site/data.js`. The book text inputs and caches (`pipeline/raw_chapters/`, `pipeline/agy_chapters/`, `pipeline/data_preview.json`) are not included in this repo; only the built `site/data.js` is.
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

## Credits

- **Original novel:** *Aab-e-Hayat* by **Umera Ahmed**.
- **Roman English / Hinglish translation:** **Miss__Khan** ([Wattpad](https://www.wattpad.com/story/397760034-aab-e-hayat-roman-english-hinglish)).
- **Reading app, offline PWA and processing pipeline:** **Anas Vhora** ([anasvhora.tech](https://anasvhora.tech)).

The book text belongs to its authors. It is shared here for personal reading only, not for sale or redistribution. If you are a rights holder and want it removed, get in touch via [anasvhora.tech](https://anasvhora.tech) and it will be taken down.

## License

The code (app, styles, service worker, pipeline scripts) is MIT licensed, see [LICENSE](LICENSE). The license does **not** cover the book text in `site/data.js`, which belongs to its authors (see Credits).
