/* Static legal pages: same language detection and selector as the app. Both language versions are in the HTML; CSS shows the active one. */
(async function () {
  await initLang();
  const paint = () => {
    document.querySelectorAll('[data-t]').forEach(function (n) { n.textContent = t(n.dataset.t); });
    document.getElementById('langslot').innerHTML = langSwitchHTML();
    const page = document.body.dataset.page;
    document.title = t(page === 'privacy' ? 'r_privacy.1' : page === 'support' ? 'support.title' : 'r_terms.1') + ' — ' + t('r_landing.43');
    document.querySelectorAll('[data-wa]').forEach(function (a) {   // the platform owner's WhatsApp, from config.js
      var n = String((window.MAHALLI_CONFIG || {}).ownerWhatsApp || '').replace(/\D/g, '');
      if (!n) { a.hidden = true; return; }
      a.href = 'https://wa.me/' + n; a.textContent = '+' + n; a.target = '_blank'; a.rel = 'noopener';
    });
    document.querySelectorAll('[data-mail]').forEach(function (a) {
      var e = (window.MAHALLI_CONFIG || {}).supportEmail || '';
      a.href = 'mailto:' + e; a.textContent = e;
    });
  };
  window.onLangChange = paint;
  paint();
})();
