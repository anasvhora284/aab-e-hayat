(function () {
  try {
    var saved = localStorage.getItem('aab-theme') || 'auto';
    var systemDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = saved === 'auto' ? (systemDark ? 'dark' : 'light') : saved;
    if (['light', 'sepia', 'dark'].indexOf(resolved) === -1) resolved = 'light';
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme = resolved === 'dark' ? 'dark' : 'light';
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
