// ── Question definitions ───────────────────────────────────────
const OWNER_QUESTIONS = {
  INS:{ key:'INS',label:'Sumber Daya (INS) — Institutional Resources',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    description:'Ketersediaan sumber daya kelembagaan dan dukungan eksternal untuk bisnis.',type:'radio3',maxVal:3,
    questions:[
      {id:'ins_oh1',text:'Apakah bisnis Anda memiliki Nomor Induk Berusaha (NIB)?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh2',text:'Apakah Anda pernah menerima bantuan pendanaan dari pemerintah?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh3',text:'Apakah Anda pernah mengikuti kegiatan yang diselenggarakan pemerintah?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh4',text:'Apakah Anda berkolaborasi dengan pedagang atau bisnis lain?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh5',text:'Apakah Anda menggunakan pemasaran digital untuk mempromosikan bisnis?',options:['1 = Tidak','2 = Dalam Proses','3 = Ya']},
      {id:'ins_oh6',text:'Apa sumber modal keuangan utama bisnis Anda?',options:['1 = Modal Sendiri','2 = Keluarga','3 = Bank/Kredit']},
    ]},
  ECT:{ key:'ECT',label:'Eksternal (ECT) — Economic Connectivity',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>`,
    description:'Kinerja ekonomi dan konektivitas bisnis dengan pasar eksternal.',type:'likert5',maxVal:5,
    questions:[
      {id:'ect_oh32',text:'Kemampuan bisnis kami menjangkau pasar atau pelanggan baru sangat baik'},
      {id:'ect_oh33',text:'Pertumbuhan penjualan bisnis kami selama setahun terakhir sangat memuaskan'},
      {id:'ect_oh34',text:'Liabilitas bisnis kami (pinjaman, utang) sangat dapat dikelola'},
      {id:'ect_oh35',text:'Situasi arus kas bisnis kami sangat sehat dan stabil'},
    ]},
  OPS:{ key:'OPS',label:'Inovasi (OPS) — Operational Stability',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>`,
    description:'Stabilitas operasional dan kemampuan bisnis mengelola proses sehari-hari.',type:'likert5',maxVal:5,
    questions:[
      {id:'ops_oh26',text:'Modal kerja mencukupi untuk operasional bisnis sehari-hari'},
      {id:'ops_oh27',text:'Perusahaan mampu membayar gaji karyawan tepat waktu'},
      {id:'ops_oh28',text:'Peralatan/mesin dalam kondisi baik dan berfungsi optimal'},
      {id:'ops_oh29',text:'Rantai pasokan bisnis berjalan lancar tanpa gangguan signifikan'},
      {id:'ops_oh30',text:'Permintaan produk/jasa dapat diprediksi dengan baik'},
      {id:'ops_oh31',text:'Kualitas hubungan jangka panjang bisnis dengan pelanggan sangat baik'},
    ]},
};

const EMPLOYEE_QUESTIONS = {
  OV:{ key:'OV',label:'Budaya (OV) — Organizational Values',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`,
    description:'Evaluasi terhadap nilai-nilai organisasi, budaya, dan integritas.',type:'likert5',maxVal:5,
    questions:[
      {id:'ov_oh18',text:'Saya merasa bebas membicarakan kesulitan kerja dengan pemimpin atau rekan saya'},
      {id:'ov_oh19',text:'Suasana di tempat kerja saya positif dan mendukung'},
      {id:'ov_oh20',text:'Semangat kerja karyawan di tempat kerja saya umumnya tinggi'},
      {id:'ov_oh21',text:'Karyawan di tempat kerja saya saling membantu saat dibutuhkan'},
      {id:'ov_oh22',text:'Tingkat kepercayaan antar karyawan di tempat kerja saya sangat kuat'},
      {id:'ov_oh23',text:'Kerja tim di tempat kerja saya sangat efektif'},
      {id:'ov_oh24',text:'Karyawan di tempat kerja saya saling menghormati'},
      {id:'ov_oh25',text:'Karyawan di tempat kerja saya memandang pekerjaan sebagai bentuk dedikasi'},
    ]},
  LDI:{ key:'LDI',label:'Kepemimpinan (LDI) — Leader Involvement',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="8" r="4"/><path d="M20 21a8 8 0 1 0-16 0"/></svg>`,
    description:'Sejauh mana manajemen terlibat aktif dalam operasional dan pengembangan SDM.',type:'likert5',maxVal:5,
    questions:[
      {id:'ldi_oh7', text:'Pemimpin Anda terhubung dengan karyawan secara personal'},
      {id:'ldi_oh8', text:'Pemimpin Anda bertindak sebagai panutan bagi karyawan'},
      {id:'ldi_oh9', text:'Pemimpin Anda terbuka untuk menerapkan ide atau saran dari karyawan'},
      {id:'ldi_oh10',text:'Pemimpin Anda terlibat langsung dalam pekerjaan sehari-hari'},
      {id:'ldi_oh11',text:'Pemimpin Anda aktif berpartisipasi dalam melatih karyawan baru'},
      {id:'ldi_oh12',text:'Pemimpin Anda memperlakukan karyawan secara adil dalam memberi sanksi dan penghargaan'},
    ]},
  WEQ:{ key:'WEQ',label:'Proses (WEQ) — Work Environment Quality',
    icon:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    description:'Kualitas lingkungan dan proses kerja yang mendukung produktivitas karyawan.',type:'likert5',maxVal:5,
    questions:[
      {id:'weq_oh13',text:'Tempat kerja bebas dari kecelakaan kerja'},
      {id:'weq_oh14',text:'Saya puas dengan jam kerja yang ditetapkan di perusahaan ini'},
      {id:'weq_oh15',text:'Beban kerja saya dapat dikelola dengan baik'},
      {id:'weq_oh16',text:'Kondisi kerja fisik (kebisingan, pencahayaan, suhu) nyaman'},
      {id:'weq_oh17',text:'Sebagian besar karyawan bertanggung jawab dan jarang absen tanpa alasan sah'},
    ]},
};

// Status lokal hanya untuk mengunci interaksi setelah status server menyatakan selesai.
let _submissionComplete = false;

function setSubmissionCompleteLayout(isComplete) {
  _submissionComplete = Boolean(isComplete);
  const grid = document.querySelector('#page-formdata .form-grid');
  if (grid) {
    grid.classList.toggle('vistra-submission-complete', _submissionComplete);
    grid.classList.remove('vistra-submission-loading');
  }
}

function setSubmissionLoadingLayout(isLoading) {
  const grid = document.querySelector('#page-formdata .form-grid');
  if (!grid) return;
  grid.classList.toggle('vistra-submission-loading', Boolean(isLoading));
  if (isLoading) grid.classList.remove('vistra-submission-complete');
}

// ── Draft Preview Modal ────────────────────────────────────────
function openPreviewModal() {
  if (_submissionComplete) { showToast('Evaluasi Anda sudah selesai dikirim.', 'success'); return; }
  const groups = getActiveGroups();
  let html = `<div style="margin-bottom:15px;font-size:13px;color:var(--gray-600)">Berikut adalah ringkasan dari jawaban yang telah Anda centang:</div>`;
  let allAnswered = true;
  let totalMissing = 0;

  groups.forEach(g => {
    let answered = 0;
    g.questions.forEach(q => {
      if (document.querySelector(`input[name="${q.id}"]:checked`)) answered++;
    });
    const missing = g.questions.length - answered;
    if (missing > 0) { allAnswered = false; totalMissing += missing; }

    const ve = document.getElementById(`calc-${g.key}`);
    const scoreText = ve && ve.textContent !== '—' ? ve.textContent : 'Belum ada data';
    const color = missing > 0 ? 'var(--danger)' : 'var(--success)';
    
    html += `
      <div class="preview-answer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <strong style="color:var(--gray-800);font-size:13px">${g.label}</strong>
          <span style="font-weight:700;font-size:14px;color:${color}">${scoreText}</span>
        </div>
        <div style="font-size:11px;color:var(--gray-500)">
          Progres: ${answered} / ${g.questions.length} dijawab ${missing > 0 ? `<span style="color:var(--danger);font-weight:600">(${missing} terlewat)</span>` : ''}
        </div>
      </div>
    `;
  });

  if (!allAnswered) {
    html = `<div class="preview-answer preview-warning">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      ${totalMissing} pertanyaan belum dijawab.
    </div>` + html;
  } else {
    html = `<div class="preview-answer preview-success">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
      Semua pertanyaan sudah dijawab.
    </div>` + html;
  }

  document.getElementById('previewModalBody').innerHTML = html;
  showModal('previewModal');
}

// ── Timer ──────────────────────────────────────────────────────
let _formStartTime = null;

function getCurrentRole() {
  try { return AppState.currentUser?.role || 'owner'; } catch { return 'owner'; }
}
function getActiveGroups() {
  const r = getCurrentRole();
  return r === 'employee'
    ? [EMPLOYEE_QUESTIONS.OV, EMPLOYEE_QUESTIONS.LDI, EMPLOYEE_QUESTIONS.WEQ]
    : [OWNER_QUESTIONS.INS, OWNER_QUESTIONS.ECT, OWNER_QUESTIONS.OPS];
}

// ── Build sidebar calc rows ────────────────────────────────────
function buildCalcRows() {
  const c = document.getElementById('calcRows');
  if (!c) return;
  c.innerHTML = getActiveGroups().map(group => `
    <div class="calc-factor" data-factor="${group.key}">
      <div class="calc-line"><span>${group.label.split(' — ')[0]}</span><strong id="calc-${group.key}">—</strong></div>
      <div class="factor-progress" aria-hidden="true"><span class="factor-progress-fill" id="bar-${group.key}"></span></div>
    </div>`).join('') + `
    <div class="calc-line calc-total"><span>Estimasi rata-rata tiga faktor</span><strong><span id="calc-avg">—</span> / 5</strong></div>`;
}

function buildFormSections() {
  const c = document.getElementById('formMainContent');
  if (!c) return;
  const role = getCurrentRole();
  const groups = getActiveGroups();
  const roleLabel = role === 'employee' ? 'Karyawan' : 'Pemilik';
  let html = `<div class="form-role"><strong>Peran Anda</strong> · ${roleLabel}</div>`;
  groups.forEach(g => { html += buildSectionHTML(g); });
  c.innerHTML = html;

  c.querySelectorAll('input[type="radio"]').forEach(r => {
    r.addEventListener('change', updateLiveCalc);
  });

  // Start timer when form is first interacted
  c.addEventListener('change', () => {
    if (!_formStartTime) _formStartTime = Date.now();
  }, { once: true });
}

// ── Build one section ──────────────────────────────────────────
function buildSectionHTML(cfg) {
  const h5 = cfg.type === 'likert5' ? `
    <div class="likert-head">
      <div class="likert-scale">
        <span>1 = Sangat tidak setuju</span><span>5 = Sangat setuju</span>
      </div>
    </div>` : '';
  const rows = cfg.questions.map((q,i) => buildRow(q,cfg.type,i)).join('');
  return `<section class="form-section" data-factor="${cfg.key}">
    <div class="section-header">
      <div class="section-icon" aria-hidden="true">${cfg.icon}</div>
      <div><h2 class="section-title">${cfg.label}</h2><div class="section-sub">${cfg.description}</div></div>
    </div>${h5}${rows}</section>`;
}

function buildRow(q, type, idx) {
  if (type === 'likert5') return `
    <div class="form-row likert-row" role="group" aria-labelledby="question-${q.id}">
      <div class="form-label" id="question-${q.id}">${idx+1}. ${q.text}</div>
      <div class="likert-options">
        ${[1,2,3,4,5].map(v=>`
          <label class="likert-opt">
            <input type="radio" name="${q.id}" value="${v}" aria-label="${v} dari 5">
            <span class="likert-dot" aria-hidden="true">${v}</span>
          </label>`).join('')}
      </div>
    </div>`;
  if (type === 'radio3') return `
    <div class="form-row" role="group" aria-labelledby="question-${q.id}">
      <div class="form-label" id="question-${q.id}">${idx+1}. ${q.text}</div>
      <div class="radio-group">
        ${q.options.map((opt,vi)=>`
          <label class="radio-option">
            <input type="radio" name="${q.id}" value="${vi+1}">
            <span class="radio-label">${opt}</span>
          </label>`).join('')}
      </div>
    </div>`;
  return '';
}

function updateLiveCalc() {
  const groups = getActiveGroups();
  let totalNorm = 0, countGroups = 0;
  groups.forEach(g => {
    const ve = document.getElementById(`calc-${g.key}`);
    const be = document.getElementById(`bar-${g.key}`);
    if (!ve || !be) return;
    const vals = g.questions.map(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      return el ? parseFloat(el.value) : null;
    }).filter(v => v !== null);
    if (!vals.length) { ve.textContent='—'; be.style.width='0%'; return; }
    const avg = vals.reduce((a,b)=>a+b,0)/vals.length;
    const pct = Math.round((avg/g.maxVal)*100);
    ve.textContent = displayScore(avg) + ' / ' + g.maxVal;
    be.style.width=pct+'%';
    totalNorm += (avg/g.maxVal); countGroups++;
  });

  const ae = document.getElementById('calc-avg');
  const ce = document.getElementById('health-cat');
  const se = document.getElementById('health-sub');
  if (!countGroups) { if(ae) ae.textContent='—'; if(ce){ce.textContent='Belum tersedia';ce.style.color='var(--ink-muted)';} if(se) se.textContent=''; return; }

  const norm = totalNorm/countGroups;
  const disp = displayScore(norm*5);
  if (ae) ae.textContent = disp;
  let cat='Perlu perhatian', catCol='var(--danger)';
  if(norm>=0.80){cat='Sangat baik';catCol='var(--success)';}
  else if(norm>=0.60){cat='Baik';catCol='var(--info)';}
  else if(norm>=0.40){cat='Cukup';catCol='var(--warning)';}
  if(ce){ce.textContent=cat;ce.style.color=catCol;}
  if(se) se.textContent='Kategori berdasarkan jawaban saat ini.';
}

// ── Collect all answers ────────────────────────────────────────
function collectAnswers() {
  const out = {};
  getActiveGroups().forEach(g => {
    g.questions.forEach(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      if (el) out[q.id] = parseInt(el.value);
    });
  });
  return out;
}

// ── Count unanswered ───────────────────────────────────────────
function countUnanswered() {
  let count = 0;
  getActiveGroups().forEach(g => {
    g.questions.forEach(q => {
      const el = document.querySelector(`input[name="${q.id}"]:checked`);
      if (!el) count++;
    });
  });
  return count;
}

// ── Format duration ────────────────────────────────────────────
function formatDuration(ms) {
  const s = Math.floor(ms/1000);
  if (s < 60) return `${s} detik`;
  const m = Math.floor(s/60), rem = s%60;
  return rem > 0 ? `${m} menit ${rem} detik` : `${m} menit`;
}

// ── Save evaluasi → send to backend ───────────────────────────
let activeFormPeriod = null;

async function saveEvaluasi() {
  if (_submissionComplete) { showToast('Evaluasi Anda sudah selesai dikirim dan tidak dapat diubah.', 'error'); return; }
  const unanswered = countUnanswered();
  if (unanswered > 0) {
    showToast(`Masih ada ${unanswered} pertanyaan belum dijawab.`, 'error');
    return;
  }

  const btn = document.getElementById('btnSaveEval');
  if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

  btn?.setAttribute('aria-busy','true');
  const answers = collectAnswers();
  const elapsed = _formStartTime ? Date.now() - _formStartTime : 0;

  try {
    const res = await FormAPI.submit(answers, activeFormPeriod?.id);
    if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Simpan evaluasi'; }

    if (!res.ok) {
      // Tampilkan error detail dari server
      let errMsg = res.message || 'Gagal menyimpan.';
      if (res.data?.errors?.length) {
        // Ambil error faktor (jawaban), bukan error profil
        const factorErrors = res.data.errors.filter(e => e.factor);
        if (factorErrors.length) {
          errMsg = `${factorErrors.length} pertanyaan tidak valid:\n` +
            factorErrors.slice(0, 3).map(e => `• ${e.message}`).join('\n');
        }
      }
      showToast(errMsg, 'error');
      if (res.status === 409) await checkSubmissionAndBuildForm();
      return;
    }

    // Reload data dari database agar data asli yang baru disimpan langsung ditarik ke aplikasi
    if (typeof loadUmkmData === 'function') {
      await loadUmkmData();
    }

    // Refresh semua chart & data dengan total terbaru
    if (typeof refreshAllCharts === 'function') refreshAllCharts();

    _formStartTime = null;
    renderSubmissionComplete(res.data);
    showFeedbackPopup(res.data, elapsed);

  } catch(e) {
    if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Simpan evaluasi'; }
    showToast('Tidak dapat terhubung ke server. Pastikan XAMPP aktif.', 'error');
  }
}

// ── Feedback popup ─────────────────────────────────────────────
function applyRoleTexts() {
  const emp   = getCurrentRole() === 'employee';
  let umkm = '';
  try { umkm = AppState.currentUser?.umkm_name || ''; } catch {}
  if (umkm === 'undefined') umkm = '';
  const sub   = document.getElementById('formSubtitle');
  const box   = document.getElementById('healthCatBox');
  const label = document.getElementById('healthCatLabel');
  if (sub) sub.textContent = emp
    ? 'Penilaian 3 faktor: Budaya, Kepemimpinan, dan Proses. Jawaban Anda digabung dengan penilaian karyawan lain sebagai bagian dari evaluasi ' + (umkm ? umkm : 'UMKM Anda') + '.'
    : 'Penilaian 3 faktor: Sumber Daya, Eksternal, dan Inovasi. Skor kesehatan menjadi lengkap setelah karyawan mengisi 3 faktor lainnya.';
  if (box)   box.style.display = emp ? 'none' : '';
  if (label) label.textContent = 'Kategori sementara';
  // catatan pengganti kategori untuk karyawan
  let note = document.getElementById('empScoreNote');
  if (emp) {
    if (!note && box) {
      note = document.createElement('div');
      note.id = 'empScoreNote';
      note.textContent = 'Estimasi ini berasal dari jawaban Anda. Skor resmi menggunakan hasil evaluasi gabungan.';
      box.parentNode.insertBefore(note, box);
    }
    if (note) note.style.display = '';
  } else if (note) {
    note.style.display = 'none';
  }
}

// ── Status pengisian dan tampilan selesai ──────────────────────
function renderSubmissionLoading() {
  setSubmissionCompleteLayout(false);
  setSubmissionLoadingLayout(true);
  const c = document.getElementById('formMainContent');
  if (!c) return;
  c.innerHTML = `
    <div class="card evaluation-state" role="status">
      <div style="font-size:14px;font-weight:700;color:var(--gray-700)">Memeriksa status pengisian...</div>
      <p style="font-size:12px;color:var(--gray-500);margin-top:8px">Mohon tunggu sebentar.</p>
    </div>`;
  const calc = document.getElementById('calcRows');
  if (calc) calc.innerHTML = '';
}

function renderSubmissionComplete(data = null) {
  setSubmissionCompleteLayout(true);
  const c = document.getElementById('formMainContent');
  if (!c) return;

  const user = AppState.currentUser || {};
  const name = user.umkm_name || user.name || 'UMKM Anda';
  const role = String(user.role || getCurrentRole()).toLowerCase();
  const roleLabel = role === 'employee' ? 'Karyawan' : 'Pemilik';
  const submission = data?.submission || data || {};
  const submittedAt = submission.submitted_at || data?.submitted_at || '';
  const submissionId = submission.id || data?.submission_id || null;
  let dateText = 'Waktu belum tersedia';
  if (submittedAt) {
    const parsedDate = new Date(String(submittedAt).replace(' ', 'T'));
    if (!Number.isNaN(parsedDate.getTime())) {
      dateText = parsedDate.toLocaleString('id-ID', {
        day: '2-digit', month: 'long', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    }
  }

  const nextStep = role === 'employee'
    ? 'Jawaban Anda sudah tersimpan. Jawaban karyawan akan digabungkan dengan evaluasi pemilik untuk membentuk gambaran kesehatan UMKM.'
    : 'Jawaban Anda sudah tersimpan. Faktor yang dinilai karyawan akan melengkapi hasil evaluasi gabungan UMKM.';
  const roleNote = role === 'employee'
    ? 'Anda mengirim penilaian sebagai Karyawan.'
    : 'Anda mengirim penilaian sebagai Pemilik.';

  c.innerHTML = `
    <section class="vistra-submit-success" aria-labelledby="vistra-submit-title">
      <div class="vistra-submit-top">
        <div class="vistra-submit-icon" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>
        </div>
        <h2 id="vistra-submit-title">Evaluasi Berhasil Dikirim</h2>
        <p>Terima kasih. Jawaban evaluasi untuk <strong>${escapeFormHTML(name)}</strong> telah tersimpan di sistem VISTRA.</p>
        <div class="vistra-submit-status"><span></span> Data berhasil disimpan</div>
      </div>

      <div class="vistra-submit-details">
        <div class="vistra-submit-detail">
          <div><small>ID evaluasi</small><strong>${submissionId ? '#' + escapeFormHTML(submissionId) : 'Tercatat'}</strong></div>
        </div>
        <div class="vistra-submit-detail">
          <div><small>TANGGAL PENGIRIMAN</small><strong>${escapeFormHTML(dateText)}</strong></div>
        </div>
        <div class="vistra-submit-detail">
          <div><small>PERAN AKUN</small><strong>${roleLabel}</strong></div>
        </div>
        <div class="vistra-submit-detail">
          <div><small>UMKM</small><strong>${escapeFormHTML(name)}</strong></div>
        </div>
      </div>

      <div class="vistra-submit-next">
        <div>
          <strong>Apa langkah selanjutnya?</strong>
          <p>${nextStep}</p>
          <small>${roleNote} Setiap akun hanya dapat mengirim evaluasi satu kali per periode${data?.period?.next_period_at ? ' bulanan' : ''}.</small>
        </div>
      </div>

      <div class="vistra-submit-actions">
        <button type="button" class="vistra-submit-primary" onclick="navigate('home')">Buka beranda</button>
      </div>
    </section>`;

  const calc = document.getElementById('calcRows');
  if (calc) calc.innerHTML = '';
}

function escapeFormHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function renderSubmissionStatusError(message) {
  setSubmissionCompleteLayout(false);
  setSubmissionLoadingLayout(true);
  const c = document.getElementById('formMainContent');
  if (!c) return;
  c.innerHTML = `
    <div class="card evaluation-state">
      <h3 class="text-danger">Status evaluasi belum dapat diperiksa</h3>
      <p style="font-size:13px;color:var(--gray-600);line-height:1.7">${escapeFormHTML(message || 'Periksa koneksi internet, lalu coba lagi.')}</p>
      <button type="button" onclick="checkSubmissionAndBuildForm()" class="btn-primary">Coba Lagi</button>
    </div>`;
  const calc = document.getElementById('calcRows');
  if (calc) calc.innerHTML = '';
}

function renderSubmissionUnavailable(period) {
  setSubmissionCompleteLayout(false);
  setSubmissionLoadingLayout(true);
  const target = document.getElementById('formMainContent');
  if (!target) return;
  const closed = period?.status === 'closed';
  target.innerHTML = `<section class="card" data-evaluation-unavailable role="status" style="padding:28px">
    <h2>${closed ? 'Periode evaluasi dikunci' : 'Belum ada periode evaluasi'}</h2>
    <p>${closed ? `Periode ${escapeFormHTML(period.period_name || '')} sudah ditutup. Jawaban lama tetap tersimpan.` : 'Periode bulanan akan tersedia otomatis untuk UMKM yang aktif.'}</p>
    <button type="button" class="btn-secondary" onclick="navigate('umkmsummary')">Buka Ringkasan UMKM</button>
  </section>`;
  document.getElementById('calcRows')?.replaceChildren();
}

// Status selalu diperiksa ke backend. localStorage bukan sumber status pengisian.
async function checkSubmissionAndBuildForm() {
  renderSubmissionLoading();
  try {
    if (typeof FormAPI === 'undefined' || typeof FormAPI.getStatus !== 'function') {
      throw new Error('API status evaluasi belum tersedia. Perbarui api.js terlebih dahulu.');
    }
    const res = await FormAPI.getStatus();
    if (!res.ok) throw new Error(res.message || 'Gagal mengambil status evaluasi.');

    const payload = res.data || {};
    activeFormPeriod = payload.period || null;
    const periodLine = document.getElementById('form-period');
    if (periodLine) periodLine.textContent = activeFormPeriod
      ? `${activeFormPeriod.period_name} · ${nextEvaluationPeriodLabel(activeFormPeriod)}` : '';
    const hasSubmitted = payload.has_submitted === true || payload.has_submitted === 1 || payload.has_submitted === '1';
    if (hasSubmitted) {
      renderSubmissionComplete(payload);
      return;
    }

    if (!payload.period || !['open','published'].includes(payload.period.status) || payload.can_submit === false) {
      renderSubmissionUnavailable(payload.period);
      return;
    }

    setSubmissionLoadingLayout(false);
    _formStartTime = null;
    buildCalcRows();
    buildFormSections();
    applyRoleTexts();
    updateLiveCalc();
  } catch (error) {
    console.error('Gagal memeriksa status evaluasi:', error);
    renderSubmissionStatusError(error.message);
  }
}

function resetAndBuildForm() {
  checkSubmissionAndBuildForm();
}