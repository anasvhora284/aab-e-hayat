# Frontend Review — Aab-e-Hayat Reading Edition

**Review date:** 2026-11-22  
**Scope:** `index.html`, `styles.css`, `app.js`, `start.sh`, generated `data.js`  
**Mode:** Read-only static review. No site files were modified.  
**Checks run:** `node --check app.js`, `node --check data.js` (both pass); VM load and audit of `window.BOOK_DATA`; contrast-ratio calculation; data parse timing; static code inspection. No browser automation was available, so runtime findings are code-derived and should be re-tested on a 360 px Android device.

**Overall verdict:** A clean, readable small vanilla reader that works on the happy path, but it is **not production-ready**. There are two boot-blocking robustness defects, no routing/resume/bookmarks, a mobile top bar that overflows on common phone widths, significant drawer/focus accessibility gaps, and several contrast failures. The current book content itself is clean, but the render path trusts `data.js` completely.

---

## 1. Dataset facts (measured)

| Metric | Value |
|---|---|
| Chapters | 145 (IDs 1–145, sequential) |
| Pages | 756 |
| `data.js` size | 1,914,803 bytes |
| Plain-text words | 322,283 |
| Estimated reading time | ~26.9 h at 200 wpm; ~11.3 min/chapter; ~2.1 min/page |
| Pages per chapter | 3–9 (avg 5.2) |
| Page HTML length | 98–3,706 chars (avg 2,494) |
| HTML tags present | Only `<p>`; 593 pages use `class="dialogue"` |
| Scripts / event handlers / iframes | None found |
| Raw unescaped ampersands | None |
| Empty pages / chapters | None |
| Chapter titles | 145 unique strings, but all follow `Chapter N - Aab E Hayat` |

The data is currently well-behaved. The build pipeline escapes paragraph text with `html.escape` and adds only the controlled `dialogue` class, which is good. Chapter titles, however, are taken from the source without escaping and are later inserted with `innerHTML`.

---

## 2. Task 1 — Functional bugs and edge cases

### Checklist

| Area | Finding | Severity |
|---|---|---|
| Page/chapter boundaries | Boundary buttons are correctly disabled (`app.js:92-98`); `openChapter` guards invalid indices (`app.js:111`); page/chapter guards work. However, **arrow keys do not cross chapter boundaries**, and Previous/Next page stop at the chapter edge instead of continuing to the adjacent chapter. | P1 UX |
| Chapter transitions | `openChapter` always resets to page 0 (`app.js:112`), so going back to a chapter loses the last page read. No transition/announcement/focus change. | P1 |
| Search | Only chapter `id`/`title` are searched (`app.js:35-37`). Since every title is `Chapter N - Aab E Hayat`, this is effectively number-only search. Mobile results live in the closed drawer. No clear, debounce, result count, keyboard navigation, or content search. | P1 |
| Theme/font persistence | Happy path works, but reads/writes are unguarded (`app.js:9-10, 26-27`). Stored font `0` makes reader text invisible; `NaN`/huge values are not clamped; no system-theme default; dark-mode flash before `data.js` parses. | P0/P1 |
| Mobile sidebar | Open/close works (`app.js:120`), but no scrim, no Escape, no focus trap, no focus return, no `aria-expanded`, no scroll lock, no resize handling. Closed drawer remains in the tab order (145 hidden buttons). | P1 |
| Scroll behavior | `.main` is the scroll container (`styles.css:73`); page turns call `main.scrollTop=0` (`app.js:114`) while `.main` has `scroll-behavior:smooth`. Depending on browser, page turns can animate/scroll awkwardly. No scroll-position memory. | P1/P2 |
| Keyboard arrows | Global handler (`app.js:125-129`) fires while typing in search, and ignores modifiers. Arrow keys in the search box both move the caret and turn pages; Alt+Left may also trigger browser Back. No Escape handling. | P1 |
| Progress calculation | `pct` is chapter-weighted: `(chapter + (page+1)/total) / DATA.length` (`app.js:80`). Chapters have 3–9 pages, so progress is inaccurate and jumps unevenly. No clamp; empty `pages` produces `Infinity`. | P1 |
| localStorage failures | Any `getItem`/`setItem` throw aborts the IIFE before `render()`; blocked storage/private mode/file:// can produce a blank page. `applyTheme()` also writes on boot (`app.js:131`). | P0 |
| Empty data | `DATA=[]` renders a hero with “145 Chapters” hardcoded (`app.js:62`) and 0 pages; “Start Reading” silently does nothing (`app.js:75, 111`). No error/loading state. | P0/P1 |
| Invalid chapter index | `if(!DATA[i]) return` uses truthiness, not integer/range validation (`app.js:111`). `DATA["constructor"]` is truthy; future URL/resume input could crash `render()`. | P2 |
| Duplicate listeners | No actual duplicate listeners found: document keydown and main scroll are attached once; per-render listeners attach to newly created nodes and are GC’d. However, listeners are unnecessarily re-bound on every render, and there is no delegation. | P2 |
| Malformed chapter | Missing/non-string `title` throws at `app.js:84`; missing `pages` throws at `app.js:79`; non-array `DATA` throws in `buildList`/hero. No validation. | P1 |
| `data.js` load failure | Separate script; `app.js` still runs with `BOOK_DATA` undefined, showing a misleading hero. No error boundary. | P0/P1 |
| `toTop` state | Visibility is toggled from `main` scroll (`app.js:124`); programmatic scroll reset normally fires scroll, but stale `.show` state is possible if the container is replaced/short. Fixed button can overlap content and lacks safe-area handling. | P2 |

### Key functional details

**P0 — Unguarded storage can blank the app.**  
`app.js:9-10` reads `localStorage` during state initialization. If the getter throws (`SecurityError` in blocked-storage/opaque-origin contexts), the IIFE aborts before any DOM work: blank main, no error. Even when reads succeed, `applyTheme()` calls `setItem` (`app.js:26-27`) during boot; a quota/private-mode throw aborts before `render()`.

**P0 — Stored font size is trusted.**  
`parseInt(localStorage.getItem('aab-font') || '17', 10)` (`app.js:9`) can produce `0` (valid number, invisible text), `NaN` (invalid CSS var; buttons stay NaN forever), or `9999` (huge text). Clamp and validate on load, not only in button handlers (`app.js:118-119`).

**P0 — Empty/failed data has no recovery path.**  
`const DATA = window.BOOK_DATA || []` (`app.js:2`) means a missing/corrupt `data.js` is indistinguishable from an intentionally empty book. The hero hardcodes 145 chapters (`app.js:62`) and “Start Reading” calls `openChapter(0)`, which returns silently (`app.js:111`). Add `Array.isArray` validation, a fatal error panel, and a loading skeleton.

**P1 — Progress is not page-weighted.**  
With 3–9 pages per chapter, `chapterIndex / 145` dominates the calculation; a 9-page chapter advances the same as a 3-page chapter. Precompute cumulative page starts and use total pages. Clamp to 0–100 and guard `totalPages === 0`.

**P1 — Keyboard handler is too broad.**  
`app.js:125-129` does not check `e.target`, `e.altKey`, `e.ctrlKey`, `e.metaKey`, `e.shiftKey`, or `e.defaultPrevented`. Typing/arrowing in the search field turns pages. Add a typing-target guard and modifiers guard; call `preventDefault()` only when handling the key.

**P1 — Chapter transitions stop at page edges.**  
On the last page, “Next” is disabled (`app.js:93`) and ArrowRight does nothing (`app.js:127`), forcing the user to scroll to the bottom chapter nav. On the first page, Previous cannot go to the previous chapter’s last page. Make page navigation cross chapter boundaries, or label the boundary action clearly.

**P2 — Invalid index guard is weak.**  
Use `Number.isInteger(i) && i >= 0 && i < DATA.length`. This matters once routing/resume is added.

**P2 — Sidebar rebuild churn.**  
`render()` calls `buildList()` (`app.js:107`), replacing all 145 buttons and reattaching 145 click listeners on every page turn. Not a leak, but avoidable. Build once; update the active class; delegate clicks on `#chapterList`.

---

## 3. Task 2 — UX gaps

| Gap | Current state | Priority |
|---|---|---|
| Resume / continue reading | None. Reload returns to hero; “Start Reading” always opens chapter 1 page 1 (`app.js:75`). No last-read persistence. | P1 |
| Bookmarks | None. | P1 |
| Search content / full-text | None; title-only (`app.js:35-37`), and titles are generic. | P1 |
| Chapter list virtualization | Not needed at 145 items. Rendering 145 buttons is fine; the problem is rebuilding them per page turn. | — |
| Bottom mobile navigation | None. Long pages require scrolling to the bottom to turn pages; no fixed Prev/Next/Chapters/Bookmark bar. | P1 |
| Reading-time estimate | None. Data supports ~11 min/chapter and ~27 h total. | P2 |
| Page-position memory | None. Chapter change resets to page 0; scroll offset within a page is not stored. | P1 |
| Print / share | No print stylesheet; no deep links, so no useful share. | P2 |
| Loading / error states | None. 1.9 MB blocking script; failed data silently shows a misleading hero. | P1 |
| About / disclaimer | None. Translation credit appears only in hero meta; no copyright/fan-translation disclaimer. | P2 |
| History / deep links | None. Browser Back exits the site instead of returning to the previous page/chapter. | P1 |
| Swipe gestures | None on mobile. | P2 |
| Search UX | No clear button, result count, snippets, highlight, keyboard result navigation, or “no results” announcement. Query persists when navigating. | P2 |
| Chapter list state | Active chapter is not scrolled into view; no read/unread or bookmark indicator. | P2 |
| Settings | Font only via A−/A+; no settings sheet, reset, or value display. | P2 |
| Offline/PWA | No service worker or manifest. The site requires `start.sh`/a local server for normal use. | P2 |
| Chapter identity | Reader `<h2>` strips the prefix and shows “Aab E Hayat” for every chapter (`app.js:84`); sidebar repeats the number twice (`app.js:41-42`). | P2 |

---

## 4. Task 3 — Accessibility review

### Checklist

| Area | Finding | Severity |
|---|---|---|
| Semantic landmarks | `header`, `main`, `aside` exist. Sidebar is not a `<nav>`, chapter list is a `<div>` of buttons, no footer/about. | P2 |
| Focus management | After every `render()`, the focused button is removed; focus falls to `<body>`. No focus target, no announcement. | P1 |
| Focus trap | Mobile drawer has no trap, no scrim, no Escape, no focus return. | P1 |
| `aria-expanded` | Missing on `#menuBtn` (`index.html:13`); label always “Open chapters”. | P1 |
| `aria-current` | Missing on the active chapter (`app.js:40`). Active state is class-only. | P1 |
| Keyboard access | Buttons are keyboard-accessible, but closed mobile drawer remains tabbable; arrows hijack search; PageDown/Space may not scroll the nested `.main`; no Escape/Home/End. | P1 |
| Color contrast | Multiple failures; see table below. | P1 |
| Reduced motion | No `prefers-reduced-motion` handling for smooth scroll, transitions, or transforms. | P2 |
| Font scaling | A−/A+ works, but starts unvalidated, caps at 26 px, UI is px-based, no reset/value announcement. | P2 |
| Screen-reader labels | Icon buttons mostly labeled; `aria-label` on the font-group `<div>` is ignored without a role; SVGs lack `aria-hidden`; chapter button names repeat the number. | P2 |
| Skip link | Missing. With 145 sidebar buttons before `<main>` in DOM order, this is costly. | P1 |
| Progress semantics | Progress bar is a plain `<div>` with no `role="progressbar"`/`aria-valuenow`/label. | P2 |
| Live announcements | No `aria-live` region for page/chapter changes, search results, theme/font changes. `document.title` alone is insufficient. | P1 |
| Language | `lang="en"` while content is Roman Urdu/Hinglish; consider `lang="ur-Latn"` on the reader. | P2 |
| Tap targets | Icon buttons 40×40, font buttons 30×32; below 44×44 best practice (above WCAG 2.2 24×24 minimum). | P2 |
| Heading order | Sidebar `<h3>` appears before reader `<h2>`; use `<h2>` for “Chapters” and keep a logical outline. | P2 |
| Visible focus | Global `:focus-visible` outline is present and good (`styles.css:22`). | Good |
| Document title | Updated per chapter (`app.js:105`), good. | Good |

### Contrast failures (computed)

| Pair | Ratio | Requirement | Result |
|---|---:|---|---|
| Light `--muted` `#6c7a78` on white | 4.48:1 | 4.5:1 normal text | Fails narrowly |
| Light `--muted` on `--surface-2` `#fbfaf7` | 4.29:1 | 4.5:1 | Fails |
| Light `--muted` on `--bg` `#f5f3ee` | 4.04:1 | 4.5:1 | Fails |
| Light `--accent-2` `#c99a4b` on `--bg` | 2.31:1 | 4.5:1 (11 px kicker) | Fails badly |
| Light `--accent-2` on badge tint `#eee5d4` | 2.05:1 | 4.5:1 | Fails badly |
| Light active chapter accent `#147d70` on tint `#e3efee` | 4.25:1 | 4.5:1 (13.5 px bold) | Fails |
| Dark white `#fff` on accent `#4fd1bd` (buttons, `#toTop`, active chapter number) | 1.88:1 | 4.5:1 text / 3:1 UI | Fails severely |
| Dark `--muted` `#93a8a4` on surface `#132425` | 6.41:1 | 4.5:1 | Passes |
| Dark `--accent-2` `#e3bd72` on bg `#0d1718` | 10.23:1 | 4.5:1 | Passes |
| Light body text `#2f3b3a` on reader `#fffdf8` | 11.43:1 | 4.5:1 | Passes |
| Dark body text `#dfe9e6` on reader `#101e1f` | 13.80:1 | 4.5:1 | Passes |

**Concrete token fixes:**

```css
:root{
  --muted:#5c6967;          /* 5.16:1 on bg, 5.48:1 on surface-2 */
  --accent-2:#8a6420;       /* 4.83:1 on bg, 5.35:1 on white */
  --accent-strong:#0d6a5f;  /* 5.50:1 on active tint */
  --on-accent:#ffffff;
}
[data-theme="dark"]{
  --on-accent:#062522;      /* 9.7:1 on #4fd1bd */
}
.btn, .icon-btn:hover, #toTop, .chapter-item.active .chapter-num{
  color:var(--on-accent);
}
.chapter-item.active{ color:var(--accent-strong); }
```

Also make filled controls use `--on-accent` in both themes; never hardcode `#fff` on `--accent`.

### Accessibility implementation notes

- **Drawer:** make the chapter area a `<nav aria-label="Chapters">` with a list. When closed on mobile, set `inert` (or `hidden`/`aria-hidden` + remove from tab order) so 145 off-screen buttons are not tabbable. On open: add a scrim button, move focus to the first/active chapter, trap Tab, close on Escape/scrim, and return focus to `#menuBtn`. Toggle `aria-expanded` and `aria-controls="sidebar"`; change the label to “Close chapters”.
- **Focus after navigation:** give the reader heading `id="chapterTitle" tabindex="-1"`, focus it after `render()` (with `preventScroll` where supported), and announce “Chapter N, page X of Y” through a visually hidden `aria-live="polite"` region. Do not rely on the removed clicked button.
- **Skip link:** add `<a class="skip-link" href="#main">Skip to content</a>` as the first body child; `main` should have `tabindex="-1"`. Consider a second skip link to chapters.
- **Progress:** `role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="42" aria-valuetext="Chapter 12 of 145, page 3 of 6"`.
- **Search:** wrap in `<search>` or `role="search"`; add `aria-live` result count; use `type="search"`; add a clear button; announce “No results”.
- **Font group:** add `role="group"`; add `aria-live` or an output showing the current size; add reset; disable buttons at limits; allow a larger max (e.g., 32 px) and consider `rem`.
- **Theme:** use `aria-pressed` or a dynamic label (“Switch to dark theme”); expose `color-scheme`.
- **Icons:** add `aria-hidden="true" focusable="false"` to decorative inline SVGs.
- **Reduced motion:** disable smooth scrolling/transitions/transforms under `@media (prefers-reduced-motion: reduce)`.
- **Language:** set `lang="ur-Latn"` on `.page-card`/article if the Roman Urdu pronunciation should be handled as Urdu; keep UI English.

---

## 5. Task 4 — Security and robustness

| Area | Finding | Severity |
|---|---|---|
| Page content injection | Pages are inserted with `innerHTML` (`app.js:88`). Current data contains only escaped `<p>` text, so there is no present exploit. The build pipeline escapes paragraph text (`build_data2.py:128`) but not titles. | P1 defense-in-depth |
| Title injection | `c.title` is interpolated into `<h2>` with `innerHTML` (`app.js:84`) without escaping. A title containing `<img onerror=...>` would execute. Current titles are safe, but they come from source metadata, not a typed schema. | P1 |
| `<script>` injection risk | Inserting `<script>` via `innerHTML` does not execute it, but event-handler attributes (`onerror`, `onload`), `<iframe srcdoc>`, and `javascript:` URLs can execute. Current data has none. Treat `data.js` as trusted code anyway: it is same-origin executable JavaScript, so a tampered `data.js` already owns the page. | P2 |
| Search snippets | Current search never renders the query, so no reflected XSS. If full-text snippets are added, raw query/content must be escaped before wrapping `<mark>`. | P2 |
| localStorage tampering | Theme is only used with `setAttribute` and font size is only a CSS variable, so there is no HTML injection. But numeric values are unvalidated (`0`, `NaN`, huge) and future bookmark JSON must be schema-validated. | P1 |
| `data.js` parse failure | No `Array.isArray`/shape validation, no `window.onerror`, no user-facing error. A syntax error or 404 produces a misleading hero and a dead Start button. | P0/P1 |
| Invalid chapter index | Truthiness check can accept inherited properties such as `"constructor"`; no integer/range validation. | P2 |
| Path assumptions | Assets are relative and work when served from the folder. `start.sh` assumes Termux’s absolute bash path and `python3`; `python3 -m http.server` binds all interfaces and has no port-conflict handling. | P2 |
| CSP | No CSP. `index.html:44-47` contains an inline script for the `toTop` icon, which blocks a strict `script-src 'self'` policy. | P2 |
| Network/privacy | No external APIs, fonts, or trackers. Positive: the book is fully local. | Good |
| File integrity | `data.js` is generated and trusted. If integrity matters, verify permissions/hash at build; SRI is awkward for a file that changes with content updates. | P2 |

**Recommendations:**

- Sanitize at build time: escape titles, keep an allowlist of tags (`p`, `br`, `em`, `strong`, `i`, `b`) and one class (`dialogue`); strip all other attributes. Add a runtime allowlist sanitizer as defense-in-depth, or construct page DOM from structured `{text, dialogue}` data with `textContent`.
- Escape titles at render (`escapeHTML` or `h2.textContent = ...`), even if the build also escapes them.
- Validate storage values with schema/version and clamp numeric ranges. Never trust `aab-font` or future bookmark/position JSON.
- Add a fatal-error panel and `window.addEventListener('error')`; show “Book data could not be loaded. Reload / check data.js.”
- Move inline scripts into `app.js` (or a separate `theme-init.js` loaded in `<head>`) and add a CSP meta, e.g. `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; object-src 'none'; base-uri 'none'`. `style-src 'unsafe-inline'` is needed while the progress width is set via a `style` attribute.
- Harden `start.sh`: `#!/usr/bin/env bash`, check `python3`, bind `127.0.0.1`, allow a `PORT` override, and use `exec`.

---

## 6. Task 5 — Performance review

| Area | Finding | Priority |
|---|---|---|
| 1.9 MB data parse | `data.js` is a blocking script before `app.js` (`index.html:42-43`). Node VM parse measured 1.5–10 ms, but the browser must still transfer, compile, and retain 1.9 MB; first paint is blocked until it finishes. On low-end Android this can be 100 ms+ and is a blank-screen risk. | P1 |
| Hero data dependency | Hero needs only chapter/page counts, but waits for the full data. A skeleton + deferred data load would improve perceived performance. | P1 |
| 145 sidebar buttons | 145 buttons is fine; virtualization is unnecessary. But `buildList()` recreates all 145 nodes and listeners on every render and every search keystroke (`app.js:39-47, 107, 121`). Build once, delegate clicks, toggle active class. | P2 |
| DOM churn per page turn | `render()` replaces the entire reader (heading, progress, article, nav) (`app.js:81-100`). This destroys text selection, focus, and scroll anchoring. Update only the article, page label, progress, and disabled states, or use a keyed view. | P2 |
| Full-text search | Current search is O(145) and cheap. A naive full-text scan would be O(1.9 MB) per keystroke and jank on low-end devices. Build an index once (worker/idle/build-time) and debounce. | P1 |
| Memory | Data itself is modest (~3–4 MB UTF-16, ~6–7 MB Node heap measured). Keeping 756 page strings is fine. No listener leak found: removed nodes are GC’d, and document/main listeners are attached once. | Good |
| Scroll listener | `main` scroll handler toggles a class on every event (`app.js:124`); cheap but unthrottled/non-passive. Use `requestAnimationFrame` and `{passive:true}`. | P2 |
| localStorage writes | `applyTheme()` writes both keys on every theme/font change and on boot (`app.js:26-27, 131`). Trivial volume, but avoid boot writes and debounce future position saves. | P2 |
| Network/cache | `python3 -m http.server` does not gzip or set long-lived cache headers. The 1.9 MB file is re-downloaded on reload on a LAN. Split per chapter or precompress for premium. | P2 |
| Offline | No service worker; no offline cache. | P2 |

**Full-text search strategy for this data size:** 756 pages / 322k words. A page-level scan of a pre-lowercased, tag-stripped array is acceptable if done in a Web Worker with a 150–250 ms debounce, and capped at ~50 results. For a premium feel, precompute an inverted index at build time (`token -> [{chapter,page,offset}]`) or a tokenized page index; load it lazily on first search. Keep snippets small (±60 chars), escape them, and never render raw query text with `innerHTML`.

---

## 7. Prioritized fix list

### P0 — ship blockers

| ID | Issue | Concrete fix | Refs |
|---|---|---|---|
| P0-1 | Unguarded `localStorage` can abort boot; stored font `0`/`NaN`/huge values break the reader. | Add a safe storage adapter with `try/catch`; validate/clamp font on load (`Number.isFinite`, min 13, max 32); never write during boot unless the user changed a preference. | `app.js:9-10, 23-31, 118-119, 131` |
| P0-2 | No data validation/error boundary. Missing/corrupt `data.js` shows fake 145 chapters and a dead Start button; malformed chapters throw. | Validate `Array.isArray`, chapter shape, `pages` array, string titles; normalize; show a fatal error panel; add a loading skeleton; use `DATA.length` instead of hardcoded 145; guard empty `pages`. | `app.js:2, 50-88, 110-113`; `index.html:42-43` |

### P1 — major UX / accessibility

| ID | Issue | Concrete fix | Refs |
|---|---|---|---|
| P1-1 | No router/resume/bookmarks; reload/back loses position; Start always chapter 1. | Add hash routes (`#/ch/:id/p/:page`), resume state, hero “Continue” button, bookmarks store, and `openChapter(index, page)`. | `app.js:75, 110-113, 122` |
| P1-2 | Mobile top bar overflows below ~484 px; `100vh` clipping; no bottom nav; drawer lacks scrim/scroll lock. | Responsive top bar (collapse brand text/search into a sheet), `100dvh` with `100vh` fallback, fixed bottom Prev/Next/Chapters/Bookmark bar with safe-area padding, drawer scrim + scroll lock, move hero breakpoint to ~1050 px. | `styles.css:25-29, 52, 77, 138-154`; `index.html:12-30` |
| P1-3 | Drawer/focus accessibility: hidden 145 buttons tabbable; no focus trap/return; no `aria-expanded`/`aria-current`; no skip link; focus lost after render. | `inert` when closed on mobile, focus trap, Escape/scrim close, `aria-expanded`/`aria-controls`, `aria-current="page"`, skip link, focus heading after render, live announcements. | `index.html:13, 33-37`; `app.js:40, 107, 120`; `styles.css:145-146` |
| P1-4 | Contrast failures: dark white-on-teal 1.88:1; light accent-2 2.05–2.56:1; muted 4.04–4.48:1; active chapter 4.25:1. | Introduce `--on-accent`, darken `--muted`/`--accent-2`, use `--accent-strong` for active chapter text; audit both themes. | `styles.css:1-11, 45, 64, 81, 133` |
| P1-5 | Arrow keys hijack search input and modifiers; no chapter transition at page boundaries. | Ignore events from `input/textarea/select/contenteditable`, modifiers, and `defaultPrevented`; `preventDefault()` only when handled; make Next/Previous cross chapters or expose clear chapter actions. | `app.js:101-104, 125-129` |
| P1-6 | Progress is chapter-weighted and can be `Infinity`. | Precompute cumulative page starts; `pct = (pageStart[chapter] + page + 1) / totalPages * 100`; clamp; guard zero pages. | `app.js:79-80` |
| P1-7 | Search is title-only (generic titles), mobile results hidden in drawer, no full-text. | Add a mobile search overlay/results panel; full-text worker/index; debounce; clear button; result count; safe snippets; Enter/arrow navigation; clear or pin current chapter when filtering. | `app.js:33-48, 121`; `index.html:21-24` |
| P1-8 | Dark-mode flash / no system theme / no `color-scheme`. | Read theme in a tiny external head script before paint; default to `prefers-color-scheme`; add `color-scheme` per theme; listen for system changes if “auto”. | `index.html:2, 42`; `app.js:23-31, 131` |
| P1-9 | Unsanitized title/page `innerHTML`; no CSP; inline icon script. | Escape titles; allowlist-sanitize page HTML at build and runtime; move inline script to `app.js`; add CSP. | `app.js:84, 88`; `index.html:44-47` |
| P1-10 | Page/chapter changes are silent and destroy focus. | Focus `#chapterTitle` (`tabindex="-1"`), update a polite live region, preserve/restore scroll per page, and avoid replacing the whole reader. | `app.js:72-108` |

### P2 — polish / robustness

| ID | Issue | Concrete fix |
|---|---|---|
| P2-1 | No reduced-motion support; px-only UI; font max 26; no reset/value. | Add `prefers-reduced-motion` media query; use `rem` for UI; allow larger font, reset, current-size output; preserve reading anchor on font change. |
| P2-2 | No reading-time, print, share, about/disclaimer. | Show ~11 min/chapter and remaining time; add `@media print`; deep-link + Web Share/clipboard; add About dialog with attribution/copyright/fan-translation disclaimer. |
| P2-3 | `start.sh` binds all interfaces, hardcoded shebang, no port check. | `#!/usr/bin/env bash`; check `python3`; `--bind 127.0.0.1`; `PORT` env; `exec`; print stop instructions. |
| P2-4 | Chapter identity/sidebar state. | Show “Chapter N” prominently; avoid duplicate number; add read/bookmark indicators; scroll active item into view on drawer open/chapter change; clear search on navigation or pin active. |
| P2-5 | CSS compatibility/dead assets/inline icon. | Add fallbacks before `color-mix` (9 uses), `-webkit-backdrop-filter`, `dvh` fallback; remove unused `book-cover.jpg`/`chapter-art.svg`; remove dead `ICON.up`; move toTop icon into `app.js`. |
| P2-6 | No tests. | Add Playwright tests for boundaries, resume/bookmarks, search, storage denied, blocked `data.js`, 360×640 mobile, keyboard, print, reduced motion; run axe. |
| P2-7 | No PWA/offline/cache. | Add manifest + versioned service worker precaching app shell and data; split/gzip data; cache-first with update flow. |
| P2-8 | Typography/line length. | Reader text width is ~720 px at 17 px (~80–90 chars); constrain to ~65–75ch; add `overflow-wrap` for long tokens. |

---

## 8. Suggested premium architecture

### Principles

1. **Single source of truth:** a small store owns `view/chapter/page/query/theme/font/drawer/bookmarks/status`.
2. **Route is the canonical reading position:** URL/hash drives state; reload, Back/Forward, and share work.
3. **Persistence is an adapter, not inline calls:** versioned keys, schema validation, safe try/catch, debounced writes.
4. **Content is normalized and sanitized once:** pages become structured data; render with `textContent`/allowlisted HTML.
5. **Search is off the main thread:** worker + prebuilt index; debounced; snippets escaped.
6. **Accessibility is part of render:** focus target, live region, drawer inert/trap, `aria-current`, progress semantics.
7. **Mobile is a first-class shell:** bottom bar, safe areas, dynamic viewport, drawer/search overlays.

### Suggested modules (vanilla ES modules; no build step required)

```text
index.html
theme-init.js          # external, loaded in <head>, prevents FOUC
app.js                 # bootstrap only
src/store.js           # state + subscribe + actions
src/router.js          # hash/history parsing + navigation
src/persistence.js     # safeStorage, schema, migrations, resume/bookmarks
src/content.js         # normalize + sanitize chapters, page metadata, word counts
src/search/worker.js   # full-text index/search
src/search/client.js   # debounce, request IDs, result mapping
src/ui/hero.js
src/ui/shell.js        # topbar, drawer, scrim, mobile bar
src/ui/sidebar.js      # chapters + bookmarks tabs
src/ui/reader.js       # article, progress, page nav
src/ui/search.js       # overlay/results
src/ui/about.js
src/a11y/focus.js      # focus trap, return focus, heading focus
src/a11y/announce.js   # polite live region
styles/tokens.css
styles/reader.css
styles/mobile.css
styles/print.css
```

### State shape

```js
{
  status: 'loading' | 'ready' | 'error',
  error: null,
  view: 'hero' | 'reader',
  chapter: 0,              // array index, validated
  page: 0,                 // 0-based
  query: '',
  searchOpen: false,
  searchStatus: 'idle' | 'searching' | 'done',
  searchResults: [],
  theme: 'auto' | 'light' | 'dark',
  fontSize: 17,
  drawerOpen: false,
  drawerTab: 'chapters' | 'bookmarks',
  bookmarks: [{ chapter, page, createdAt, note? }],
  resume: { chapter, page, updatedAt } | null
}
```

### Router

Use a stable chapter ID in the URL, not just the array index:

```text
#/ch/12/p/3          // 1-based chapter id, 1-based page
#/ch/12             // page 1
#/                   // hero
```

- Validate: `chapterId` must exist in a `Map<id, index>`; `page` must be an integer within the chapter.
- Use `history.replaceState` for page turns (avoid one history entry per page), `pushState` for chapter transitions.
- Listen to `popstate`; fall back to `hashchange`/`location.hash` for `file://` compatibility.
- On initial load, restore the route before first render; if invalid, go to hero and show a small message.

### Resume and bookmarks

```js
const KEY = 'aab:v1:position';
const BM  = 'aab:v1:bookmarks';

function savePosition() {
  store.set(KEY, JSON.stringify({
    chapter: state.chapter,
    page: state.page,
    updatedAt: Date.now()
  }));
}
// debounce 250 ms on page/chapter change; flush on pagehide/visibilitychange
```

- Validate on load: chapter exists, page integer within `0..pages.length-1`; otherwise ignore.
- Hero: primary “Continue Chapter 12, page 3” (if resume exists), secondary “Start from beginning”.
- Bookmarks: `{chapter, page, createdAt, note?}`, cap ~200, validate every entry, render in a drawer tab; “Bookmark this page” toggles current; jump with `openChapter(chapter, page)`.
- Show a small bookmark marker in the sidebar and on the page.

### Full-text search

- Build once, preferably at build time: `search-index.json` containing `{ch, page, title, text}` with tags stripped, entities decoded, whitespace collapsed, and lowercase text.
- Load lazily on first search; build in a Worker if generated at runtime.
- Debounce 200 ms, minimum 2 characters; send a request ID and ignore stale responses.
- Rank: title/ID matches first, then page matches; group by chapter; cap 50 results.
- Snippet: ±60 chars around the match; escape `& < > " '`; wrap the hit in `<mark>` only after escaping; or build text nodes and wrap with `<mark>`.
- Keyboard: ArrowUp/Down through results, Enter opens, Escape closes; announce “N results” via `aria-live`.
- Show “Searching…”, “No results for …”, and a clear button.

### Chapter transitions and mobile bar

- `openChapter(index, page = 0)` validates and clamps.
- At the last page, Next goes to the next chapter page 1; at the first page, Previous goes to the previous chapter’s last page (or keep explicit chapter buttons and label the boundary action).
- On transition: scroll container to top **instantly** (`behavior:'auto'`/remove `scroll-behavior:smooth`), focus the chapter heading, announce the new position; optional 120–150 ms fade only if `prefers-reduced-motion` is not set.
- Mobile bottom bar: Prev, Chapters, Bookmark, Next; 44 px targets; `padding-bottom: calc(72px + env(safe-area-inset-bottom))` on content; hide on hero; show current page/chapter; optionally hide on scroll-down and reveal on scroll-up.
- Add swipe left/right with a small threshold and ignore vertical scrolls; do not conflict with text selection.

### Theme and typography

- Three-state theme: `auto/light/dark`; `auto` follows `prefers-color-scheme` and listens for changes.
- `theme-init.js` in `<head>` reads the persisted theme and sets `data-theme` before CSS paints; no inline script (CSP-friendly).
- Add `color-scheme: light` / `color-scheme: dark` so native scrollbars and form controls match.
- Use design tokens for all colors; ensure filled surfaces use `--on-accent`.
- Reader width ~65–75ch; font size in `rem` or a CSS variable with validated numeric range; preserve the current paragraph/scroll anchor when font changes.

### Content pipeline

- Emit structured paragraphs (`{text, dialogue}`) alongside HTML, or sanitize HTML with an allowlist at build time.
- Escape titles at build and at render.
- Validate chapter IDs are unique; build an `id -> index` map; keep route/storage stable if IDs change.
- Compute `wordCount`, `readingMinutes`, and cumulative page starts at build/startup.
- Add a content version/hash for cache busting and resume migration.

### Testing plan

- Playwright: 360×640, 768×1024, 1280×800; first/last page and chapter boundaries; reload/back/forward; resume; bookmarks; search; font/theme persistence; drawer keyboard/focus; Escape; print; reduced motion.
- Storage-denied context: block `localStorage` and assert the app still renders with defaults and a non-blocking warning.
- Block `data.js` / return malformed data: assert the error panel, not a fake hero.
- Axe scan on hero, reader, drawer open/closed, search results.
- Performance: first contentful paint, data parse time, page-turn long tasks, search latency on a throttled CPU.
- Visual: contrast tokens in both themes; no horizontal overflow at 320/360/412 px.

---

## 9. Concrete code sketches

### Safe storage and font clamp

```js
const DEFAULT_FONT = 17;
const MIN_FONT = 13;
const MAX_FONT = 32;

const store = {
  get(key, fallback = null) {
    try {
      const value = localStorage.getItem(key);
      return value == null ? fallback : value;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, String(value));
      return true;
    } catch {
      return false;
    }
  }
};

function readFontSize() {
  const raw = Number.parseInt(store.get('aab-font', String(DEFAULT_FONT)), 10);
  if (!Number.isFinite(raw)) return DEFAULT_FONT;
  return Math.min(MAX_FONT, Math.max(MIN_FONT, raw));
}
```

### Data validation and error state

```js
function normalizeChapter(raw, index) {
  if (!raw || typeof raw !== 'object') return null;
  const pages = Array.isArray(raw.pages)
    ? raw.pages.filter(page => typeof page === 'string' && page.trim())
    : [];
  return {
    id: Number.isInteger(raw.id) ? raw.id : index + 1,
    title: typeof raw.title === 'string' ? raw.title : `Chapter ${index + 1}`,
    pages
  };
}

const DATA = (Array.isArray(window.BOOK_DATA) ? window.BOOK_DATA : [])
  .map(normalizeChapter)
  .filter(Boolean);

if (!DATA.length) {
  showFatal('The book data could not be loaded. Please reload or check data.js.');
}
```

### Chapter/page navigation with clamping

```js
function openChapter(index, page = 0, { replace = false } = {}) {
  if (!Number.isInteger(index) || index < 0 || index >= DATA.length) return;
  const chapter = DATA[index];
  const lastPage = Math.max(0, chapter.pages.length - 1);
  state.chapter = index;
  state.page = Math.min(Math.max(0, page | 0), lastPage);
  state.view = 'reader';
  writeRoute(state.chapter, state.page, { replace });
  render();
  scrollReaderToTop();
}
```

### Page-weighted progress

```js
const pageStarts = [];
let totalPages = 0;
for (const chapter of DATA) {
  pageStarts.push(totalPages);
  totalPages += chapter.pages.length;
}

function bookProgress(chapter, page) {
  if (!totalPages) return 0;
  const value = ((pageStarts[chapter] + page + 1) / totalPages) * 100;
  return Math.min(100, Math.max(0, Math.round(value)));
}
```

### Keyboard guard

```js
function isTypingTarget(target) {
  return target instanceof Element &&
    (target.matches('input, textarea, select') || target.isContentEditable);
}

document.addEventListener('keydown', event => {
  if (state.view !== 'reader') return;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (isTypingTarget(event.target)) return;

  if (event.key === 'ArrowRight') {
    event.preventDefault();
    nextPageOrChapter();
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault();
    previousPageOrChapter();
  } else if (event.key === 'Escape' && state.drawerOpen) {
    closeDrawer({ restoreFocus: true });
  }
});
```

### Drawer behavior

```js
const mobile = matchMedia('(max-width: 720px)');

function setDrawer(open, { restoreFocus = true } = {}) {
  state.drawerOpen = open;
  sidebar.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close chapters' : 'Open chapters');

  if (mobile.matches) {
    sidebar.inert = !open;
    if (open) {
      lastFocused = document.activeElement;
      requestAnimationFrame(() => {
        (sidebar.querySelector('.chapter-item.active') || sidebar.querySelector('button'))?.focus();
      });
    } else if (restoreFocus) {
      lastFocused?.focus();
    }
  }
}

mobile.addEventListener('change', () => {
  if (!mobile.matches) {
    sidebar.inert = false;
    sidebar.classList.remove('open');
    state.drawerOpen = false;
    menuBtn.setAttribute('aria-expanded', 'false');
  }
});
```

### Search snippet escaping (future full-text)

```js
const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ESCAPE[char]);

function snippetHTML(text, start, length) {
  const before = escapeHTML(text.slice(Math.max(0, start - 60), start));
  const hit = escapeHTML(text.slice(start, start + length));
  const after = escapeHTML(text.slice(start + length, start + length + 80));
  return `${before}<mark>${hit}</mark>${after}`;
}
```

### Print styles

```css
@media print {
  .topbar, .sidebar, #toTop, .nav-btns, .chapter-nav, .mobile-bar, .skip-link {
    display: none !important;
  }
  .layout { display: block; height: auto; }
  .main { overflow: visible; height: auto; }
  .wrap { max-width: none; padding: 0; }
  .page-card { box-shadow: none; border: 0; padding: 0; }
  .page-card p { orphans: 3; widows: 3; }
}
```

---

## 10. Final verdict

The happy path is pleasant: the layout is readable, the palette is cohesive, chapter/page boundaries are guarded, theme/font changes work, and the generated content is currently safe. But the site is a single-view prototype, not a resilient reading app. The highest-value work is, in order: make boot storage-safe and data-safe, add route/resume/bookmarks, fix mobile layout and the drawer/focus model, correct the contrast tokens, and then add full-text search and the mobile bottom bar. The existing code is small enough that these can be added without a framework, but the premium version should move to a small store/router/persistence/worker architecture so the growing state and accessibility requirements remain manageable.
