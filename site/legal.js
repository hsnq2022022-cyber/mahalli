/* Static legal pages: same language detection and selector as the app. Both language versions are in the HTML; CSS shows the active one. */
(async function () {
  await initLang();
  const paint = () => {
    document.querySelectorAll('[data-t]').forEach(function (n) { n.textContent = t(n.dataset.t); });
    document.getElementById('langslot').innerHTML = langSwitchHTML();
    const page = document.body.dataset.page;
    document.title = t(page === 'privacy' ? 'r_privacy.1' : 'r_terms.1') + ' — ' + t('r_landing.43');
    document.querySelectorAll('[data-mail]').forEach(function (a) {
      var e = (window.MAHALLI_CONFIG || {}).supportEmail || '';
      a.href = 'mailto:' + e; a.textContent = e;
    });
  };
  window.onLangChange = paint;
  paint();
})();
