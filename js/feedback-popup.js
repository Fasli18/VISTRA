(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : null; }
  function closePopup() {
    document.getElementById('feedbackPopup')?.close();
  }

  window.showFeedbackPopup = function (data, elapsed) {
    data = data || {};
    closePopup();

    var official  = data.evaluation_status === 'published';
    var composite = data.composite || {};
    var scores    = data.scores || {};
    var duration  = (typeof formatDuration === 'function') ? formatDuration(elapsed) : '--';
    var t         = official ? healthTone(composite.category) : 'neutral';
    var total     = num(composite.scoreOn5);

    var items = Object.keys(scores).map(function (k) {
      var s   = scores[k] || {};
      var val = num(s.scoreOn5);
      var pct = val !== null ? val / 5 * 100 : (num(s.normScore) !== null ? num(s.normScore) * 100 : 0);
      var factor = FACTOR_PROFILE_FACTORS.find(item => item.code === k);
      return { key:k, label:factor?.label || k, val:val, pct:Math.max(0, Math.min(100, pct)) };
    });

    var factorsHtml = items.map(function (f) {
      return '<div class="kf-factor" data-factor="' + esc(f.key) + '">' +
        '<div class="kf-factor-top"><span>' + esc(f.label) + '</span>' +
        '<b>' + displayScore(f.val) + '<small> / 5</small></b></div>' +
        '<div class="kf-bar" aria-hidden="true"><span style="width:' + f.pct + '%"></span></div></div>';
    }).join('');

    var withVal = items.filter(function (f) { return f.val !== null; });
    var insightHtml = '';
    if (withVal.length >= 2) {
      var hi = withVal.reduce(function (a, b) { return b.val > a.val ? b : a; });
      var lo = withVal.reduce(function (a, b) { return b.val < a.val ? b : a; });
      if (hi.val !== lo.val) {
        insightHtml =
          '<div class="kf-insights">' +
            '<span class="kf-chip kf-chip-up">▲ Terkuat: <b>' + esc(hi.label) + '</b> ' + displayScore(hi.val) + '</span>' +
            '<span class="kf-chip kf-chip-down">▼ Terendah: <b>' + esc(lo.label) + '</b> ' + displayScore(lo.val) + '</span>' +
          '</div>';
      }
    }

    var R = 52, C = 2 * Math.PI * R;
    var gaugeOffset = C * (1 - (total !== null ? Math.max(0, Math.min(1, total / 5)) : 0));

    var warn = (data.warnings && data.warnings.length && data.warnings[0] && data.warnings[0].message)
      ? '<div class="kf-warn"><span>⚠</span><div><b>Catatan</b>' + esc(data.warnings[0].message) + '</div></div>' : '';

    var popup = document.createElement('dialog');
    popup.id = 'feedbackPopup';
    popup.className = 'kf-overlay';
    popup.setAttribute('aria-labelledby', 'kfTitle');
    popup.innerHTML =
      '<div class="kf-card">' +
        '<button type="button" class="kf-x" aria-label="Tutup" data-kf-close>&times;</button>' +
        '<div class="kf-hero">' +
          '<div class="kf-check"><svg viewBox="0 0 52 52" width="34" height="34" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 27l8 8 16-17"/></svg></div>' +
          '<h2 id="kfTitle">Evaluasi berhasil disimpan</h2>' +
          (official ? '<p>Hasil gabungan tersedia di beranda.</p>' : '<p>Skor resmi tersedia setelah syarat evaluasi gabungan terpenuhi.</p>') +
        '</div>' +
        '<div class="kf-body">' +
          '<div class="kf-summary">' +
            '<div class="kf-gauge" data-tone="' + t + '">' +
              '<svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">' +
                '<circle cx="60" cy="60" r="' + R + '" class="kf-ring-bg"/>' +
                '<circle cx="60" cy="60" r="' + R + '" class="kf-ring" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + gaugeOffset.toFixed(1) + '"/>' +
              '</svg>' +
              '<div class="kf-gauge-text"><strong>' + displayScore(total) + '</strong><span>/ 5</span></div>' +
            '</div>' +
            '<div class="kf-meta">' +
              (official && composite.category ? '<span class="v-status v-status--' + t + '">' + esc(composite.category) + '</span>' : '') +
              '<div class="kf-label">' + (official ? 'Skor resmi' : 'Hasil sementara dari jawaban Anda') + '</div>' +
              '<div class="kf-row"><span>Waktu pengerjaan</span><b>' + esc(duration) + '</b></div>' +
              '<div class="kf-row"><span>ID evaluasi</span><b>#' + esc(data.submission_id || '--') + '</b></div>' +
            '</div>' +
          '</div>' +
          insightHtml +
          (factorsHtml ? '<div class="kf-section">Rincian per faktor</div><div class="kf-factors">' + factorsHtml + '</div>' : '') +
          warn +
        '</div>' +
        '<div class="kf-actions">' +
          '<button type="button" class="kf-btn kf-btn-primary" data-kf-dashboard>Buka beranda</button>' +
          '<button type="button" class="kf-btn kf-btn-ghost" data-kf-close>Tutup</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(popup);
    popup.addEventListener('close', function () {
      popup.remove();
      if (!document.activeElement?.closest('#dashboard-app')) document.getElementById('main')?.focus({preventScroll:true});
    }, {once:true});
    popup.addEventListener('click', function (event) {
      if (event.target === popup || event.target.closest('[data-kf-close]')) {
        closePopup();
      } else if (event.target.closest('[data-kf-dashboard]')) {
        closePopup();
        navigate('home');
      }
    });
    popup.showModal();
  };
})();
