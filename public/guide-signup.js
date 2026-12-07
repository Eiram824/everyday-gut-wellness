/* Inline free-guide signup on the static guide pages (no third-party script).
   Posts to /api/subscribe exactly like the homepage form, then offers the PDF right away. */
(function () {
  var form = document.getElementById('free-guide-form');
  if (!form) return;
  var box = form.closest('.cta');
  var msg = form.querySelector('.su-msg');
  var btn = form.querySelector('button[type=submit]');
  var done = false;
  try { done = !!localStorage.getItem('gut_reset_subscriber'); } catch (e) {}
  function success(note) {
    box.innerHTML =
      '<h2>Your guide is ready</h2>' +
      '<p>' + note + '</p>' +
      '<a class="btn" href="/The-7-Day-Gentle-Gut-Reset-Guide.pdf" download>Download the free PDF guide</a>';
  }
  if (done) { success('You already have the 7-Day Gentle Gut Reset Guide. Here it is again any time you need it.'); return; }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = (form.email.value || '').trim().toLowerCase();
    var name = (form.firstname.value || '').trim() || 'Reader';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Please enter a valid email address.'; form.email.focus(); return; }
    msg.textContent = ''; btn.disabled = true; btn.textContent = 'Sending...';
    fetch('/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name, email: email, source: 'ebook_lead_modal', marketingConsent: true })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok || res.d.success !== true) throw new Error(res.d.error || 'We could not save your signup. Please try again.');
        try { localStorage.setItem('gut_reset_subscriber', JSON.stringify({ name: name, email: email, marketingConsent: true, date: new Date().toISOString() })); } catch (e) {}
        if (window.gtag) window.gtag('event', 'generate_lead', { event_category: 'Lead Capture', event_label: '7-Day Gentle Gut Reset Guide (guide page)' });
        success(res.d.emailDeliveryStatus === 'queued'
          ? 'Thank you! We also sent it to your inbox. If you do not see it, check the Promotions tab.'
          : 'Thank you! Save your PDF below.');
      })
      .catch(function (err) {
        msg.textContent = err.message || 'Something went wrong. Please try again.';
        btn.disabled = false; btn.textContent = 'Send me the free guide';
      });
  });
})();
