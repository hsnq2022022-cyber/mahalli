document.querySelectorAll('[data-mail]').forEach(function(a){
  var e=(window.MAHALLI_CONFIG||{}).supportEmail||'';
  a.href='mailto:'+e; a.textContent=e;
});
