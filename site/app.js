/* =========================================================
   Aab-e-Hayat — reading edition
   ========================================================= */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var STORAGE = {
    theme: 'aab-theme',
    font: 'aab-font',
    speakers: 'aab-speakers',
    position: 'aab:v1:position',
    bookmarks: 'aab:v1:bookmarks'
  };

  var storage = {
    get: function (key, fallback) {
      try {
        var value = window.localStorage.getItem(key);
        return value === null ? fallback : value;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { window.localStorage.setItem(key, String(value)); } catch (e) {}
    },
    remove: function (key) {
      try { window.localStorage.removeItem(key); } catch (e) {}
    }
  };

  var ICON = {
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 016.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4V3z"/></svg>',
    bookmarkFilled: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4V3z"/></svg>',
    speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 8a5 5 0 010 8"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>'
  };

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function normalizeData(raw) {
    if (!Array.isArray(raw)) return [];
    var seen = Object.create(null);
    var out = [];
    raw.forEach(function (chapter, index) {
      if (!chapter || typeof chapter !== 'object') return;
      var pages = Array.isArray(chapter.pages)
        ? chapter.pages.filter(function (p) { return typeof p === 'string' && p.trim(); })
        : [];
      if (!pages.length) return;
      var id = Number.isInteger(chapter.id) ? chapter.id : index + 1;
      if (seen[id]) return;
      seen[id] = true;
      out.push({
        id: id,
        title: typeof chapter.title === 'string' && chapter.title.trim() ? chapter.title.trim() : 'Chapter ' + id,
        pages: pages
      });
    });
    return out;
  }

  function stripHTML(html) {
    return String(html || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li|blockquote)>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function countWords(text) {
    if (!text) return 0;
    return text.split(/\s+/).filter(Boolean).length;
  }

  function sanitizePage(html) {
    if (!html) return '';
    var template = document.createElement('template');
    template.innerHTML = html;
    $$('script,iframe,object,embed,link,meta,style,form', template.content).forEach(function (el) { el.remove(); });
    $$('*', template.content).forEach(function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        var value = String(attr.value || '');
        if (/^on/.test(name) || /^javascript:/i.test(value)) el.removeAttribute(attr.name);
      });
    });
    return template.innerHTML;
  }

  var DATA = normalizeData(window.BOOK_DATA);
  var TOTAL_PAGES = 0;
  var PAGE_STARTS = [];
  var CHAPTER_BY_ID = Object.create(null);
  var TOTAL_WORDS = 0;

  DATA.forEach(function (chapter, index) {
    PAGE_STARTS.push(TOTAL_PAGES);
    TOTAL_PAGES += chapter.pages.length;
    CHAPTER_BY_ID[chapter.id] = index;
    chapter.words = chapter.pages.reduce(function (n, html) { return n + countWords(stripHTML(html)); }, 0);
    chapter.minutes = Math.max(1, Math.round(chapter.words / 200));
    TOTAL_WORDS += chapter.words;
  });

  var main = $('#main');
  var sidebar = $('#sidebar');
  var chapterList = $('#chapterList');
  var bookmarkList = $('#bookmarkList');
  var chapterFilter = $('#chapterFilter');
  var mobileBar = $('#mobileBar');
  var scrim = $('#scrim');
  var searchOverlay = $('#searchOverlay');
  var searchInput = $('#searchInput');
  var searchStatus = $('#searchStatus');
  var searchResults = $('#searchResults');
  var searchClear = $('#searchClear');
  var aboutDialog = $('#aboutDialog');
  var toastEl = $('#toast');
  var live = $('#live');
  var toTop = $('#toTop');

  var mediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  var mobileQuery = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;

  function readTheme() {
    var saved = storage.get(STORAGE.theme, 'auto');
    return ['auto', 'light', 'sepia', 'dark'].indexOf(saved) !== -1 ? saved : 'auto';
  }

  function readFont() {
    var raw = parseInt(storage.get(STORAGE.font, '19'), 10);
    return Number.isFinite(raw) ? clamp(raw, 15, 26) : 19;
  }

  function readBookmarks() {
    var raw = storage.get(STORAGE.bookmarks, '[]');
    try {
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (b) {
        return b && Number.isInteger(b.chapterId) && Number.isInteger(b.page) &&
          CHAPTER_BY_ID[b.chapterId] !== undefined &&
          b.page >= 0 && b.page < DATA[CHAPTER_BY_ID[b.chapterId]].pages.length;
      }).map(function (b) {
        return { chapterId: b.chapterId, page: b.page, createdAt: Number(b.createdAt) || Date.now() };
      }).slice(0, 200);
    } catch (e) { return []; }
  }

  function readResume() {
    var raw = storage.get(STORAGE.position, '');
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || !Number.isInteger(parsed.chapterId) || !Number.isInteger(parsed.page)) return null;
      var index = CHAPTER_BY_ID[parsed.chapterId];
      if (index === undefined) return null;
      var page = clamp(parsed.page, 0, DATA[index].pages.length - 1);
      return { chapterId: parsed.chapterId, page: page, updatedAt: Number(parsed.updatedAt) || 0 };
    } catch (e) { return null; }
  }

  var state = {
    view: 'hero',
    chapter: 0,
    page: 0,
    filter: '',
    tab: 'chapters',
    theme: readTheme(),
    size: readFont(),
    speakers: storage.get(STORAGE.speakers, '0') === '1',
    bookmarks: readBookmarks(),
    resume: readResume(),
    drawerOpen: false,
    themeMenuOpen: false,
    searchOpen: false,
    searchIndex: null,
    searchQuery: '',
    searchResults: [],
    highlight: null,
    lastFocus: null,
    resumeTimer: null
  };

  function resolvedTheme() {
    if (state.theme === 'auto') return mediaQuery && mediaQuery.matches ? 'dark' : 'light';
    return state.theme;
  }

  function applyTheme() {
    var resolved = resolvedTheme();
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved === 'dark' ? 'dark' : 'light';
    var btn = $('#themeBtn');
    if (btn) {
      btn.innerHTML = resolved === 'dark' ? ICON.sun : ICON.moon;
      btn.setAttribute('aria-label', 'Theme: ' + (state.theme === 'auto' ? 'auto' : state.theme));
    }
    $$('[data-theme-choice]').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-theme-choice') === state.theme);
      b.setAttribute('aria-checked', b.getAttribute('data-theme-choice') === state.theme ? 'true' : 'false');
    });
  }

  function applyFont() {
    document.documentElement.style.setProperty('--reader-size', state.size + 'px');
  }

  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { toastEl.classList.remove('is-visible'); }, 2400);
  }

  function announce(message) {
    if (live) live.textContent = message;
  }

  function bookProgress(chapterIndex, page) {
    if (!TOTAL_PAGES) return 0;
    var value = ((PAGE_STARTS[chapterIndex] + page + 1) / TOTAL_PAGES) * 100;
    return clamp(Math.round(value), 0, 100);
  }

  function formatNumber(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function totalReadingTime() {
    var minutes = Math.round(TOTAL_WORDS / 200);
    if (minutes < 60) return minutes + ' min';
    var hours = Math.round(minutes / 60);
    return hours + ' hr';
  }

  function isBookmarked(chapterId, page) {
    return state.bookmarks.some(function (b) { return b.chapterId === chapterId && b.page === page; });
  }

  function saveBookmarks() {
    storage.set(STORAGE.bookmarks, JSON.stringify(state.bookmarks));
  }

  function saveResumeNow() {
    if (state.view !== 'reader') return;
    var chapter = DATA[state.chapter];
    if (!chapter) return;
    var payload = {
      chapterId: chapter.id,
      page: state.page,
      updatedAt: Date.now()
    };
    storage.set(STORAGE.position, JSON.stringify(payload));
    state.resume = payload;
  }

  function scheduleResume() {
    clearTimeout(state.resumeTimer);
    state.resumeTimer = setTimeout(saveResumeNow, 220);
  }

  function resumeTarget() {
    if (!state.resume) return null;
    var index = CHAPTER_BY_ID[state.resume.chapterId];
    if (index === undefined) return null;
    var page = clamp(state.resume.page, 0, DATA[index].pages.length - 1);
    return { index: index, page: page };
  }

  /* ---------- Sidebar ---------- */
  function buildChapterList() {
    if (!chapterList) return;
    var q = state.filter.trim().toLowerCase();
    var items = DATA.map(function (chapter, index) { return { chapter: chapter, index: index }; })
      .filter(function (item) {
        if (!q) return true;
        return String(item.chapter.id) === q ||
          ('chapter ' + item.chapter.id).indexOf(q) !== -1 ||
          item.chapter.title.toLowerCase().indexOf(q) !== -1;
      });
    chapterList.innerHTML = items.length ? items.map(function (item) {
      var c = item.chapter;
      return '<button class="chapter-item" type="button" data-index="' + item.index + '" aria-current="' + (state.view === 'reader' && state.chapter === item.index ? 'page' : 'false') + '">' +
        '<span class="chapter-num">' + String(c.id).padStart(2, '0') + '</span>' +
        '<span class="chapter-label">Chapter ' + c.id + '<small>' + c.minutes + ' min read</small></span>' +
        '<span class="chapter-pages">' + c.pages.length + 'p</span>' +
        '</button>';
    }).join('') : '<p class="chapter-empty">No chapters match “' + escapeHTML(state.filter) + '”.</p>';
    updateSidebarActive();
  }

  function updateSidebarActive() {
    if (!chapterList) return;
    $$('.chapter-item', chapterList).forEach(function (btn) {
      var active = state.view === 'reader' && Number(btn.getAttribute('data-index')) === state.chapter;
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (state.view === 'reader') {
      var activeBtn = $('.chapter-item[data-index="' + state.chapter + '"]', chapterList);
      if (activeBtn && state.drawerOpen) {
        try { activeBtn.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      }
    }
  }

  function renderBookmarks() {
    if (!bookmarkList) return;
    if (!state.bookmarks.length) {
      bookmarkList.innerHTML = '<p class="bookmark-empty">No bookmarks yet.<br>Tap the bookmark button while reading to save a page.</p>';
      return;
    }
    bookmarkList.innerHTML = state.bookmarks.slice().sort(function (a, b) { return b.createdAt - a.createdAt; }).map(function (b, i) {
      var chapter = DATA[CHAPTER_BY_ID[b.chapterId]];
      return '<div class="bookmark-item">' +
        '<button class="bookmark-jump" type="button" data-bm="' + i + '">' +
        '<b>Chapter ' + chapter.id + ' · Page ' + (b.page + 1) + '</b>' +
        '<small>' + new Date(b.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + '</small>' +
        '</button>' +
        '<button class="bookmark-remove" type="button" data-remove="' + i + '" aria-label="Remove bookmark">' + ICON.left.replace('M15 18l-6-6 6-6', 'M6 6l12 12M18 6L6 18') + '</button>' +
        '</div>';
    }).join('');
  }

  function setTab(tab) {
    state.tab = tab;
    var isChapters = tab === 'chapters';
    $('#tabChapters').classList.toggle('is-active', isChapters);
    $('#tabBookmarks').classList.toggle('is-active', !isChapters);
    $('#tabChapters').setAttribute('aria-selected', String(isChapters));
    $('#tabBookmarks').setAttribute('aria-selected', String(!isChapters));
    chapterList.hidden = !isChapters;
    bookmarkList.hidden = isChapters;
    $('.sidebar-filter').hidden = !isChapters;
    if (!isChapters) renderBookmarks();
  }

  function openDrawer() {
    if (!sidebar) return;
    state.lastFocus = document.activeElement;
    state.drawerOpen = true;
    sidebar.classList.add('is-open');
    sidebar.inert = false;
    sidebar.removeAttribute('aria-hidden');
    if (scrim) scrim.hidden = false;
    var menuBtn = $('#menuBtn');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('drawer-open');
    if (mobileQuery && mobileQuery.matches) {
      if (main) main.inert = true;
      var close = $('#sidebarClose');
      if (close) close.focus();
    }
  }

  function closeDrawer(restoreFocus) {
    if (!sidebar) return;
    state.drawerOpen = false;
    sidebar.classList.remove('is-open');
    if (scrim) scrim.hidden = true;
    var menuBtn = $('#menuBtn');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
    if (main) main.inert = false;
    if (mobileQuery && mobileQuery.matches) {
      sidebar.inert = true;
      sidebar.setAttribute('aria-hidden', 'true');
    }
    if (restoreFocus !== false && state.lastFocus && typeof state.lastFocus.focus === 'function') {
      try { state.lastFocus.focus(); } catch (e) {}
    }
  }

  function syncSidebarMode() {
    if (!sidebar) return;
    if (mobileQuery && mobileQuery.matches) {
      if (!state.drawerOpen) {
        sidebar.inert = true;
        sidebar.setAttribute('aria-hidden', 'true');
      }
    } else {
      sidebar.inert = false;
      sidebar.removeAttribute('aria-hidden');
      if (scrim) scrim.hidden = true;
      if (main) main.inert = false;
    }
  }

  /* ---------- Rendering ---------- */
  function heroHTML() {
    var target = resumeTarget();
    var primary = target
      ? '<button class="btn btn-primary" id="continueBtn" type="button">' + ICON.book + ' Continue reading</button>'
      : '<button class="btn btn-primary" id="startBtn" type="button">' + ICON.book + ' Start reading</button>';
    var secondary = target
      ? '<button class="btn btn-quiet" id="startBtn" type="button">Start from the beginning</button>'
      : '<button class="btn btn-quiet" id="tocBtn" type="button">Browse chapters</button>';
    var totalHours = Math.round(TOTAL_WORDS / 200 / 60);
    return '<div class="hero-wrap">' +
      '<img class="hero-ornament" src="chapter-art.svg" alt="" aria-hidden="true">' +
      '<div class="hero">' +
        '<div class="hero-cover">' +
          '<div class="hero-cover-frame"><img src="book-cover.jpg" alt="Cover of Aab-e-Hayat" width="256" height="400"></div>' +
          '<div class="hero-cover-caption">Aab-e-Hayat · The Water of Life</div>' +
        '</div>' +
        '<div class="hero-copy">' +
          '<p class="eyebrow">A Roman English reading edition</p>' +
          '<h1>Aab-e-Hayat</h1>' +
          '<p class="hero-sub">The Water of Life</p>' +
          '<p class="hero-lede">The long-awaited sequel to <em>Peer-e-Kamil</em>. Salar Sikandar and Imama Hashim step into married life, faith, family, and the quiet work of becoming who they are meant to be.</p>' +
          '<div class="hero-actions">' + primary + secondary + '</div>' +
          (target ? '<p class="hero-resume">Last read: Chapter ' + DATA[target.index].id + ' · page ' + (target.page + 1) + '</p>' : '') +
          '<div class="hero-stats">' +
            '<div class="hero-stat"><b>' + DATA.length + '</b><span>Chapters</span></div>' +
            '<div class="hero-stat"><b>' + TOTAL_PAGES + '</b><span>Pages</span></div>' +
            '<div class="hero-stat"><b>' + formatNumber(TOTAL_WORDS) + '</b><span>Words</span></div>' +
            '<div class="hero-stat"><b>' + (totalHours || 1) + ' hr</b><span>Reading</span></div>' +
          '</div>' +
          '<blockquote class="hero-quote">“Dunya khatam hoti hai, zindagi nahi.”<cite>Aab-e-Hayat</cite></blockquote>' +
          '<p class="hero-note">Roman English / Hinglish fan translation by Miss__Khan · Original story by Umera Ahmed · For personal reading.</p>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function readerHTML() {
    var chapter = DATA[state.chapter];
    var total = chapter.pages.length;
    var pct = bookProgress(state.chapter, state.page);
    var pageHTML = sanitizePage(chapter.pages[state.page]);
    var first = state.page === 0;
    var atStart = state.chapter === 0 && state.page === 0;
    var atEnd = state.chapter === DATA.length - 1 && state.page === total - 1;
    var bookmarked = isBookmarked(chapter.id, state.page);
    var prevChapter = state.chapter > 0 ? DATA[state.chapter - 1] : null;
    var nextChapter = state.chapter < DATA.length - 1 ? DATA[state.chapter + 1] : null;

    return '<div class="reader-wrap">' +
      '<header class="reader-head">' +
        '<div class="reader-kicker">Chapter ' + chapter.id + ' of ' + DATA.length + ' · ' + chapter.minutes + ' min</div>' +
        '<h1 id="chapterTitle" tabindex="-1">Chapter ' + chapter.id + '</h1>' +
        '<div class="reader-book">Aab-e-Hayat · The Water of Life</div>' +
        '<div class="reader-tools">' +
          '<button class="tool-btn' + (bookmarked ? ' is-on' : '') + '" id="bookmarkBtn" type="button" aria-pressed="' + (bookmarked ? 'true' : 'false') + '">' + (bookmarked ? ICON.bookmarkFilled : ICON.bookmark) + (bookmarked ? 'Saved' : 'Save page') + '</button>' +
          '<button class="tool-btn' + (state.speakers ? ' is-on' : '') + '" id="speakerBtn" type="button" aria-pressed="' + (state.speakers ? 'true' : 'false') + '">' + ICON.speaker + 'Speaker labels</button>' +
        '</div>' +
        '<img class="reader-divider" src="divider.svg" alt="" aria-hidden="true">' +
        '<div class="progress-track" role="progressbar" aria-label="Book progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '</header>' +
      '<article class="page-card' + (first ? ' is-first' : '') + (state.speakers ? ' show-speakers' : '') + '" id="pageCard">' + pageHTML + '</article>' +
      '<footer class="page-foot">' +
        '<button class="nav-btn prev" id="prevPage" type="button"' + (atStart ? ' disabled' : '') + '>' + ICON.left + ' Previous</button>' +
        '<div class="page-meta">Page ' + (state.page + 1) + ' of ' + total + ' · ' + (pct ? pct + '%' : '&lt;1%') + ' of book</div>' +
        '<button class="nav-btn next" id="nextPage" type="button"' + (atEnd ? ' disabled' : '') + '>Next ' + ICON.right + '</button>' +
      '</footer>' +
      '<nav class="chapter-cards" aria-label="Chapter navigation">' +
        '<button class="chapter-card prev" id="prevCh" type="button"' + (prevChapter ? '' : ' disabled') + '>' +
          '<small>Previous chapter</small><b>' + (prevChapter ? 'Chapter ' + prevChapter.id : 'Start of the book') + '</b>' +
        '</button>' +
        '<button class="chapter-card next" id="nextCh" type="button"' + (nextChapter ? '' : ' disabled') + '>' +
          '<small>Next chapter</small><b>' + (nextChapter ? 'Chapter ' + nextChapter.id : 'End of the book') + '</b>' +
        '</button>' +
      '</nav>' +
      (atEnd ? '<div class="reader-end"><b>You have reached the end.</b>Thank you for reading this edition.<br><button class="text-btn" id="endHome" type="button">Return to the beginning</button></div>' : '') +
    '</div>';
  }

  function bindHero() {
    var start = $('#startBtn');
    if (start) start.addEventListener('click', function () { openChapter(0, 0); });
    var cont = $('#continueBtn');
    if (cont) cont.addEventListener('click', function () {
      var target = resumeTarget();
      if (target) openChapter(target.index, target.page);
      else openChapter(0, 0);
    });
    var toc = $('#tocBtn');
    if (toc) toc.addEventListener('click', function () {
      if (mobileQuery && mobileQuery.matches) openDrawer();
      else { var f = $('#chapterFilter'); if (f) f.focus(); }
    });
  }

  function bindReader() {
    var chapter = DATA[state.chapter];
    var prev = $('#prevPage');
    var next = $('#nextPage');
    if (prev) prev.addEventListener('click', prevPageOrChapter);
    if (next) next.addEventListener('click', nextPageOrChapter);
    var prevCh = $('#prevCh');
    var nextCh = $('#nextCh');
    if (prevCh) prevCh.addEventListener('click', function () { if (state.chapter > 0) openChapter(state.chapter - 1, 0); });
    if (nextCh) nextCh.addEventListener('click', function () { if (state.chapter < DATA.length - 1) openChapter(state.chapter + 1, 0); });
    var bm = $('#bookmarkBtn');
    if (bm) bm.addEventListener('click', toggleBookmark);
    var sp = $('#speakerBtn');
    if (sp) sp.addEventListener('click', toggleSpeakers);
    var endHome = $('#endHome');
    if (endHome) endHome.addEventListener('click', goHome);
    if (state.highlight) {
      var card = $('#pageCard');
      if (card) highlightInElement(card, state.highlight);
    }
    updateMobileBar();
    updateToTop();
  }

  function render(options) {
    options = options || {};
    document.body.setAttribute('data-view', state.view);
    if (state.view === 'hero') {
      main.innerHTML = heroHTML();
      bindHero();
      if (mobileBar) mobileBar.hidden = true;
      if (toTop) toTop.hidden = true;
      document.title = 'Aab-e-Hayat — A Reading Edition';
      announce('Aab-e-Hayat. ' + DATA.length + ' chapters. Start reading or continue.');
    } else {
      main.innerHTML = readerHTML();
      bindReader();
      if (mobileBar) mobileBar.hidden = false;
      var chapter = DATA[state.chapter];
      document.title = 'Chapter ' + chapter.id + ' · Aab-e-Hayat';
      announce('Chapter ' + chapter.id + ', page ' + (state.page + 1) + ' of ' + chapter.pages.length + '.');
      if (options.focusTitle) {
        var title = $('#chapterTitle');
        if (title) { try { title.focus({ preventScroll: true }); } catch (e) { title.focus(); } }
      }
    }
    updateSidebarActive();
    applyTheme();
    applyFont();
    updateTopbar();
    updateToTop();
    if (options.scroll !== false) main.scrollTop = 0;
  }

  function updateTopbar() {
    var themeBtn = $('#themeBtn');
    if (themeBtn) themeBtn.setAttribute('aria-expanded', String(state.themeMenuOpen));
    var menuBtn = $('#menuBtn');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', String(state.drawerOpen));
    var count = $('#sidebarCount');
    if (count) count.textContent = DATA.length + ' chapters · ' + TOTAL_PAGES + ' pages';
  }

  function updateToTop() {
    if (!toTop) return;
    var show = state.view === 'reader' && main.scrollTop > 700;
    toTop.hidden = !show;
  }

  function updateMobileBar() {
    if (!mobileBar) return;
    var chapter = DATA[state.chapter];
    if (!chapter) return;
    var atStart = state.chapter === 0 && state.page === 0;
    var atEnd = state.chapter === DATA.length - 1 && state.page === chapter.pages.length - 1;
    var bm = $('#mBookmark');
    if (bm) {
      var saved = isBookmarked(chapter.id, state.page);
      bm.classList.toggle('is-on', saved);
      bm.setAttribute('aria-label', saved ? 'Remove bookmark' : 'Bookmark this page');
      bm.innerHTML = (saved ? ICON.bookmarkFilled : ICON.bookmark) + '<span>Save</span>';
    }
    var prev = $('#mPrev');
    var next = $('#mNext');
    if (prev) prev.disabled = atStart;
    if (next) next.disabled = atEnd;
  }

  /* ---------- Navigation ---------- */
  function routeFor(chapterIndex, page) {
    return '#/ch/' + DATA[chapterIndex].id + '/p/' + (page + 1);
  }

  function writeRoute(chapterIndex, page, replace) {
    var hash = routeFor(chapterIndex, page);
    if (window.location.hash === hash) return;
    try {
      var url = window.location.pathname + window.location.search + hash;
      if (replace) window.history.replaceState({ chapter: chapterIndex, page: page }, '', url);
      else window.history.pushState({ chapter: chapterIndex, page: page }, '', url);
    } catch (e) {
      window.location.hash = hash;
    }
  }

  function parseRoute() {
    var hash = window.location.hash || '';
    var match = hash.match(/^#\/ch\/(\d+)(?:\/p\/(\d+))?/);
    if (match) {
      var index = CHAPTER_BY_ID[Number(match[1])];
      if (index !== undefined) {
        var page = clamp((Number(match[2]) || 1) - 1, 0, DATA[index].pages.length - 1);
        return { view: 'reader', chapter: index, page: page };
      }
    }
    return { view: 'hero' };
  }

  function openChapter(index, page, options) {
    options = options || {};
    if (!Number.isInteger(index) || index < 0 || index >= DATA.length) return;
    var chapter = DATA[index];
    state.view = 'reader';
    state.chapter = index;
    state.page = clamp(Number.isInteger(page) ? page : 0, 0, chapter.pages.length - 1);
    if (!options.keepHighlight) state.highlight = null;
    writeRoute(index, state.page, options.replace === true);
    render({ focusTitle: options.focusTitle !== false });
    scheduleResume();
    if (state.drawerOpen) closeDrawer(false);
  }

  function goPage(page) {
    var chapter = DATA[state.chapter];
    if (!chapter) return;
    var next = clamp(page, 0, chapter.pages.length - 1);
    if (next === state.page) return;
    state.page = next;
    state.highlight = null;
    writeRoute(state.chapter, state.page, true);
    render({ focusTitle: false });
    scheduleResume();
  }

  function nextPageOrChapter() {
    var chapter = DATA[state.chapter];
    if (!chapter) return;
    if (state.page < chapter.pages.length - 1) goPage(state.page + 1);
    else if (state.chapter < DATA.length - 1) openChapter(state.chapter + 1, 0);
    else toast('You have reached the end of the book.');
  }

  function prevPageOrChapter() {
    var chapter = DATA[state.chapter];
    if (!chapter) return;
    if (state.page > 0) goPage(state.page - 1);
    else if (state.chapter > 0) openChapter(state.chapter - 1, DATA[state.chapter - 1].pages.length - 1);
    else toast('This is the beginning of the book.');
  }

  function goHome() {
    state.view = 'hero';
    state.highlight = null;
    try { window.history.pushState({ view: 'hero' }, '', window.location.pathname + window.location.search + '#/'); } catch (e) { window.location.hash = '#/'; }
    render();
    if (state.drawerOpen) closeDrawer(false);
    if (mobileBar) mobileBar.hidden = true;
  }

  function applyRoute(route) {
    if (route.view === 'reader') {
      state.view = 'reader';
      state.chapter = route.chapter;
      state.page = route.page;
      state.highlight = null;
      render({ focusTitle: true });
      scheduleResume();
    } else {
      state.view = 'hero';
      render();
    }
  }

  /* ---------- Bookmarks ---------- */
  function toggleBookmark() {
    if (state.view !== 'reader') return;
    var chapter = DATA[state.chapter];
    var key = { chapterId: chapter.id, page: state.page };
    var index = state.bookmarks.findIndex(function (b) { return b.chapterId === key.chapterId && b.page === key.page; });
    if (index >= 0) {
      state.bookmarks.splice(index, 1);
      toast('Bookmark removed.');
    } else {
      state.bookmarks.unshift({ chapterId: key.chapterId, page: key.page, createdAt: Date.now() });
      state.bookmarks = state.bookmarks.slice(0, 200);
      toast('Page bookmarked.');
    }
    saveBookmarks();
    var bm = $('#bookmarkBtn');
    if (bm) {
      var saved = isBookmarked(chapter.id, state.page);
      bm.classList.toggle('is-on', saved);
      bm.setAttribute('aria-pressed', String(saved));
      bm.innerHTML = (saved ? ICON.bookmarkFilled : ICON.bookmark) + (saved ? 'Saved' : 'Save page');
    }
    renderBookmarks();
    updateMobileBar();
  }

  function toggleSpeakers() {
    state.speakers = !state.speakers;
    storage.set(STORAGE.speakers, state.speakers ? '1' : '0');
    var card = $('#pageCard');
    if (card) card.classList.toggle('show-speakers', state.speakers);
    var btn = $('#speakerBtn');
    if (btn) {
      btn.classList.toggle('is-on', state.speakers);
      btn.setAttribute('aria-pressed', String(state.speakers));
    }
    toast(state.speakers ? 'Speaker labels on.' : 'Speaker labels off.');
  }

  /* ---------- Search ---------- */
  function ensureSearchIndex() {
    if (state.searchIndex) return state.searchIndex;
    var index = [];
    DATA.forEach(function (chapter, ci) {
      chapter.pages.forEach(function (html, pi) {
        var text = stripHTML(html);
        index.push({ ci: ci, pi: pi, text: text, lower: text.toLowerCase() });
      });
    });
    state.searchIndex = index;
    return index;
  }

  function highlightSnippet(text, query) {
    var lower = text.toLowerCase();
    var q = query.toLowerCase();
    var at = lower.indexOf(q);
    if (at < 0) return escapeHTML(text);
    var before = escapeHTML(text.slice(0, at));
    var match = escapeHTML(text.slice(at, at + query.length));
    var after = escapeHTML(text.slice(at + query.length));
    return before + '<mark>' + match + '</mark>' + after;
  }

  function runSearch(query) {
    state.searchQuery = query;
    var q = query.trim();
    searchClear.hidden = !q;
    if (q.length < 2) {
      searchStatus.textContent = 'Type at least two letters to search inside the book.';
      searchResults.innerHTML = '';
      state.searchResults = [];
      return;
    }
    var index;
    try { index = ensureSearchIndex(); }
    catch (e) {
      searchStatus.textContent = 'Search could not be prepared.';
      return;
    }
    var lower = q.toLowerCase();
    var results = [];
    for (var i = 0; i < index.length && results.length < 60; i++) {
      var page = index[i];
      var at = page.lower.indexOf(lower);
      if (at === -1) continue;
      var start = Math.max(0, at - 75);
      var end = Math.min(page.text.length, at + q.length + 105);
      var snippet = (start > 0 ? '… ' : '') + page.text.slice(start, end) + (end < page.text.length ? ' …' : '');
      results.push({ ci: page.ci, pi: page.pi, snippet: snippet });
    }
    state.searchResults = results;
    if (!results.length) {
      searchStatus.textContent = 'No passages found for “' + q + '”.';
      searchResults.innerHTML = '<div class="search-empty">Try a character name, a place, or a shorter phrase.</div>';
      return;
    }
    searchStatus.textContent = results.length + (results.length === 60 ? '+' : '') + ' passages found.';
    searchResults.innerHTML = results.map(function (r, i) {
      var chapter = DATA[r.ci];
      return '<button class="search-result" type="button" data-result="' + i + '">' +
        '<small>Chapter ' + chapter.id + ' · Page ' + (r.pi + 1) + '</small>' +
        '<p>' + highlightSnippet(r.snippet, q) + '</p>' +
        '</button>';
    }).join('');
  }

  function openSearch() {
    if (!searchOverlay) return;
    state.searchOpen = true;
    searchOverlay.hidden = false;
    document.body.classList.add('search-open');
    if (searchInput) {
      searchInput.value = state.searchQuery || '';
      setTimeout(function () { searchInput.focus(); }, 30);
    }
    if (state.searchQuery && state.searchQuery.trim().length >= 2) runSearch(state.searchQuery);
    else {
      searchStatus.textContent = 'Search every chapter for a name, a line, or a feeling.';
      searchResults.innerHTML = '';
    }
  }

  function closeSearch() {
    if (!searchOverlay) return;
    state.searchOpen = false;
    searchOverlay.hidden = true;
    document.body.classList.remove('search-open');
    var btn = $('#searchBtn');
    if (btn) btn.focus();
  }

  function openSearchResult(index) {
    var result = state.searchResults[index];
    if (!result) return;
    var q = state.searchQuery.trim();
    state.highlight = q;
    closeSearch();
    openChapter(result.ci, result.pi, { keepHighlight: true, focusTitle: true });
    toast('Chapter ' + DATA[result.ci].id + ' · page ' + (result.pi + 1));
  }

  function highlightInElement(root, query) {
    var q = String(query || '').trim();
    if (!q) return;
    var lowerQ = q.toLowerCase();
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        if (node.parentElement && node.parentElement.closest('mark,script,style')) return NodeFilter.FILTER_REJECT;
        return node.nodeValue.toLowerCase().indexOf(lowerQ) !== -1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      var text = node.nodeValue;
      var lower = text.toLowerCase();
      var at = lower.indexOf(lowerQ);
      if (at === -1) return;
      var frag = document.createDocumentFragment();
      var last = 0;
      while (at !== -1) {
        frag.appendChild(document.createTextNode(text.slice(last, at)));
        var mark = document.createElement('mark');
        mark.className = 'search-hit';
        mark.textContent = text.slice(at, at + q.length);
        frag.appendChild(mark);
        last = at + q.length;
        at = lower.indexOf(lowerQ, last);
      }
      frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  /* ---------- Theme / font ---------- */
  function setTheme(theme) {
    state.theme = theme;
    storage.set(STORAGE.theme, theme);
    state.themeMenuOpen = false;
    var menu = $('#themeMenu');
    if (menu) menu.hidden = true;
    applyTheme();
    toast('Theme: ' + (theme === 'auto' ? 'follow system' : theme));
  }

  function changeFont(delta) {
    state.size = clamp(state.size + delta, 15, 26);
    storage.set(STORAGE.font, state.size);
    applyFont();
    toast('Text size: ' + state.size + 'px');
  }

  /* ---------- Drawer / focus ---------- */
  function focusable(container) {
    return $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
      .filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
  }

  function trapFocus(container, event) {
    if (event.key !== 'Tab') return;
    var items = focusable(container);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  /* ---------- About ---------- */
  function openAbout() {
    if (!aboutDialog) return;
    var pages = $('#aboutPages');
    var words = $('#aboutWords');
    var time = $('#aboutTime');
    if (pages) pages.textContent = TOTAL_PAGES;
    if (words) words.textContent = formatNumber(TOTAL_WORDS);
    if (time) time.textContent = totalReadingTime();
    if (typeof aboutDialog.showModal === 'function') aboutDialog.showModal();
    else aboutDialog.setAttribute('open', '');
  }

  function closeAbout() {
    if (!aboutDialog) return;
    if (typeof aboutDialog.close === 'function') aboutDialog.close();
    else aboutDialog.removeAttribute('open');
  }

  /* ---------- Events ---------- */
  function bindStaticEvents() {
    var menuBtn = $('#menuBtn');
    if (menuBtn) menuBtn.addEventListener('click', function () {
      if (state.drawerOpen) closeDrawer();
      else openDrawer();
    });
    var sidebarClose = $('#sidebarClose');
    if (sidebarClose) sidebarClose.addEventListener('click', function () { closeDrawer(); });
    if (scrim) scrim.addEventListener('click', function () { closeDrawer(); });

    $('#tabChapters').addEventListener('click', function () { setTab('chapters'); });
    $('#tabBookmarks').addEventListener('click', function () { setTab('bookmarks'); });

    chapterFilter.addEventListener('input', function (e) {
      state.filter = e.target.value;
      buildChapterList();
    });

    chapterList.addEventListener('click', function (e) {
      var btn = e.target.closest('.chapter-item');
      if (!btn) return;
      var index = Number(btn.getAttribute('data-index'));
      openChapter(index, 0);
      if (mobileQuery && mobileQuery.matches) closeDrawer(false);
    });

    bookmarkList.addEventListener('click', function (e) {
      var remove = e.target.closest('[data-remove]');
      if (remove) {
        var ri = Number(remove.getAttribute('data-remove'));
        var sorted = state.bookmarks.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
        var target = sorted[ri];
        state.bookmarks = state.bookmarks.filter(function (b) { return !(b.chapterId === target.chapterId && b.page === target.page); });
        saveBookmarks();
        renderBookmarks();
        toast('Bookmark removed.');
        return;
      }
      var jump = e.target.closest('[data-bm]');
      if (jump) {
        var sorted2 = state.bookmarks.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
        var b = sorted2[Number(jump.getAttribute('data-bm'))];
        if (!b) return;
        var ci = CHAPTER_BY_ID[b.chapterId];
        if (ci === undefined) return;
        openChapter(ci, b.page);
        if (mobileQuery && mobileQuery.matches) closeDrawer(false);
      }
    });

    $('#themeBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      state.themeMenuOpen = !state.themeMenuOpen;
      var menu = $('#themeMenu');
      if (menu) menu.hidden = !state.themeMenuOpen;
      updateTopbar();
    });
    $$('[data-theme-choice]').forEach(function (btn) {
      btn.addEventListener('click', function () { setTheme(btn.getAttribute('data-theme-choice')); });
    });
    document.addEventListener('click', function (e) {
      if (!state.themeMenuOpen) return;
      if (e.target.closest('.theme-wrap')) return;
      state.themeMenuOpen = false;
      var menu = $('#themeMenu');
      if (menu) menu.hidden = true;
      updateTopbar();
    });

    $('#fontDown').addEventListener('click', function () { changeFont(-1); });
    $('#fontUp').addEventListener('click', function () { changeFont(1); });

    $('#searchBtn').addEventListener('click', openSearch);
    $('#searchClose').addEventListener('click', closeSearch);
    if (searchOverlay) {
      searchOverlay.addEventListener('click', function (e) { if (e.target === searchOverlay) closeSearch(); });
    }
    searchInput.addEventListener('input', function () {
      var value = searchInput.value;
      clearTimeout(searchInput._timer);
      searchInput._timer = setTimeout(function () { runSearch(value); }, 160);
    });
    searchClear.addEventListener('click', function () {
      searchInput.value = '';
      runSearch('');
      searchInput.focus();
    });
    searchResults.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-result]');
      if (btn) openSearchResult(Number(btn.getAttribute('data-result')));
    });

    $('#aboutBtn').addEventListener('click', openAbout);
    $('#aboutClose').addEventListener('click', closeAbout);
    $('#aboutDone').addEventListener('click', closeAbout);

    $('#mPrev').addEventListener('click', prevPageOrChapter);
    $('#mNext').addEventListener('click', nextPageOrChapter);
    $('#mToc').addEventListener('click', openDrawer);
    $('#mBookmark').addEventListener('click', toggleBookmark);

    $('#homeBtn').addEventListener('click', function (e) {
      e.preventDefault();
      goHome();
    });

    if (toTop) toTop.addEventListener('click', function () {
      var behavior = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      main.scrollTo({ top: 0, behavior: behavior });
    });

    main.addEventListener('scroll', updateToTop, { passive: true });

    document.addEventListener('keydown', function (e) {
      if (state.searchOpen) {
        if (e.key === 'Escape') { e.preventDefault(); closeSearch(); }
        else if (searchOverlay) trapFocus(searchOverlay, e);
        return;
      }
      if (e.key === 'Escape') {
        if (state.themeMenuOpen) {
          state.themeMenuOpen = false;
          var menu = $('#themeMenu');
          if (menu) menu.hidden = true;
          updateTopbar();
          return;
        }
        if (state.drawerOpen) { closeDrawer(); return; }
        return;
      }
      if (state.view !== 'reader') {
        if (e.key === '/' && !isTyping(e.target)) { e.preventDefault(); openSearch(); }
        return;
      }
      if (isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); nextPageOrChapter(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prevPageOrChapter(); }
      else if (e.key === '/' || (e.key === 'k' && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); openSearch(); }
      else if (e.key === 'b') { e.preventDefault(); toggleBookmark(); }
      else if (e.key === 't') {
        e.preventDefault();
        if (mobileQuery && mobileQuery.matches) openDrawer();
        else chapterFilter.focus();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (!state.drawerOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); closeDrawer(); return; }
      trapFocus(sidebar, e);
    });

    window.addEventListener('popstate', function () { applyRoute(parseRoute()); });
    window.addEventListener('hashchange', function () {
      var route = parseRoute();
      var currentHash = state.view === 'reader' ? routeFor(state.chapter, state.page) : '#/';
      if (window.location.hash !== currentHash) applyRoute(route);
    });
    window.addEventListener('resize', syncSidebarMode);

    if (mediaQuery && mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', function () { if (state.theme === 'auto') applyTheme(); });
    }

    window.addEventListener('pagehide', saveResumeNow);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') saveResumeNow(); });

    // Swipe navigation on touch devices
    var touch = null;
    main.addEventListener('touchstart', function (e) {
      if (state.view !== 'reader' || e.touches.length !== 1) return;
      var t = e.target;
      if (t.closest('button,a,input,textarea,select')) return;
      touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    main.addEventListener('touchend', function (e) {
      if (!touch || state.view !== 'reader') return;
      var t = e.changedTouches[0];
      var dx = t.clientX - touch.x;
      var dy = t.clientY - touch.y;
      touch = null;
      if (Math.abs(dx) < 65 || Math.abs(dy) > 45) return;
      var selection = window.getSelection ? window.getSelection() : null;
      if (selection && !selection.isCollapsed) return;
      if (dx < 0) nextPageOrChapter();
      else prevPageOrChapter();
    }, { passive: true });
  }

  function isTyping(target) {
    if (!target || !target.matches) return false;
    return target.matches('input, textarea, select') || target.isContentEditable;
  }

  /* ---------- Boot ---------- */
  function fatal(message) {
    if (!main) return;
    main.innerHTML = '<div class="reader-wrap"><div class="boot" style="min-height:60vh">' +
      '<div class="boot-mark">!</div>' +
      '<h1 style="font-family:var(--font-display);font-size:28px;margin:0;color:var(--ink)">The book could not open</h1>' +
      '<p style="max-width:44ch;line-height:1.7">' + escapeHTML(message) + '</p>' +
      '<button class="btn btn-primary" id="reloadBtn" type="button">Reload the edition</button>' +
      '</div></div>';
    var reload = $('#reloadBtn');
    if (reload) reload.addEventListener('click', function () { window.location.reload(); });
    if (mobileBar) mobileBar.hidden = true;
  }

  function boot() {
    if (!DATA.length) {
      fatal('No chapters were found. Check that data.js is present and intact, then reload.');
      return;
    }
    buildChapterList();
    renderBookmarks();
    setTab('chapters');
    applyTheme();
    applyFont();
    bindStaticEvents();
    syncSidebarMode();
    var route = parseRoute();
    applyRoute(route);
    if (state.view === 'hero') {
      // If the reader has a saved position, keep it on the hero for the Continue button.
      state.resume = readResume();
    }
    updateTopbar();
  }

  boot();
})();
