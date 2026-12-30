/* Visitor analytics for the static SEO pages (/projects/, /areas/, /area/*, /project/*, /new-launch/*).
 * Loads Vercel Web Analytics (page view) and records one traffic_source event with the external referrer host
 * and utm_source / utm_medium / utm_campaign / utm_content, plus project_detail on /project/* and /new-launch/*.
 * No personal data, no cookies. Shares the tab's first-touch source (sessionStorage "mpi_src") with the app. */
(function () {
  try {
    window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
    var s = document.createElement('script');
    s.defer = true;
    s.src = '/_vercel/insights/script.js';
    s.dataset.sdkn = '@vercel/analytics/static';
    document.head.appendChild(s);

    var UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
    var KEY = 'mpi_src';
    function utmFrom(qs) {
      var out = {}, p = new URLSearchParams(qs || '');
      UTM.forEach(function (k) { var v = p.get(k); if (v) out[k] = String(v).slice(0, 100); });
      return out;
    }
    function refHost() {
      try { if (!document.referrer) return ''; var u = new URL(document.referrer); return u.host && u.host !== location.host ? u.host : ''; } catch (e) { return ''; }
    }
    var saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
    var h = location.hash || '', qi = h.indexOf('?');
    var utm = utmFrom(qi >= 0 ? h.slice(qi + 1) : ''), q2 = utmFrom(location.search);
    for (var k in q2) utm[k] = q2[k];
    var hasNew = Object.keys(utm).length > 0;
    var same = saved && UTM.every(function (k) { return (saved[k] || '') === (utm[k] || ''); });
    var src;
    if (saved && (!hasNew || same)) src = saved;
    else {
      src = { referrer: refHost() || (saved && saved.referrer) || '' };
      UTM.forEach(function (k) { if (utm[k]) src[k] = utm[k]; });
      try { sessionStorage.setItem(KEY, JSON.stringify(src)); } catch (e) {}
    }
    function props() {
      var o = { referrer: src.referrer || 'direct' };
      UTM.forEach(function (k) { if (src[k]) o[k] = src[k]; });
      return o;
    }
    var path = location.pathname;
    var type = /^\/project\//.test(path) ? 'project' : /^\/new-launch\//.test(path) ? 'new_launch' : /^\/area\//.test(path) ? 'area' : path.replace(/\//g, '') || 'other';
    var t = props(); t.surface = 'static'; t.page_type = type; t.landing = path;
    window.va('event', { name: 'traffic_source', data: t });
    var m = path.match(/^\/(project|new-launch)\/([^/]+)/);
    if (m) {
      var d = props(); d.surface = 'static'; d.kind = m[1] === 'project' ? 'completed' : 'launch';
      try { d.id = decodeURIComponent(m[2]).slice(0, 120); } catch (e) { d.id = m[2].slice(0, 120); }
      window.va('event', { name: 'project_detail', data: d });
    }
  } catch (e) { /* analytics must never break the page */ }
})();
