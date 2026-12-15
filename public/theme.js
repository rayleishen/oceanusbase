// Night mode toggle (the half-filled circle in the top bar, between Search and About).
// The choice is kept in this browser; the page starts in normal mode until a visitor switches.
(function () {
  var root = document.documentElement, btn = document.getElementById('theme-btn');
  function show() {
    var dark = root.dataset.theme === 'dark';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.title = dark ? 'Normal mode' : 'Night mode';
    btn.setAttribute('aria-label', btn.title);
  }
  btn.addEventListener('click', function () {
    var dark = root.dataset.theme !== 'dark';
    if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
    show();
  });
  show();
})();
