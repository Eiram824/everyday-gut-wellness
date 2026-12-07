/*
 * Everyday Gut Wellness: cookie consent + Google Analytics and Pinterest tag loader.
 *
 * - UK/EU/EEA/Swiss visitors (detected by browser time zone): Analytics stays
 *   OFF until the visitor clicks "Accept" (UK PECR / EU GDPR opt-in).
 * - Everyone else (US, Canada, Australia, ...): Analytics runs by default and
 *   the visitor can turn it off with "Reject" (CCPA-style opt-out).
 * - Uses Google Consent Mode v2. Google advertising signals are always denied.
 * - Pinterest tag (measures visits and sign-ups that come from Pinterest) follows
 *   the same choice, and never loads when the browser sends Global Privacy
 *   Control (treated as an opt-out of "sharing" under US state privacy laws).
 *   No email or other personal data is passed to Pinterest (no enhanced match).
 * - The choice is remembered in localStorage; "Cookie settings" in the footer
 *   reopens the banner via window.egwCookieSettings().
 */
(function () {
  var GA_ID = 'G-JE9KCKNQ54';
  var PIN_TAG_ID = '__PIN_TAG_ID__';
  var KEY = 'egw_cookie_consent';

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  function read() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function write(v) {
    try { localStorage.setItem(KEY, v); } catch (e) { /* storage blocked */ }
  }

  var tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* ignore */ }
  var optInRegion = /^(Europe\/|Atlantic\/(Reykjavik|Canary|Madeira|Azores|Faroe))/.test(tz);

  var stored = read();
  var analyticsAllowed = stored ? stored === 'granted' : !optInRegion;

  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: analyticsAllowed ? 'granted' : 'denied',
    wait_for_update: 500
  });

  var loaded = false;
  function loadAnalytics() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
  }

  var gpc = navigator.globalPrivacyControl === true;
  var pinLoaded = false;
  function loadPinterest() {
    if (pinLoaded || gpc || !/^\d{10,}$/.test(PIN_TAG_ID)) return;
    pinLoaded = true;
    var q = function () { q.queue.push(Array.prototype.slice.call(arguments)); };
    q.queue = [];
    q.version = '3.0';
    window.pintrk = window.pintrk || q;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://s.pinimg.com/ct/core.js';
    document.head.appendChild(s);
    window.pintrk('load', PIN_TAG_ID);
    window.pintrk('page');
    window.pintrk('track', 'pagevisit');
  }

  // Basic consent mode: no third-party script is downloaded until allowed.
  if (analyticsAllowed) { loadAnalytics(); loadPinterest(); }

  // Lets the sign-up form report a lead to Pinterest (only if the tag is loaded).
  window.egwTrackLead = function () {
    if (pinLoaded && window.pintrk) window.pintrk('track', 'lead', { lead_type: 'free_guide' });
  };

  function setChoice(granted) {
    write(granted ? 'granted' : 'denied');
    window.gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
    if (granted) {
      loadAnalytics();
      loadPinterest();
    } else {
      // Remove existing Google Analytics and Pinterest cookies for this site.
      document.cookie.split(';').forEach(function (c) {
        var name = c.split('=')[0].trim();
        if (/^(_ga|_pin_unauth|_derived_epik|_epik)/.test(name)) {
          var host = location.hostname.replace(/^www\./, '');
          ['', '; domain=' + host, '; domain=.' + host].forEach(function (d) {
            document.cookie = name + '=; Max-Age=0; path=/' + d;
          });
        }
      });
    }
    hide();
  }

  var banner = null;
  function hide() {
    if (banner) { banner.remove(); banner = null; }
  }

  function show() {
    if (banner) return;
    banner = document.createElement('div');
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Cookie preferences');
    banner.style.cssText = [
      'position:fixed', 'left:16px', 'right:16px', 'bottom:16px', 'z-index:2147483000',
      'max-width:640px', 'margin:0 auto', 'background:#FFFFFF', 'color:#2C2A26',
      'border:1px solid #E5DFD5', 'border-radius:14px', 'box-shadow:0 10px 30px rgba(0,0,0,.18)',
      'padding:16px 18px', "font:14px/1.55 'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif"
    ].join(';');
    banner.innerHTML =
      '<p style="margin:0 0 12px">We use Google Analytics and the Pinterest tag to see which pages are useful ' +
      'and which visits come from Pinterest. You can change this any time under &ldquo;Cookie settings&rdquo;. ' +
      '<a href="/privacy#cookies" style="color:#14382B;text-decoration:underline">Privacy Policy</a></p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="button" data-c="reject" style="flex:1 1 140px;min-height:44px;padding:10px 16px;border-radius:999px;border:2px solid #14382B;background:#FFFFFF;color:#14382B;font-weight:700;cursor:pointer">Reject</button>' +
      '<button type="button" data-c="accept" style="flex:1 1 140px;min-height:44px;padding:10px 16px;border-radius:999px;border:2px solid #14382B;background:#14382B;color:#FFFFFF;font-weight:700;cursor:pointer">Accept</button>' +
      '</div>';
    banner.addEventListener('click', function (e) {
      var t = e.target && e.target.getAttribute && e.target.getAttribute('data-c');
      if (t === 'accept') setChoice(true);
      if (t === 'reject') setChoice(false);
    });
    document.body.appendChild(banner);
  }

  window.egwCookieSettings = function () { show(); };

  // Ask once: required in opt-in regions; elsewhere it gives a clear opt-out.
  if (!stored) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', show);
    } else {
      show();
    }
  }
})();
