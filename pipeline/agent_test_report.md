# Aab-e-Hayat jsdom Test Report

- Date: 2026-11-22
- Site under test: `/storage/emulated/0/Download/Aab_e_Hayat_Web/` (not modified)
- Harness: `/data/data/com.termux/files/usr/tmp/opencode/tests/test.js`
- Runtime: Node v26.12.1, jsdom 31.0.1
- Result: **30 passed, 2 failed (32 total)**

## Rerun

```sh
cd /data/data/com.termux/files/usr/tmp/opencode/tests && node test.js
```

Exit code is `0` when all tests pass, `1` when assertions fail, `2` on a harness-level fatal error.

## Harness setup

`index.html` is loaded with:

- `runScripts: "dangerously"`
- `resources: "usable"`
- `pretendToBeVisual: true`
- a Map-backed mocked `localStorage` installed in `beforeParse`
- listeners for `error`, `unhandledrejection`, and jsdom/console errors

`data.js` and `app.js` are loaded from the site directory by the `resources: "usable"` script tags in `index.html`. The 1.9 MB `data.js` loaded reliably; no `vm` fallback was needed. Full load completed in roughly 0.45 s.

## Results

| # | Test | Result |
|---|------|--------|
| 1 | index.html + data.js + app.js load under jsdom | PASS |
| 2 | BOOK_DATA contains exactly 145 chapters | PASS |
| 3 | all chapters have at least one page | PASS |
| 4 | no chapter page HTML is empty | PASS |
| 5 | chapter IDs are sequential 1..145 | PASS |
| 6 | first chapter boundary (id 1, title, pages) | PASS |
| 7 | last chapter boundary (id 145, title, pages) | PASS |
| 8 | sidebar renders 145 chapter buttons | PASS |
| 9 | clicking a chapter opens the reader | PASS |
| 10 | first chapter boundary disables previous controls | PASS |
| 11 | last chapter boundary disables next chapter control | PASS |
| 12 | next page button advances page and indicator | PASS |
| 13 | previous page button returns to prior page and indicator | PASS |
| 14 | next chapter button navigates to next chapter | PASS |
| 15 | previous chapter button navigates to previous chapter | PASS |
| 16 | search filters chapters by exact id | PASS |
| 17 | search shows empty state for no matches | PASS |
| 18 | theme toggle changes data-theme | PASS |
| 19 | font + button increases --reader-size | PASS |
| 20 | font - button decreases --reader-size | PASS |
| 21 | ArrowRight keyboard advances page | PASS |
| 22 | ArrowLeft keyboard returns page | PASS |
| 23 | home button returns to hero | PASS |
| 24 | data.js has no artifact string `#CHAPTER` | **FAIL** |
| 25 | data.js has no artifact string `AAB - E - HAYAT` | **FAIL** |
| 26 | data.js has no artifact string `To Be Continue` | PASS |
| 27 | data.js has no artifact string `■` | PASS |
| 28 | data.js has no artifact string `✨` | PASS |
| 29 | data.js has no artifact string `✍` | PASS |
| 30 | no page HTML renders literal unescaped `<p>` tags | PASS |
| 31 | no page HTML contains `undefined` | PASS |
| 32 | no uncaught runtime errors, rejections, or console errors | PASS |

## Exact failures

Both failures are content artifacts in the site data, not harness problems. They occur in the same page: **chapter 22, page 1** (array index `21`, page index `0`).

```html
<p>. #CHAPTER 22#</p>
<p>. AAB - E - HAYAT</p>
```

- `data.js has no artifact string "#CHAPTER"`: 1 page hit, also present in raw `data.js`.
- `data.js has no artifact string "AAB - E - HAYAT"`: 1 page hit, also present in raw `data.js`.

No other failures were found. All UI interaction, navigation, search, theme, font-size, keyboard, and error-capture tests passed.

## Dataset observations

- 145 chapters, sequential IDs 1 through 145.
- 756 pages total.
- Pages per chapter range from 3 to 9.
- No empty page strings and no `undefined` text.
- No literal escaped `<p>` text rendered as page content.
- No runtime errors, unhandled rejections, console errors, or jsdom errors were captured.

## Notes

- The site directory was only read; no site file was edited.
- The two failing assertions are intentional checks for known artifact strings and should remain failing until the source data is cleaned.
- If a future jsdom update cannot load the 1.9 MB `data.js`, the harness can fall back to a `vm` context plus a minimal DOM stub, but no such fallback was required with jsdom 31.0.1.
