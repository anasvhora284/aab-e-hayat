(async () => {
const { JSDOM } = require('jsdom');
const errors = [];
const dom = await JSDOM.fromURL('http://127.0.0.1:8123/index.html', {
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.matchMedia = window.matchMedia || function (q) {
      return { matches: false, media: q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} };
    };
    window.addEventListener('error', e => errors.push('error: ' + (e.error ? e.error.stack : e.message)));
    window.addEventListener('unhandledrejection', e => errors.push('rejection: ' + e.reason));
  }
});
await new Promise(res => dom.window.addEventListener('load', res));
await new Promise(res => setTimeout(res, 800));
const d = dom.window.document;
const out = {
  title: d.title,
  chapters: dom.window.BOOK_DATA ? dom.window.BOOK_DATA.length : null,
  hero: d.querySelector('.hero h1') ? d.querySelector('.hero h1').textContent : null,
  sidebarButtons: d.querySelectorAll('.chapter-item').length,
  errors
};
console.log(JSON.stringify(out, null, 2));
const start = d.querySelector('#startBtn');
if (!start) { console.log('NO START BUTTON'); process.exit(1); }
start.click();
await new Promise(res => setTimeout(res, 100));
console.log('reader:', !!d.querySelector('.page-card'), 'title:', d.querySelector('#chapterTitle')?.textContent, 'meta:', d.querySelector('.page-meta')?.textContent);
const next = d.querySelector('#nextPage');
if (next) { next.click(); await new Promise(res => setTimeout(res, 100)); console.log('after next:', d.querySelector('.page-meta')?.textContent); }
const searchBtn = d.querySelector('#searchBtn');
if (searchBtn) { searchBtn.click(); await new Promise(res => setTimeout(res, 100)); console.log('search open:', !d.querySelector('#searchOverlay').hidden); }
console.log('errors after interactions:', errors);
process.exit(errors.length ? 2 : 0);

})().catch(e => { console.error(e); process.exit(3); });
