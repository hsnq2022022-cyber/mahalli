/* Clickjacking guard. GitHub Pages cannot send X-Frame-Options / CSP frame-ancestors, and a <meta> CSP cannot carry frame-ancestors.
   If the page is shown inside another page's frame, hide it and try to break out. */
if (window.top !== window.self) {
  document.documentElement.style.display = 'none';
  try { window.top.location.replace(window.self.location.href); } catch (e) { /* sandboxed frame: stays hidden */ }
}
