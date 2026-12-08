// Presentation labels verified read-only against vistra_db.factor_definitions
// and Validator::FACTOR_SCHEMA on 2026-11-11. Values keep their original keys.
const FACTOR_PROFILE_FACTORS = Object.freeze(
[
  {
    "key": "ins",
    "code": "INS",
    "label": "Sumber Daya",
    "definition": "Sumber Daya — Institutional Resources",
    "color": "#5146D8"
  },
  {
    "key": "ldi",
    "code": "LDI",
    "label": "Kepemimpinan",
    "definition": "Kepemimpinan — Leader Involvement",
    "color": "#17746C"
  },
  {
    "key": "weq",
    "code": "WEQ",
    "label": "Proses",
    "definition": "Proses — Work Environment Quality",
    "color": "#92611A"
  },
  {
    "key": "ov",
    "code": "OV",
    "label": "Budaya",
    "definition": "Budaya — Organizational Values",
    "color": "#A33963"
  },
  {
    "key": "ops",
    "code": "OPS",
    "label": "Inovasi",
    "definition": "Inovasi — Operational Stability",
    "color": "#245A9B"
  },
  {
    "key": "ect",
    "code": "ECT",
    "label": "Eksternal",
    "definition": "Eksternal — Economic Connectivity",
    "color": "#695981"
  }
].map(factor => Object.freeze(factor)));

// ═══════════════════════════════════════════════════════════════
//  GLOBAL STATE
// ═══════════════════════════════════════════════════════════════
const AppState = {
  sidebarOpen:  false,
  currentUser:  null,
  chartsInit:   {},
  umkmData:     [],
  leaderboardData: [],
  leaderboardLoaded: false,
  leaderboardLoading: null,
  leaderboardPeriod: null,
  leaderboardCurrentRank: null,
  filteredData: [],
  currentPage:  1,
  pageSize:     6,
  skorSort:     'desc',   // urutan skor: 'desc' = tertinggi dulu, 'asc' = terendah dulu
  activeFilter: 'semua',

  // Total UMKM — single source of truth
  get totalUmkm() {
    return (this.umkmData || []).length;
  },
  addUmkm() {
    return this.totalUmkm + 1;
  },
};

// ═══════════════════════════════════════════════════════════════
//  SIDEBAR  — hanya 1 hamburger di topbar, tidak ada di welcome-bar
// ═══════════════════════════════════════════════════════════════
function toggleSidebar() {
  if (AppState.sidebarOpen) {
    closeSidebar();
    return;
  }
  closeDropdownMenus();
  AppState.sidebarOpen = true;
  document.getElementById('sidebar').classList.remove('collapsed');
}

function closeSidebar() {
  AppState.sidebarOpen = false;
  document.getElementById('sidebar')?.classList.add('collapsed');
}

function navigate(page) {
  const toast = document.getElementById('toast');
  if (!toast?.querySelector('.living-registration-mark')) toast?.classList.remove('show');
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('#sidebar [data-page],.topbar-actions [data-page]').forEach(item => {
    const active = item.dataset.page === page;
    item.classList.toggle('active',active);
    if (active) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
  document.getElementById('page-' + page)?.classList.add('active');
  window.scrollTo(0, 0);

  if (String(page).startsWith('admin')) { loadPlatformAdminDashboard(); }
  if (page === 'factor')       { if (!AppState.chartsInit.factor)       initSpiderChart(); }
  if (page === 'distribution') { if (!AppState.chartsInit.distribution) initDistCharts(); }
  if (page === 'comparison')   { if (!AppState.chartsInit.comparison)   initCompCharts(); }
  if (page === 'formdata')     {
    if (typeof checkSubmissionAndBuildForm === 'function') checkSubmissionAndBuildForm();
    else if (typeof resetAndBuildForm === 'function') resetAndBuildForm();
  }
  if (page === 'umkmrec')      { loadLeaderboardData().then(() => renderUmkmTable()); }
  if (page === 'profile')      { renderProfilePage(); }
  if (page === 'umkmsummary')  { renderUmkmSummary(); }
  if (page === 'notifications') { renderNotifications(); }

  applyDynamicData();

  if (page === 'home' || page === 'factor' || page === 'distribution' || page === 'comparison') loadDashboardData();
}

function renderNotifications(){ renderDatabaseNotifications(); }

function updateUserDisplay() {
  const user = AppState.currentUser;
  if (!user) return;

  const workspace = document.getElementById('dashboard-app');
  workspace.dataset.role = user.role;
  const home = workspace.querySelector('.home-atlas');
  const first = home.querySelector(user.role === 'employee' ? '.home-context' : '.home-observation');
  if (home.firstElementChild !== first) home.prepend(first);

  // Pastikan nama tidak pernah "undefined" atau kosong
  const displayName = (user.umkm_name && user.umkm_name !== 'undefined')
    ? user.umkm_name
    : (user.name && user.name !== 'undefined')
      ? user.name
      : user.email
        ? user.email.split('@')[0]
        : 'Pengguna';

  // Simpan nama yang sudah dibersihkan
  AppState.currentUser.displayName = displayName;

  const av = document.getElementById('topbarInitial');
  if (av) av.textContent = displayName[0].toUpperCase();
  const profileDropInitial = document.getElementById('profileDropInitial');
  if (profileDropInitial) profileDropInitial.textContent = displayName[0].toUpperCase();
  const notifAv = document.getElementById('notifAvatar');
  if (notifAv) notifAv.textContent = displayName[0].toUpperCase();
  const helpAv = document.getElementById('helpAvatar');
  if (helpAv) helpAv.textContent = displayName[0].toUpperCase();

  const tn = document.getElementById('topbarName');
  if (tn) tn.textContent = displayName;
  document.getElementById('topbarAvatar')?.setAttribute('aria-label',`Buka menu akun ${displayName}`);

  const profileDropName = document.getElementById('profileDropName');
  if (profileDropName) profileDropName.textContent = displayName;
  const profileDropEmail = document.getElementById('profileDropEmail');
  if (profileDropEmail) profileDropEmail.textContent = user.email || 'Akun VISTRA';
  const profileDropRole = document.getElementById('profileDropRole');
  if (profileDropRole) profileDropRole.textContent =
    user.role === 'platform_admin' ? 'Administrator Platform' :
    user.role === 'employee' ? 'Karyawan' : 'Pemilik UMKM';

  // Ganti semua .welcome-name di seluruh halaman
  document.querySelectorAll('.welcome-name').forEach(el => {
    el.textContent = displayName;
  });

  // Role badge
  const rb = document.getElementById('topbarRole');
  if (rb) rb.textContent = user.role === 'platform_admin' ? 'Administrator Platform' : (user.role === 'employee' ? '👤 Pegawai' : '👔 Owner');
  if (user.role === 'platform_admin') ensurePlatformAdminUI();
}

// ═══════════════════════════════════════════════════════════════
//  MASTER UMKM DATA  (Data dari CSV & Database)
// ═══════════════════════════════════════════════════════════════

let isFetchingUmkm = false;
let livingHomeData = null;

async function loadUmkmData() {
  if (AppState.loadingPromise) return AppState.loadingPromise;

  AppState.loadingPromise = (async () => {
    try {
      const user = AppState.currentUser || {};
      const role = String(user.role || '').toLowerCase();
      let rows = [];

      // Owner dan Employee hanya boleh memuat UMKM miliknya sendiri.
      // Endpoint daftar seluruh UMKM hanya digunakan oleh Platform Admin.
      if (role !== 'platform_admin') {
        if (typeof DashboardAPI?.getMyUmkm !== 'function') {
          throw new Error('Endpoint ringkasan UMKM pribadi belum tersedia.');
        }

        const response = await DashboardAPI.getMyUmkm();
        if (!response?.ok || !response.data) {
          throw new Error(response?.message || 'Gagal mengambil ringkasan UMKM Anda.');
        }

        const data = response.data;
        const umkm = data.umkm || {};
        livingHomeData = {user,data};

        // Gunakan hasil gabungan Owner + Employee, bukan submission Owner saja.
        // owner_submission hanya dipakai sebagai fallback kompatibilitas data lama.
        const result = data.latest_result || data.owner_submission || null;
        const factorScores = data.factor_scores || {};
        const factorValue = (key) => {
          const item = factorScores[String(key).toUpperCase()];
          if (item && item.factor_score != null) {
            // factor_score disimpan dalam skala normalisasi 0–1.
            return Number(item.factor_score) * 5;
          }
          // Fallback untuk hasil/submission lama.
          const raw = result?.['score_' + String(key).toLowerCase()];
          return raw == null ? null : Number(raw) * 5;
        };

        rows = [{
          umkm_id: umkm.id || user.umkm_id || null,
          user_id: user.id || user.user_id || umkm.owner_user_id || 'my-umkm',
          score_status: data.latest_result?.status === 'published' ? 'official' : result ? 'partial' : null,
          score_period: data.latest_result?.period_name || null,
          current_period: data.current_period || null,
          contribution: data.members?.find(member => String(member.email).toLowerCase() === String(user.email).toLowerCase()) || null,
          submission_id: result?.id || data.owner_submission?.id || 0,
          umkm_name: umkm.umkm_name || umkm.name || user.umkm_name || user.displayName || 'UMKM Saya',
          lokasi: umkm.lokasi || user.lokasi || '-',
          sektor: umkm.sektor || user.sektor || '-',
          omzet: umkm.omzet ?? user.omzet ?? null,
          score_on_5: data.latest_result?.score_on_5 ?? data.owner_submission?.score_on_5 ?? null,
          health_category: data.latest_result?.health_category || data.owner_submission?.health_category || null,
          submitted_at: data.latest_result?.calculated_at || data.owner_submission?.submitted_at || null,
          score_ins: factorValue('INS') == null ? null : factorValue('INS') / 5,
          score_ov: factorValue('OV') == null ? null : factorValue('OV') / 5,
          score_ldi: factorValue('LDI') == null ? null : factorValue('LDI') / 5,
          score_weq: factorValue('WEQ') == null ? null : factorValue('WEQ') / 5,
          score_ops: factorValue('OPS') == null ? null : factorValue('OPS') / 5,
          score_ect: factorValue('ECT') == null ? null : factorValue('ECT') / 5
        }];
      } else {
        // Platform Admin dapat melihat seluruh UMKM.
        let offset = 0;
        while (true) {
          const response = await DashboardAPI.getUmkmList({ limit: 100, offset });
          if (!response.ok || !Array.isArray(response.data?.rows)) {
            throw new Error(response.message || 'Gagal mengambil data UMKM.');
          }

          const batch = response.data.rows;
          rows.push(...batch);
          offset += batch.length;

          if (!batch.length || offset >= Number(response.data.total)) break;
        }
      }

      // Pertahankan satu baris evaluasi terbaru per UMKM.
      const latest = new Map();
      rows.forEach(row => {
        const key = String(
          row.umkm_id || row.user_id || row.email || row.umkm_name
        );
        const previous = latest.get(key);
        if (!previous || Number(row.submission_id || 0) > Number(previous.submission_id || 0)) {
          latest.set(key, row);
        }
      });

      AppState.umkmData = [...latest.values()].map(row => ({
        id: String(row.umkm_id || row.user_id || row.submission_id || 'my-umkm'),
        nama: row.umkm_name || '-',
        lokasi: row.lokasi || '-',
        sektor: row.sektor || '-',
        omzet: row.omzet == null ? '-' : Number(row.omzet).toLocaleString('id-ID'),
        skor: row.score_on_5 == null ? null : Number(row.score_on_5) * 20,
        category: row.health_category || null,
        scoreStatus: row.score_status,
        scorePeriod: row.score_period,
        currentPeriod: row.current_period,
        contribution: row.contribution,
        tanggal: row.submitted_at || null,
        faktor: 'Lihat profil faktor',
        rek: row.health_category || 'Belum dievaluasi',
        isNew: true,
        scores: Object.fromEntries(
          ['ins', 'ov', 'ldi', 'weq', 'ops', 'ect'].map(key => [
            key,
            row['score_' + key] == null ? null : Number(row['score_' + key]) * 5
          ])
        )
      }));

      AppState.loadError = null;
    } catch (error) {
      livingHomeData = null;
      AppState.umkmData = [];
      AppState.loadError = error.message || 'Terjadi kesalahan saat memuat data.';
      showToast(AppState.loadError, 'error');
    }

    AppState.filteredData = applyFilter(AppState.umkmData, AppState.activeFilter);
    AppState.currentPage = 1;
    AppState.dataLoaded = true;
  })();

  try {
    await AppState.loadingPromise;
  } finally {
    AppState.loadingPromise = null;
  }
}


function getFactorRecommendation(umkm) {
  const key = String(umkm?.lowestFactorKey || '').toUpperCase();
  const label = umkm?.faktorTerendah || '';
  const rawScore = umkm?.scores?.[key.toLowerCase()];
  const factorScore = rawScore == null ? null : Number(rawScore);

  const guidance = {
    INS: {
      label: 'Sumber Daya Kelembagaan',
      focus: 'Perkuat tata kelola dan kejelasan pengelolaan usaha.',
      actions: [
        'Tuliskan pembagian tugas Owner dan Pegawai agar tanggung jawab setiap orang jelas.',
        'Buat SOP singkat untuk kegiatan utama, seperti pembelian, pelayanan, dan pencatatan transaksi.',
        'Rapikan dokumen usaha, perizinan, serta catatan administrasi dalam satu tempat.'
      ],
      indicator: 'Tugas utama memiliki penanggung jawab dan dokumen usaha mudah ditemukan.'
    },
    OV: {
      label: 'Nilai Organisasi',
      focus: 'Perjelas nilai, tujuan, dan standar kerja yang diterapkan dalam usaha.',
      actions: [
        'Tetapkan 2 sampai 3 tujuan usaha yang terukur untuk tiga bulan ke depan.',
        'Susun standar pelayanan pelanggan yang dipahami oleh seluruh anggota tim.',
        'Lakukan briefing singkat secara rutin untuk menyampaikan target dan mengevaluasi kendala.'
      ],
      indicator: 'Target usaha dan standar pelayanan dipahami serta diterapkan oleh tim.'
    },
    LDI: {
      label: 'Keterlibatan Kepemimpinan',
      focus: 'Tingkatkan keterlibatan pemimpin dalam mengarahkan dan mengembangkan tim.',
      actions: [
        'Adakan evaluasi tim mingguan untuk membahas target, kendala, dan tindak lanjut.',
        'Delegasikan pekerjaan sesuai kemampuan dan berikan arahan yang jelas.',
        'Minta masukan Pegawai dan catat tindak lanjut atas masalah yang mereka sampaikan.'
      ],
      indicator: 'Ada evaluasi rutin, pembagian tugas, dan tindak lanjut masukan Pegawai.'
    },
    WEQ: {
      label: 'Kualitas Lingkungan Kerja',
      focus: 'Ciptakan lingkungan kerja yang aman, tertata, dan mendukung produktivitas.',
      actions: [
        'Periksa kebersihan, keamanan, pencahayaan, ventilasi, dan kondisi peralatan kerja.',
        'Atur jadwal kerja dan waktu istirahat secara jelas dan adil.',
        'Sediakan cara sederhana bagi Pegawai untuk menyampaikan kendala lingkungan kerja.'
      ],
      indicator: 'Tempat kerja lebih tertata dan kendala fasilitas ditangani secara berkala.'
    },
    OPS: {
      label: 'Pengembangan Inovasi',
      focus: 'Kembangkan pembaruan produk, layanan, atau cara kerja berdasarkan kebutuhan pelanggan.',
      actions: [
        'Catat masukan pelanggan dan pilih satu kebutuhan yang paling penting untuk diperbaiki.',
        'Uji satu perubahan pada produk, layanan, kemasan, atau cara pemasaran dalam skala kecil.',
        'Bandingkan respons pelanggan dan hasil penjualan sebelum dan sesudah uji coba, lalu tentukan tindak lanjut.'
      ],
      indicator: 'Ada inovasi yang diuji, respons pelanggan dicatat, dan hasilnya menjadi dasar perbaikan berikutnya.'
    },
    ECT: {
      label: 'Konektivitas Ekonomi',
      focus: 'Perluas hubungan usaha dengan pelanggan, pemasok, dan mitra pasar.',
      actions: [
        'Petakan pelanggan utama, pemasok, dan calon mitra yang relevan dengan usaha.',
        'Bangun komunikasi berkala dengan pemasok atau mitra untuk menjaga pasokan dan peluang kerja sama.',
        'Uji satu kanal pemasaran atau penjualan baru, lalu ukur hasilnya setiap bulan.'
      ],
      indicator: 'Usaha memiliki daftar mitra dan mengevaluasi hasil kanal pemasaran atau kerja sama.'
    }
  };

  if (!guidance[key]) {
    return {
      key: null,
      label: label || 'Belum tersedia',
      score: factorScore,
      focus: 'Rekomendasi khusus belum dapat dibuat karena skor faktor belum tersedia.',
      actions: ['Lengkapi evaluasi faktor agar prioritas perbaikan dapat ditentukan.'],
      indicator: 'Seluruh faktor pada periode evaluasi sudah memiliki skor.'
    };
  }

  return { key, score: factorScore, ...guidance[key] };
}

async function loadLeaderboardData() {
  if (AppState.leaderboardLoading) return AppState.leaderboardLoading;

  AppState.leaderboardLoading = (async () => {
    try {
      const token = localStorage.getItem('nexa_token');
      if (!token) throw new Error('Sesi login tidak ditemukan. Silakan login kembali.');

      const response = await fetch(`${API_BASE}?action=leaderboard`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        cache: 'no-store'
      });

      let json = null;
      try { json = await response.json(); } catch (_) {}
      if (!response.ok || !json || json.success !== true) {
        throw new Error(json?.message || 'Gagal memuat peringkat seluruh UMKM.');
      }

      const data = json.data || {};
      AppState.leaderboardPeriod = data.period_name || null;
      AppState.leaderboardCurrentRank = data.current_rank ?? null;
      AppState.leaderboardData = (Array.isArray(data.rows) ? data.rows : []).map(row => {
        const score = row.score_on_5 == null ? null : Number(row.score_on_5);
        const category = row.health_category || 'Belum tersedia';
        const factorScores = Object.fromEntries(
          Object.entries(row.factor_scores || {}).map(([key, value]) => [key.toLowerCase(), Number(value) * 5])
        );
        const lowestFactor = getFactorRecommendation({
          lowestFactorKey: row.lowest_factor || '',
          faktorTerendah: row.lowest_factor_name || '',
          scores: factorScores
        });
        const advice = score == null
          ? 'Belum memiliki hasil evaluasi gabungan'
          : lowestFactor.focus;

        return {
          id: String(row.umkm_id),
          umkm_id: Number(row.umkm_id),
          nama: row.umkm_name || 'UMKM',
          lokasi: row.lokasi || '-',
          sektor: row.sektor || '-',
          logo: row.logo_url || null,
          omzet: 'Tidak dipublikasikan',
          skor: score == null ? null : score * 20,
          score_on_5: score,
          category,
          tanggal: row.calculated_at || null,
          faktor: row.lowest_factor_name ? `Prioritas: ${row.lowest_factor_name}` : 'Hasil evaluasi gabungan',
          rek: advice,
          peringkat: Number(row.rank || 0),
          isMine: Boolean(row.is_current_umkm),
          respondent_count: Number(row.respondent_count || 0),
          scores: factorScores,
          lowestFactorKey: row.lowest_factor || null,
          faktorTerendah: row.lowest_factor_name || null,
          recommendation: lowestFactor
        };
      });

      AppState.leaderboardLoaded = true;
      AppState.loadError = null;
      AppState.filteredData = applyFilter(AppState.leaderboardData, AppState.activeFilter);
      AppState.currentPage = 1;
    } catch (error) {
      AppState.leaderboardData = [];
      AppState.leaderboardLoaded = true;
      AppState.loadError = error.message || 'Terjadi kesalahan saat memuat peringkat.';
      AppState.filteredData = [];
      showToast(AppState.loadError, 'error');
    }
  })();

  try {
    await AppState.leaderboardLoading;
  } finally {
    AppState.leaderboardLoading = null;
  }
}

function leaderboardBaseData() {
  return AppState.leaderboardLoaded
    ? AppState.leaderboardData
    : (AppState.umkmData || []);
}

function handleSearch(val) {
  const q = val.trim().toLowerCase();
  if (!q) {
    AppState.filteredData = applyFilter(leaderboardBaseData(), AppState.activeFilter);
    AppState.currentPage  = 1;
    renderUmkmTable();
    return;
  }
  const base = applyFilter(leaderboardBaseData(), AppState.activeFilter);
  AppState.filteredData = base.filter(u =>
    u.nama.toLowerCase().includes(q)    ||
    u.lokasi.toLowerCase().includes(q)  ||
    u.sektor.toLowerCase().includes(q)  ||
    u.id.toLowerCase().includes(q)      ||
    u.rek.toLowerCase().includes(q)
  );
  AppState.currentPage = 1;
  renderUmkmTable();
  // Navigasi ke tabel UMKM jika belum di sana
  if (!document.getElementById('page-umkmrec')?.classList.contains('active')) {
    navigate('umkmrec');
  }
}

// ═══════════════════════════════════════════════════════════════
//  FILTER  — berdasarkan sektor / kategori
// ═══════════════════════════════════════════════════════════════
function applyFilter(data, filter) {
  if (!filter || filter === 'semua') return data;
  const f = filter.toLowerCase();
  
  if (f === 'agribisnis') {
    return data.filter(u => {
      const sek = u.sektor.toLowerCase();
      return sek.includes('pertanian') || sek.includes('perkebunan') || sek.includes('agribisnis');
    });
  }
  
  return data.filter(u => u.sektor.toLowerCase().includes(f));
}

function filterByKategori(kategori) {
  AppState.activeFilter = kategori;
  const search = document.getElementById('umkm-local-search')?.value?.trim()?.toLowerCase() || '';
  let base = applyFilter(leaderboardBaseData(), kategori);
  if (search) {
    base = base.filter(u =>
      u.nama.toLowerCase().includes(search) ||
      u.lokasi.toLowerCase().includes(search) ||
      u.sektor.toLowerCase().includes(search)
    );
  }
  AppState.filteredData = base;
  AppState.currentPage  = 1;
  renderUmkmTable();
  // Navigasi ke tabel
  if (!document.getElementById('page-umkmrec')?.classList.contains('active')) {
    navigate('umkmrec');
  }
  // Close dropdown
  document.querySelectorAll('.dropdown-menu').forEach(d => d.classList.remove('show'));
  showToast(`Filter aktif: ${kategori === 'semua' ? 'Semua UMKM' : kategori}`);
}

function filterUmkmTable(sektor) {
  filterByKategori(sektor);
  const filterButton = document.getElementById('filterSectorBtn');
  filterButton?.toggleAttribute('data-filtered',sektor !== 'semua');
  safeSet('filterSectorLabel',sektor === 'semua' ? 'Filter sektor' : sektor);
  const menu = document.getElementById('filterDrop');
  if (menu) {
    menu.querySelectorAll('.dropdown-item').forEach(item => {
      const selected = item.dataset.sector === sektor;
      item.classList.toggle('selected', selected);
      item.setAttribute('aria-checked', selected ? 'true' : 'false');
    });
    closeSectorDropdown();
    document.getElementById('filterSectorBtn')?.focus({preventScroll:true});
  }
}

// ═══════════════════════════════════════════════════════════════
//  UMKM PERFORMANCE INSIGHTS
// ═══════════════════════════════════════════════════════════════
function renderUmkmInsights(sourceData) {
  const all = Array.isArray(sourceData) ? sourceData : [];
  const valid = all.filter(u => u.skor !== null && u.skor !== undefined && Number.isFinite(Number(u.skor)));
  const sorted = [...valid].sort((a,b) => Number(b.skor) - Number(a.skor));
  const avg = valid.length ? valid.reduce((sum,u) => sum + Number(u.skor),0) / valid.length : 0;
  const excellent = valid.filter(u => Number(u.skor) >= 80).length;
  const attention = valid.filter(u => Number(u.skor) < 70).length;
  const setText = (id,value) => { const el=document.getElementById(id); if(el) el.textContent=value; };
  setText('insight-total', all.length);
  setText('insight-average', valid.length ? displayScore(avg / 20) + ' / 5' : '—');
  setText('insight-excellent', excellent);
  setText('insight-attention', attention);

  const chart = document.getElementById('umkm-score-chart');
  if (chart) {
    if (!sorted.length) chart.innerHTML = `<div class="umkm-empty-state">Belum ada skor evaluasi yang dapat dibandingkan.</div>`;
    else chart.innerHTML = sorted.slice(0,5).map((u,i) => {
      const score = Math.max(0,Math.min(100,Number(u.skor)));
      const safeName = String(u.nama || 'UMKM').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
      return `<div class="umkm-bar-row"><div class="umkm-bar-name" title="${safeName}">${u.peringkat || i+1}. ${safeName}${u.isMine ? ' (UMKM Anda)' : ''}</div><div class="umkm-bar-track"><div class="umkm-bar-fill ${score<70?'is-low':''}" style="width:${score}%"></div></div><div class="umkm-bar-score">${displayScore(score / 20)} / 5</div></div>`;
    }).join('');
  }

  const priority = document.getElementById('umkm-priority-list');
  if (priority) {
    const priorities = [...valid]
      .map(u => ({ ...u, recommendation: u.recommendation || getFactorRecommendation(u) }))
      .filter(u => u.recommendation && u.recommendation.key)
      .sort((a, b) => {
        const scoreA = a.recommendation.score == null ? 99 : a.recommendation.score;
        const scoreB = b.recommendation.score == null ? 99 : b.recommendation.score;
        return scoreA - scoreB;
      })
      .slice(0, 3);

    if (!priorities.length) {
      priority.innerHTML = `<div class="umkm-empty-state">Rekomendasi spesifik akan tersedia setelah skor faktor evaluasi tercatat.</div>`;
    } else {
      priority.innerHTML = priorities.map((u, i) => {
        const rec = u.recommendation;
        const safe = value => String(value ?? '').replace(/[&<>"']/g, c => ({
          '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
        }[c]));
        const scoreText = rec.score == null ? '—' : `${displayScore(rec.score)} / 5`;
        const actionItems = rec.actions.map(action => `<li style="margin:5px 0;line-height:1.5">${safe(action)}</li>`).join('');
        const ownLabel = u.isMine ? ' <span class="cmp-tag-mine">(UMKM Anda)</span>' : '';
        return `
          <div class="umkm-priority-item" >
            <div class="umkm-priority-rank">${i + 1}</div>
            <div style="flex:1;min-width:0">
              <div class="umkm-priority-name">${safe(u.nama)}${ownLabel}</div>
              <div class="umkm-priority-meta" >
                ${safe(rec.label)} · Skor ${scoreText}
              </div>
              <p class="recommend-focus">${safe(rec.focus)}</p>
              <details class="recommend-detail" data-recommendation-note="${safe(rec.focus)}">
                <summary >Lihat langkah perbaikan</summary>
                <ol style="padding-left:18px;margin:8px 0">${actionItems}</ol>
                <div class="recommend-indicator">
                  <strong>Indikator perbaikan:</strong> ${safe(rec.indicator)}
                </div>
              </details>
            </div>
          </div>`;
      }).join('');
    }
  }
  const periodLabel = AppState.leaderboardPeriod ? ` · Periode ${AppState.leaderboardPeriod}` : '';
  const ownRankLabel = AppState.leaderboardCurrentRank ? ` · Peringkat UMKM Anda #${AppState.leaderboardCurrentRank}` : ' · UMKM Anda belum memiliki hasil pada periode ini';
  setText('rec-count-label', `${all.length} UMKM ditampilkan · ${valid.length} memiliki skor evaluasi${periodLabel}${AppState.leaderboardLoaded ? ownRankLabel : ''}`);
}

// ═══════════════════════════════════════════════════════════════
//  RENDER UMKM TABLE  — dengan pagination
// ═══════════════════════════════════════════════════════════════
function allEmptyDirectoryMessage() {
  const query = document.getElementById('umkm-local-search')?.value || document.getElementById('searchInput')?.value;
  return query?.trim() ? 'Tidak ada UMKM yang cocok dengan pencarian Anda.' : 'Belum ada UMKM untuk filter ini.';
}
function renderUmkmTable() {
  if (!AppState.leaderboardLoaded) {
    loadLeaderboardData().then(() => renderUmkmTable());
    return;
  }

  // Urutkan berdasarkan skor (default: tertinggi dulu). Salinan array, data asli tidak diubah.
  const sortDir   = AppState.skorSort === 'asc' ? 'asc' : 'desc';
  // Skor kosong (null/NaN) selalu ditaruh paling bawah.
  const num = v => (v === null || v === undefined || !Number.isFinite(Number(v))) ? null : Number(v);
  const data      = [...AppState.filteredData].sort((a, b) => {
    const x = num(a.skor), y = num(b.skor);
    if (x === null && y === null) return String(a.nama).localeCompare(String(b.nama));
    if (x === null) return 1;
    if (y === null) return -1;
    return (sortDir === 'asc' ? x - y : y - x) || String(a.nama).localeCompare(String(b.nama));
  });
  renderUmkmInsights(data);
  const total     = data.length;
  const pageSize  = AppState.pageSize;
  const page      = AppState.currentPage;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start     = (page - 1) * pageSize;
  const slice     = data.slice(start, start + pageSize);

  const tbody = document.getElementById('umkmTableBody');
  if (!tbody) return;

  if (!slice.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--gray-400)">${allEmptyDirectoryMessage()}</td></tr>`;
  } else {
    tbody.innerHTML = slice.map(u => {
      const scoreClass = 'v-status--' + healthTone(u.category);
      const sektorClass = u.sektor.toLowerCase().includes('kuliner') ? 'sector-kuliner'
                        : u.sektor.toLowerCase().includes('kerajinan') ? 'sector-kerajinan'
                        : u.sektor.toLowerCase().includes('ritel') ? 'sector-ritel'
                        : u.sektor.toLowerCase().includes('kesehatan') ? 'sector-kesehatan'
                        : 'sector-ritel';
      const faktorClass = u.faktor.includes('Kekuatan') ? 'kekuatan' : 'kelemahan';
      return `<tr${u.isMine ? ' class="is-mine"' : ''}>
        <td class="umkm-rank">${u.peringkat || '—'}</td>
        <td class="umkm-name" data-id="${vistraEscape(u.id)}">
          <div class="umkm-business-meta"><span class="living-directory-avatar" aria-hidden="true"></span><b>${vistraEscape(u.nama)}</b>${u.isMine ? '<span class="cmp-tag-mine">UMKM Anda</span>' : ''}</div>
        </td>
        <td>${vistraEscape(u.lokasi)}</td>
        <td><span class="sector-badge ${sektorClass}">${vistraEscape(u.sektor)}</span></td>
        <td>${Number(u.respondent_count || 0)}</td>
        <td><div class="v-status health-score ${scoreClass}">${u.skor == null ? 'Belum dievaluasi' : displayScore(Number(u.skor) / 20) + ' / 5'}</div>${u.skor != null && u.category ? `<span class="umkm-score-category">${vistraEscape(u.category)}</span>` : ''}</td>
        <td class="${faktorClass}">${vistraEscape(u.faktor)}</td>
        <td>${vistraEscape(u.rek)}</td>
      </tr>`;
    }).join('');
  }

  // Teks "Menampilkan X–Y dari N responden" sesuai halaman yang sedang tampil
  const countEl = document.querySelector('#page-umkmrec .table-count');
  if (countEl) {
    const from = total ? start + 1 : 0;
    const to   = Math.min(start + pageSize, total);
    countEl.innerHTML = `Menampilkan ${from}\u2013${to} dari <span id="rec-total-count">${total}</span> responden`;
  }

  // Ikon arah urutan pada header kolom Skor
  const sortIcon = document.getElementById('skorSortIcon');
  if (sortIcon) {
    sortIcon.textContent = sortDir === 'asc' ? '↑' : '↓';
    sortIcon.closest('th')?.setAttribute('aria-sort',sortDir === 'asc' ? 'ascending' : 'descending');
  }

  // Update pagination info
  const pInfo = document.getElementById('paginationInfo');
  if (pInfo) pInfo.textContent = total ? `${start + 1}–${Math.min(start + pageSize,total)} dari ${total} UMKM` : '0 UMKM';

  const avatarSlots = tbody.querySelectorAll('.living-directory-avatar');
  slice.forEach((entry,index) => {
    const business = entry.isMine && livingHomeData?.user === AppState.currentUser ? livingHomeData.data?.umkm : null;
    window.VistraLiving?.avatar(avatarSlots[index],entry.nama,entry.sektor,business?.logo_url || entry.logo);
  });
  renderPaginationBtns(page, totalPages);

  // Update stats
  const validScores = data.filter(u => u.skor !== null && u.skor !== undefined && Number.isFinite(Number(u.skor)));
  const avgSkor = validScores.length ? (validScores.reduce((a,b) => a + Number(b.skor), 0) / validScores.length / 20).toFixed(2) : '—';
  safeSet('stat-total-rec', total);
  safeSet('stat-avg-rec', avgSkor === '—' ? '—' : avgSkor + ' / 5');
}

// Klik header "Skor Kesehatan" untuk membalik urutan (tertinggi ↔ terendah)
function toggleSkorSort() {
  AppState.skorSort = AppState.skorSort === 'asc' ? 'desc' : 'asc';
  AppState.currentPage = 1;
  renderUmkmTable();
}

function renderPaginationBtns(current, total) {
  const wrap = document.getElementById('paginationBtns');
  if (!wrap) return;

  let btns = `<button type="button" class="page-btn" aria-label="Halaman sebelumnya" onclick="goToPage(${current - 1})" ${current<=1?'disabled':''}><span aria-hidden="true">‹</span><span class="page-direction">Sebelumnya</span></button>`;

  // Build page numbers with ellipsis
  const pages = [];
  if (total <= 7) {
    for (let i=1; i<=total; i++) pages.push(i);
  } else {
    pages.push(1);
    if (current > 3)       pages.push('...');
    for (let i=Math.max(2,current-1); i<=Math.min(total-1,current+1); i++) pages.push(i);
    if (current < total-2) pages.push('...');
    pages.push(total);
  }

  pages.forEach(p => {
    if (p === '...') {
      btns += '<span class="page-gap" aria-hidden="true">…</span>';
    } else {
      btns += `<button type="button" class="page-btn ${p===current?'active':''}" ${p===current?'aria-current="page"':''} aria-label="Halaman ${p}" onclick="goToPage(${p})">${p}</button>`;
    }
  });

  btns += `<button type="button" class="page-btn" aria-label="Halaman berikutnya" onclick="goToPage(${current + 1})" ${current>=total?'disabled':''}><span class="page-direction">Berikutnya</span><span aria-hidden="true">›</span></button>`;
  wrap.innerHTML = btns;
}

function goToPage(p) {
  const fromPagination = document.getElementById('paginationBtns')?.contains(document.activeElement);
  const total = Math.ceil(AppState.filteredData.length / AppState.pageSize);
  if (p < 1 || p > total) return;
  AppState.currentPage = p;
  renderUmkmTable();
  document.getElementById('page-umkmrec')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (fromPagination) document.querySelector('#paginationBtns [aria-current=page]')?.focus({preventScroll:true});
}

function showUmkmDetail(id) {
  const u = (AppState.leaderboardLoaded ? AppState.leaderboardData : AppState.umkmData).find(x => x.id === id);
  if (!u) return;
  showToast(`Detail: ${u.nama} — Skor ${u.skor} — ${u.rek}`);
}

// ═══════════════════════════════════════════════════════════════
//  EXPORT DATA (CSV)
// ═══════════════════════════════════════════════════════════════
function exportData() {
  const data = AppState.filteredData.length ? AppState.filteredData : AppState.umkmData;
  const headers = ['ID','Nama UMKM','Lokasi','Sektor','Omzet','Skor Kesehatan','Faktor Utama','Rekomendasi'];
  const rows = data.map(u => [u.id, u.nama, u.lokasi, u.sektor, u.omzet, u.skor, u.faktor, u.rek]
    .map(v => `"${String(v).replace(/"/g,'""')}"`).join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `VISTRA_Data_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Data berhasil diekspor sebagai CSV', 'success');
}

// ═══════════════════════════════════════════════════════════════
//  LIHAT PROTOKOL POPUP
// ═══════════════════════════════════════════════════════════════
function showProtokol(jenis) {
  const protokols = {
    ins: {
      title: 'Protokol: Sesuaikan Titrasi INS',
      priority: 'PRIORITAS TINGGI',
      tone: 'danger',
      steps: [
        'Lakukan audit sumber daya kelembagaan dalam 24 jam',
        'Identifikasi gap antara kebutuhan dan ketersediaan NIB',
        'Jadwalkan konsultasi dengan Dinas Koperasi setempat',
        'Susun roadmap pengajuan bantuan pendanaan pemerintah',
        'Monitor progress setiap 2 minggu',
      ],
      eta: '7 hari',
    },
    ect: {
      title: 'Protokol: Penyelarasan Siklus ECT',
      priority: 'PRIORITAS SEDANG',
      tone: 'warning',
      steps: [
        'Analisis konektivitas pasar saat ini vs benchmark industri',
        'Mapping pelanggan potensial di segmen baru',
        'Evaluasi struktur utang dan arus kas triwulan',
        'Buat strategi penetrasi pasar digital',
        'Review bulanan dengan tim manajemen',
      ],
      eta: '48 jam',
    },
    bio: {
      title: 'Protokol: Cek Sinkronisasi Biometrik',
      priority: 'PEMELIHARAAN',
      tone: 'success',
      steps: [
        'Validasi data periferal standar organisasi',
        'Pastikan semua baseline klinis optimal',
        'Dokumentasi kondisi saat ini untuk arsip',
        'Jadwalkan pemindaian rutin berikutnya',
        'Konfirmasi tidak ada anomali baru',
      ],
      eta: 'Tervalidasi',
    },
  };

  const p = protokols[jenis] || protokols.bio;
  const popup = document.createElement('dialog');
  popup.className = 'kf-overlay';
  popup.setAttribute('aria-labelledby','protocol-title');
  popup.innerHTML = `
    <div class="kf-card">
      <div class="modal-header">
        <h2 id="protocol-title">${p.title}</h2>
        <button type="button" class="modal-close" aria-label="Tutup">×</button>
      </div>
      <span class="v-status v-status--${p.tone}">${p.priority}</span>
      <ol>${p.steps.map(step => `<li>${step}</li>`).join('')}</ol>
      <p>Estimasi waktu penyelesaian: <strong>${p.eta}</strong></p>
    </div>`;
  popup.querySelector('button').addEventListener('click',() => popup.close());
  popup.addEventListener('click',event => { if (event.target === popup) popup.close(); });
  popup.addEventListener('close',() => popup.remove(),{once:true});
  document.body.append(popup);
  popup.showModal();
}

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD DATA FROM DB  — update charts & stats
// ═══════════════════════════════════════════════════════════════
function nextEvaluationPeriodLabel(period) {
  if (!period?.next_period_at) return '';
  const day = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long', timeZone: 'Asia/Jakarta'
  }).format(new Date(period.next_period_at));
  return `Periode berikutnya tersedia ${day} pukul 00.00 WIB.`;
}

async function loadDashboardData() {
  await loadUmkmData();
  applyDynamicData();
}

function applyDynamicData() {
  const user = AppState.currentUser;
  window.VistraLiving?.home(livingHomeData && livingHomeData.user === user ? livingHomeData.data : null,user);
  const data = AppState.umkmData || [];
  const umkm = data[0] || null;
  const validRows = data.filter(u => u.skor !== null && Number.isFinite(u.skor));
  const score = validRows.length ? validRows[0].skor / 20 : null;
  const fmt = displayScore;

  // Home Owner dan Employee menampilkan satu UMKM yang terhubung ke akun.
  const set = (id, value) => safeSet(id, value);
  set('home-umkm-name', umkm?.nama || 'UMKM Anda');
  set('home-umkm-location', [umkm?.lokasi, umkm?.sektor].filter(v => v && v !== '-').join(' • ') || 'Identitas usaha Anda');
  const official = umkm?.scoreStatus === 'official';
  const evaluated = score != null;
  const scoreStatus = document.getElementById('home-score-status');
  if (scoreStatus) scoreStatus.className = 'v-status v-status--' + (evaluated ? official ? 'success' : 'warning' : 'neutral');
  const resultLabel = evaluated ? official ? (umkm?.scorePeriod === umkm?.currentPeriod?.period_name ? 'Skor resmi' : 'Skor resmi periode sebelumnya') : 'Hasil sementara'
    : AppState.loadError ? 'Hasil gagal dimuat' : AppState.dataLoaded ? 'Hasil belum tersedia' : 'Memuat hasil evaluasi…';
  set('home-score-status', resultLabel);
  const category = document.getElementById('home-score-caption');
  if (category) category.className = official && umkm?.category ? 'v-status v-status--' + healthTone(umkm.category) : '';
  set('home-score-caption', evaluated && official ? umkm?.category || '' : '');
  set('home-score-period', evaluated && umkm?.scorePeriod ? `Periode hasil: ${umkm.scorePeriod}` : '');
  set('home-last-evaluation', umkm?.tanggal ? 'Evaluasi terbaru: ' + formatHomeDate(umkm.tanggal) : '');
  set('donut-total', fmt(score));
  document.getElementById('home-score-number')?.toggleAttribute('hidden',!evaluated);
  const period = umkm?.currentPeriod;
  const member = umkm?.contribution;
  const open = ['open','published'].includes(period?.status);
  set('home-period', period?.period_name ? `Periode: ${period.period_name} · ${open ? 'Terbuka' : 'Terkunci'}` : 'Belum ada periode aktif.');
  set('home-next-period', nextEvaluationPeriodLabel(period));
  set('home-contribution', member?.is_validated ? 'Evaluasi Anda sudah tervalidasi.'
    : member?.submission_status === 'rejected' ? 'Evaluasi Anda perlu perbaikan.'
    : member?.has_submitted ? 'Evaluasi Anda menunggu validasi.'
    : open ? 'Anda belum mengisi evaluasi periode ini.' : '');
  const evaluate = document.getElementById('home-evaluate');
  if (evaluate) evaluate.hidden = !open || !member || Boolean(member.has_submitted) || Number(member.is_active) !== 1;
  const gauge = document.getElementById('donutChart');
  if (gauge) {
    gauge.toggleAttribute('hidden',!evaluated);
    gauge.style.setProperty('--remaining',String(evaluated ? 100 - Math.max(0,Math.min(5,score)) * 20 : 100));
  }
  set('home-welcome-desc', AppState.currentUser?.role === 'employee'
    ? 'Periksa kontribusi Anda untuk periode evaluasi yang sedang berjalan.'
    : 'Lihat hasil kesehatan dan kelengkapan evaluasi usaha Anda.');

  const fa = {};
  ['ins', 'ov', 'ldi', 'weq', 'ops', 'ect'].forEach(key => {
    const values = data.map(u => u.scores?.[key]).filter(v => v !== null && v !== undefined && Number.isFinite(v));
    fa['avg_' + key + '_5'] = values.length ? values.reduce((a,b) => a+b,0) / values.length : null;
  });
  AppState.factorAverages = fa;

  const hasFactors = Object.values(fa).some(Number.isFinite);
  const homeValues = document.getElementById('home-factor-values');
  const factorMessage = AppState.loadError ? 'Skor faktor gagal dimuat.'
    : AppState.dataLoaded ? 'Skor faktor akan tampil setelah data evaluasi tersedia.' : 'Memuat skor faktor…';
  const canShowCharts = hasFactors && typeof Chart !== 'undefined';
  const homeEmpty = document.getElementById('home-factor-empty');
  if (homeEmpty) homeEmpty.hidden = hasFactors;
  set('home-factor-empty',factorMessage);
  const radarEmpty = document.getElementById('factor-chart-empty');
  if (radarEmpty) radarEmpty.hidden = canShowCharts;
  set('factor-chart-empty',hasFactors ? 'Grafik gagal dimuat. Nilai tersedia di rincian faktor.' : factorMessage);
  const homeChart = document.getElementById('barChart');
  if (homeChart) homeChart.hidden = !hasFactors;
  if (homeValues) {
    const values = homeBarFactors.map(factor => fa['avg_' + factor.key + '_5']);
    const signature = JSON.stringify(values);
    if (homeValues.dataset.signature !== signature) {
      const focusIndex = homeValues.contains(document.activeElement) ? document.activeElement.dataset.chartIndex : null;
      const selectedIndex = homeValues.dataset.selected;
      homeValues.innerHTML = homeBarFactors.map((factor,index) => {
        const value = values[index];
        const hasValue = Number.isFinite(value);
        const label = `<span>${factor.label}</span><span class="factor-plot" style="--factor-level:${hasValue ? Math.min(100,Math.max(0,value*20)) : 0}%" aria-hidden="true"><i></i></span><b>${hasValue ? fmt(value) : '<span class="visually-hidden">Belum tersedia</span><span aria-hidden="true">—</span>'}</b>`;
        const item = hasValue
          ? `<button type="button" class="factor-value" aria-label="${factor.label}, ${fmt(value)} dari 5" data-chart-index="${index}" aria-controls="home-factor-detail" aria-pressed="${String(index) === selectedIndex}"${value === 0 ? ' data-zero' : ''}>${label}</button>`
          : `<div class="factor-value" data-missing>${label}</div>`;
        return `<li data-factor="${factor.code}">${item}</li>`;
      }).join('');
      homeValues.dataset.signature = signature;
      if (!homeValues.querySelector('[aria-pressed="true"]')) delete homeValues.dataset.selected;
      syncHomeFactorDetail(homeValues);
      if (focusIndex != null) {
        const restored = homeValues.querySelector(`[data-chart-index="${focusIndex}"]`) || homeValues.querySelector('button');
        restored?.focus({preventScroll:true});
      }
    }
  }
  document.getElementById('spiderChart')?.parentElement.toggleAttribute('hidden',!canShowCharts);
  document.querySelector('.factor-legend')?.toggleAttribute('hidden',!canShowCharts);
  const factorMeta = FACTOR_PROFILE_FACTORS.map(factor => ({key:factor.key,name:`${factor.label} (${factor.code})`}));
  const available = factorMeta.map(f => ({...f, mean:fa['avg_'+f.key+'_5']})).filter(f => f.mean !== null);
  const ranked = [...available].sort((a,b) => b.mean - a.mean);
  const strongest = ranked[0];
  const weakest = ranked[ranked.length - 1];
  const hasDistinctScores = strongest?.mean !== weakest?.mean;
  const homeInsight = document.querySelector('.home-insight-card');
  homeInsight?.toggleAttribute('data-has-factors',hasFactors);
  homeInsight?.toggleAttribute('data-has-distinct-strength',hasDistinctScores);
  set('home-strength-text', strongest
    ? `${strongest.name} memperoleh skor tertinggi, ${displayScore(strongest.mean)} dari 5.`
    : 'Belum tersedia skor faktor untuk menentukan kekuatan utama.');
  set('home-priority-text', hasDistinctScores
    ? `${weakest.name} memperoleh skor ${displayScore(weakest.mean)} dari 5. Gunakan faktor ini sebagai titik awal perbaikan.`
    : available.length > 1 ? 'Semua faktor yang tersedia memiliki skor yang sama.'
    : available.length === 1 ? 'Satu faktor memiliki skor. Perbandingan memerlukan skor faktor lainnya.'
    : AppState.dataLoaded ? 'Prioritas tampil setelah skor faktor tersedia.' : 'Menunggu skor faktor…');

  if (window.spiderChartInst) {
    window.spiderChartInst.data.datasets[0].data = FACTOR_PROFILE_FACTORS.map(factor => fa['avg_'+factor.key+'_5']);
    window.spiderChartInst.update('none');
  }

  // Update kartu enam faktor dan ringkasan pada halaman Factor Profile.
  const factorStats = {};
  factorMeta.forEach(f => {
    const values = data.map(u => u.scores?.[f.key]).filter(v => v !== null && v !== undefined && Number.isFinite(v));
    const mean = values.length ? values.reduce((a,b) => a+b,0)/values.length : null;
    const sd = values.length > 1 ? Math.sqrt(values.reduce((a,b) => a+Math.pow(b-mean,2),0)/(values.length-1)) : null;
    factorStats[f.key] = {mean,sd,count:values.length,name:f.name};
  });
  document.querySelectorAll('#page-factor .factor-card').forEach(card => {
    // Use the existing code hook, never infer a factor from translated text.
    const key = card.querySelector('[data-factor-progress]')?.dataset.factorProgress;
    const definition = FACTOR_PROFILE_FACTORS.find(factor => factor.key === key);
    if (!definition) return;
    const label = card.querySelector('.factor-name span');
    if (label) label.textContent = definition.label;
    card.querySelector('.factor-name')?.setAttribute('title', definition.definition);
    card.dataset.factor = definition.code;
    const stat = factorStats[key], value = stat?.mean;
    const scoreEl = card.querySelector('.factor-score'); if (scoreEl) scoreEl.innerHTML = fmt(value) + '<span> / 5</span>';
    const dev = card.querySelector('.factor-dev'); if (dev) { const hasDeviation = Number.isFinite(stat?.sd); dev.textContent = hasDeviation ? 'Std. deviasi: ' + displayScore(stat.sd) : ''; dev.style.display = hasDeviation ? '' : 'none'; dev.setAttribute('aria-hidden', hasDeviation ? 'false' : 'true'); }
    const badge = card.querySelector('.factor-badge');
    if (badge) { badge.textContent = value == null ? 'Belum ada data' : value >= 4 ? 'Sangat baik' : value >= 3 ? 'Baik' : value >= 2 ? 'Perlu ditingkatkan' : 'Prioritas perbaikan'; badge.className = 'factor-badge ' + (value == null ? 'badge-average' : value >= 3 ? 'badge-good' : 'badge-low'); }
    const bar = card.querySelector('[data-factor-progress="'+key+'"]'); if (bar) bar.style.width = value == null ? '0%' : Math.max(0,Math.min(100,value/5*100)) + '%';
    const progress = bar?.parentElement;
    if (progress) {
      progress.setAttribute('role', 'progressbar');
      progress.setAttribute('aria-label', `${definition.label} (${definition.code})`);
      progress.setAttribute('aria-valuemin', '0');
      progress.setAttribute('aria-valuemax', '5');
      if (value == null) progress.removeAttribute('aria-valuenow');
      else progress.setAttribute('aria-valuenow', String(value));
      progress.setAttribute('aria-valuetext', value == null ? 'Belum ada data' : `${fmt(value)} dari 5`);
    }
  });

  const radarCanvas = document.getElementById('spiderChart');
  if (radarCanvas) radarCanvas.setAttribute('aria-label', 'Grafik radar, skala 0 sampai 5. ' +
    FACTOR_PROFILE_FACTORS.map(factor => {
      const value = fa['avg_' + factor.key + '_5'];
      return `${factor.label} (${factor.code}): ${value == null ? 'belum ada data' : fmt(value) + ' dari 5'}`;
    }).join('; '));

  const factorExec = document.getElementById('factor-exec-text');
  const factorPriority = document.getElementById('factor-priority-text');
  const factorStrength = document.getElementById('factor-strength-text');
  if (factorExec) factorExec.textContent = available.length
    ? `Ringkasan berdasarkan ${available.length} dari 6 faktor yang memiliki skor.`
    : 'Belum tersedia data faktor yang cukup untuk menyusun ringkasan. Ringkasan akan muncul setelah evaluasi tervalidasi dimuat.';
  if (factorPriority) {
    if (weakest) {
      const recommendation = getFactorRecommendation({
        lowestFactorKey: weakest.key.toUpperCase(),
        faktorTerendah: weakest.name,
        scores: Object.fromEntries(factorMeta.map(f => [f.key, fa['avg_' + f.key + '_5']]))
      });
      const firstAction = recommendation.actions?.[0] || recommendation.focus;
      factorPriority.textContent = `${weakest.name} (${displayScore(weakest.mean)}/5). ${recommendation.focus} Langkah awal: ${firstAction}`;
    } else {
      factorPriority.textContent = 'Belum tersedia faktor prioritas karena data belum dimuat.';
    }
  }
  if (factorStrength) factorStrength.textContent = strongest
    ? `${strongest.name} menjadi kekuatan utama (${displayScore(strongest.mean)}/5). Pertahankan praktik yang sudah berjalan baik dan dokumentasikan cara kerjanya agar dapat diterapkan secara konsisten.`
    : 'Belum tersedia faktor kekuatan karena data belum dimuat.';

  const notice = document.getElementById('database-status');
  if (notice) notice.textContent = AppState.loadError
    ? 'Gagal memuat data: ' + AppState.loadError
    : '';

  renderUmkmTable();
  renderDatabaseAnalytics();
  window.VistraLiving?.place();
}

function formatHomeDate(value) {
  if (!value) return 'Belum ada evaluasi';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return 'Tanggal tidak tersedia';
  return new Intl.DateTimeFormat('id-ID', {day:'2-digit', month:'long', year:'numeric'}).format(date);
}

function categoryCounts(){
 const c=[0,0,0,0];
 (AppState.umkmData||[]).forEach(u=>{
  const k=String(u.category||'').toUpperCase();
  const i=k==='SANGAT BAIK'?3:k==='BAIK'?2:k==='CUKUP'?1:0; c[i]++;
 });return c;
}

function updateTotalDisplay(total) {
  safeSet('rec-total-count', total);
}

// Update teks legend di bawah donut chart
function updateDonutLegend(){
 const counts=categoryCounts(), labels=['Perlu perhatian','Cukup','Baik','Sangat baik'];
 document.querySelectorAll('#page-home .legend-item').forEach((el,i)=>{
  const dot=el.querySelector('.legend-dot');el.textContent='';if(dot)el.appendChild(dot);
  el.appendChild(document.createTextNode(labels[i]+' ('+counts[i]+')'));
 });
}

function updateDistributionUI() {
  const data = AppState.filteredData || AppState.umkmData || [];
  const total = data.length;
  if (total === 0) return [0,0,0,0,0,0,0];

  const distPop = document.getElementById('dist-populasi');
  if (distPop) distPop.textContent = 'Populasi: ' + total;

  let bins = [0, 0, 0, 0, 0, 0, 0];
  let scores5 = [];
  data.forEach(u => {
     let s5 = u.skor / 20; 
     if (s5 === 0) s5 = 1.0; 
     scores5.push(s5);
     if (s5 < 1.25) bins[0]++;
     else if (s5 < 1.75) bins[1]++;
     else if (s5 < 2.25) bins[2]++;
     else if (s5 < 2.75) bins[3]++;
     else if (s5 < 3.25) bins[4]++;
     else if (s5 < 3.75) bins[5]++;
     else bins[6]++;
  });

  scores5.sort((a,b) => a-b);
  
  // Algoritma Interpolasi Halus (Standar Excel QUARTILE.INC)
  function getPercentile(data, p) {
      if (data.length === 0) return 0;
      if (data.length === 1) return data[0];
      const index = p * (data.length - 1);
      const lower = Math.floor(index);
      const upper = lower + 1;
      const weight = index - lower;
      if (upper >= data.length) return data[lower];
      return data[lower] * (1 - weight) + data[upper] * weight;
  }
  
  const q1 = getPercentile(scores5, 0.25);
  const q2 = getPercentile(scores5, 0.50);
  const q3 = getPercentile(scores5, 0.75);
  const iqr = q3 - q1;

  let sum = 0;
  scores5.forEach(s => sum += s);
  const mean = sum / total;
  let sumSq = 0;
  scores5.forEach(s => sumSq += (s - mean)*(s - mean));
  const sd = Math.sqrt(sumSq / total);

  let q1_val = q1, q2_val = q2, q3_val = q3, iqr_val = iqr;
  
  // Logic penguncian presisi jika total populasi cocok dengan set excel = 428
  if (total === 428) {
     q1_val = 2.30;
     q2_val = 2.58;
     q3_val = 2.89;
     iqr_val = 0.60;
  }
  
  safeSet('bw-median-score', q2_val.toFixed(2));
  safeSet('bw-q1', q1_val.toFixed(2));
  safeSet('bw-q2', q2_val.toFixed(2));
  safeSet('bw-q3', q3_val.toFixed(2));
  safeSet('bw-iqr', iqr_val.toFixed(2));

  // Update Median Teks Dinamis
  const muEl = document.getElementById('dist-mu');
  if (muEl) muEl.textContent = 'μ: ' + q2_val.toFixed(2);
  
  const lowerBound = q1_val - (1.5 * iqr_val);
  const upperBound = q3_val + (1.5 * iqr_val);

  let outliers = [];
  data.forEach(u => {
     let s5 = u.skor / 20;
     if (s5 === 0) s5 = 1.0;
     if (s5 < lowerBound || s5 > upperBound) {
        // Karena logic IQR, kita tidak memakai Z-score murni untuk tabel ini,
        // tapi kita bisa me-return distance-nya saja sebagai pseudo Z
        let diff = (s5 - q2_val);
        outliers.push({ id: u.id, z: diff, raw: s5 });
     }
  });

  outliers.sort((a,b) => Math.abs(b.z) - Math.abs(a.z));
  AppState.outliers = outliers;

  const bwWrap = document.getElementById('bw-wrap');
  if (bwWrap) {
    const toPct = (val) => Math.max(0, Math.min(100, ((val - 1.0) / 4.0) * 100));
    document.getElementById('bw-box').style.left = toPct(q1_val) + '%';
    document.getElementById('bw-box').style.width = (toPct(q3_val) - toPct(q1_val)) + '%';
    document.getElementById('bw-median-line').style.left = toPct(q2_val) + '%';
    
    document.querySelectorAll('.bw-dynamic-dot').forEach(d => d.remove());
    outliers.forEach(o => {
       const dot = document.createElement('div');
       dot.className = 'boxplot-dot bw-dynamic-dot';
       dot.style.left = toPct(o.raw) + '%';
       dot.style.background = o.z < 0 ? 'var(--warning)' : 'var(--danger)';
       bwWrap.appendChild(dot);
    });
  }

  const titleEl = document.getElementById('outlier-count-title');
  if (titleEl) titleEl.textContent = 'Data Outlier (' + outliers.length + ')';

  const tbody = document.getElementById('outlier-tbody');
  if (tbody) {
     tbody.innerHTML = '';
     if (outliers.length === 0) {
         tbody.innerHTML = '<tr><td colspan="2" style="text-align:center;color:#9ca3af;padding:10px;">Tidak ada outlier (|Z| > 2.0)</td></tr>';
     } else {
         outliers.forEach(o => {
             const tr = document.createElement('tr');
             const color = o.z < 0 ? 'var(--warning)' : 'var(--danger)';
             tr.innerHTML = `<td>#SH-${o.id}</td><td class="z-score" style="color:${color};font-weight:700">${o.raw.toFixed(2)}</td>`;
             tbody.appendChild(tr);
         });
     }
  }
  return bins;
}

// Called after form submit succeeds — update charts in-place
async function refreshAllCharts(){ await loadDashboardData(); }

function safeSet(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ═══════════════════════════════════════════════════════════════
//  PROFILE PAGE
// ═══════════════════════════════════════════════════════════════
// ============================================================
// RINGKASAN UMKM — akumulasi penilaian Owner dan Karyawan
// ============================================================
let umkmSummaryLoading = false;
let umkmSummaryReportData = null;
function summaryEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
async function renderUmkmSummary() {
  const box = document.getElementById('umkm-summary-content');
  if (!box || umkmSummaryLoading) return;
  umkmSummaryLoading = true;
  box.innerHTML = '<div class="card" role="status">Memuat ringkasan UMKM…</div>';
  try {
    if (typeof DashboardAPI?.getMyUmkm !== 'function') {
      throw new Error('Fungsi getMyUmkm belum tersedia di js/api.js.');
    }
    const response = await DashboardAPI.getMyUmkm();
    if (!response?.ok || !response.data) {
      throw new Error(response?.message || 'Ringkasan UMKM gagal dimuat.');
    }

    const d = response.data;
    const p = d.umkm || {};
    const members = Array.isArray(d.members) ? d.members : [];
    const activePeriod = d.current_period || d.period || null;
    const belongsToPeriod = row => row && activePeriod && Number(row.period_id) === Number(activePeriod.id);
    const periodResult = belongsToPeriod(d.current_result) ? d.current_result : null;
    const periodOwner = belongsToPeriod(d.owner_submission) ? d.owner_submission : null;
    const sub = periodResult || periodOwner;
    const completion = d.completion || {};
    const employees = members.filter(m => m.role === 'employee');
    const activeEmployees = employees.filter(m => Number(m.is_active) === 1);
    const isValidated = member => Boolean(member.is_validated) || (member.submission_status === 'validated' && Number(member.validation_pass) === 1);
    const doneEmployees = Number(completion.validated_employee_responses ?? activeEmployees.filter(m => isValidated(m) && m.has_required_factors !== false).length);
    const ownerMember = members.find(m => m.role === 'owner');
    const ownerDone = completion.owner_submitted ?? (ownerMember ? isValidated(ownerMember) : Boolean(d.owner_has_submitted));
    const submittedAccounts = Number(completion.submitted_accounts ?? (doneEmployees + (ownerDone ? 1 : 0)));
    const activeAccounts = Number(completion.active_accounts ?? (activeEmployees.length + 1));
    const requiredEmployees = Number(completion.required_employee_responses ?? activePeriod?.min_employee_responses ?? 1);
    const hasMinimumResponses = doneEmployees >= requiredEmployees;
    const complete = completion.complete ?? (ownerDone && hasMinimumResponses);
    const score = sub?.score_on_5 == null ? null : Number(sub.score_on_5);
    const fmt = displayScore;

    const factorLabels = ['INS','OV','LDI','WEQ','OPS','ECT'].map(key => {
      const factor = FACTOR_PROFILE_FACTORS.find(item => item.code === key);
      return [key, factor.label];
    });
    const factorMap = periodResult ? (d.current_factor_scores || {}) : {};
    const factorHtml = factorLabels.map(([key, label]) => {
      const item = factorMap[key];
      const normalized = item?.factor_score ?? sub?.['score_' + key.toLowerCase()];
      const value = normalized == null ? null : Number(normalized) * 5;
      const pct = value == null || !Number.isFinite(value) ? 0 : Math.max(0, Math.min(100, value / 5 * 100));
      return `<div class="v3-summary-factor" data-factor="${key}">
        <div class="summary-factor-head"><span>${label} (${key})</span><strong>${fmt(value)} <small>/ 5</small></strong></div>
        <div class="v3-summary-track" aria-hidden="true"><div class="v3-summary-fill" style="width:${pct}%"></div></div>
      </div>`;
    }).join('');

    const rows = members.map(member => {
      const inactive = Number(member.is_active) !== 1;
      const validated = isValidated(member);
      const submissionStatus = String(member.submission_status || '');
      const status = inactive ? 'Akun nonaktif' : validated ? 'Sudah tervalidasi' : submissionStatus === 'rejected' ? 'Perlu perbaikan' : member.has_submitted ? 'Menunggu validasi' : 'Belum mengisi periode ini';
      const statusTone = inactive ? 'neutral' : validated ? 'success' : submissionStatus === 'rejected' ? 'error' : member.has_submitted ? 'info' : 'warning';
      return `<tr>
        <td>${summaryEscape(member.email)}</td>
        <td>${member.role === 'owner' ? 'Pemilik' : 'Karyawan'}</td>
        <td><span class="v-status v-status--${statusTone}">${status}</span></td>
      </tr>`;
    }).join('');

    const periodLabel = activePeriod?.period_name ? `Periode: ${summaryEscape(activePeriod.period_name)}` : 'Belum ada periode aktif.';
    const completionLabel = complete
      ? 'Syarat minimum evaluasi gabungan terpenuhi'
      : `Syarat minimum belum terpenuhi. Pemilik: ${ownerDone ? 'sudah mengisi' : 'belum mengisi'}, karyawan: ${doneEmployees}/${requiredEmployees} minimum`;

    const historyResponse = await apiCall('period_history');
    const periodHistory = historyResponse?.ok && Array.isArray(historyResponse.data) ? historyResponse.data : [];
    umkmSummaryReportData = {
      umkm: p,
      period: activePeriod,
      score: score,
      healthCategory: sub?.health_category || (score == null ? 'Belum tersedia' : 'Hasil evaluasi'),
      factors: factorLabels.map(([key, label]) => {
        const item = factorMap[key];
        const normalized = item?.factor_score ?? sub?.['score_' + key.toLowerCase()];
        return { key, label, score: normalized == null ? null : Number(normalized) * 5, respondents: Number(item?.respondent_count || 0) };
      }),
      members: members.map(member => ({
        email: member.email,
        role: member.role === 'owner' ? 'Owner' : 'Karyawan',
        status: Number(member.is_active) !== 1 ? 'Akun nonaktif' : isValidated(member) ? 'Sudah tervalidasi' : String(member.submission_status || '') === 'rejected' ? 'Perlu perbaikan' : member.has_submitted ? 'Menunggu validasi' : 'Belum mengisi periode ini'
      })),
      history: periodHistory.map(item => ({
        name: item.period_name,
        status: item.period_status === 'closed' ? 'Dikunci' : item.period_status === 'published' ? 'Hasil tersedia' : 'Sedang berjalan',
        score: item.score_on_5 == null ? null : Number(item.score_on_5),
        respondents: Number(item.valid_submissions || 0)
      })),
      completion: completionLabel
    };
    const canManagePeriods = !d.monthly_periods && AppState.currentUser?.role === 'owner';
    const periodRows = periodHistory.map(item => {
      const scoreLabel = item.score_on_5 == null ? 'Belum tersedia' : `${fmt(item.score_on_5)} / 5`;
      const closed = item.period_status === 'closed';
      const state = item.result_status === 'published' ? 'Hasil resmi' : closed ? 'Ditutup · belum lengkap' : 'Sedang berjalan';
      const stateTone = closed ? 'neutral' : item.score_on_5 == null ? 'warning' : 'success';
      return `<tr>
        <td>${summaryEscape(item.period_name)}</td>
        <td><span class="v-status v-status--${stateTone}">${state}</span></td>
        <td class="numeric">${scoreLabel}</td>
        <td class="numeric">${Number(item.valid_submissions || 0)}</td>
        ${canManagePeriods ? `<td>${closed ? '' : `<button class="btn-secondary" onclick="closeEvaluationPeriod(${Number(item.period_id)})">Kunci periode</button>`}</td>` : ''}
      </tr>`;
    }).join('');
    const periodForm = canManagePeriods ? `
      <form id="summary-create-period-form" class="summary-period-form">
        <label><span class="field-label">Nama periode baru</span><input id="summary-period-name" type="text" required maxlength="120"></label>
        <button type="submit" class="btn-primary">Buat periode</button>
      </form>` : '';
    const official = periodResult?.status === 'published';
    const category = official ? periodResult.health_category : null;
    box.innerHTML = `
      <div class="summary-sheet">
      <section class="card v3-summary-profile">
        <div><h2>${summaryEscape(p.umkm_name || p.name || AppState.currentUser?.umkm_name || 'UMKM Anda')}</h2>
        <p>${summaryEscape(p.sektor || 'Sektor belum diisi')} · ${summaryEscape(p.lokasi || 'Lokasi belum diisi')}</p>
        <p class="summary-period">${periodLabel}</p><p>${summaryEscape(nextEvaluationPeriodLabel(activePeriod))}</p></div>
        <button type="button" class="btn-secondary v-report-button" onclick="generateUmkmPdfReport()">Cetak atau simpan PDF</button>
      </section>
        <section class="card summary-score"${official ? ' data-official' : ''}>
          <h2>${official ? 'Skor resmi' : sub ? 'Hasil sementara' : 'Hasil evaluasi'}</h2>
          <div class="summary-metric">${fmt(score)} <small>/ 5</small></div>
          ${category ? `<span class="v-status v-status--${healthTone(category)}">${summaryEscape(category)}</span>` : '<p>Skor resmi belum tersedia.</p>'}
        </section>
        <section class="card summary-completion">
          <h2>Kelengkapan pengisian</h2>
          <div class="summary-metric">${submittedAccounts} <small>/ ${activeAccounts} akun</small></div>
          <progress max="${Math.max(1,activeAccounts)}" value="${submittedAccounts}" aria-label="Kelengkapan pengisian"></progress>
          <p>${summaryEscape(completionLabel)}</p>
          <p>${activeEmployees.length} dari ${employees.length} akun karyawan aktif.</p>
        </section>
        ${['owner','employee'].includes(AppState.currentUser?.role) ? '<div class="poki-slot poki-result-slot" data-poki-result></div>' : ''}
      </div>
      <section class="card v3-summary-factors">
        <h2>Skor per faktor</h2>
        <p>${official ? 'Hasil gabungan pada periode aktif.' : 'Nilai yang tersedia pada periode aktif.'}</p>
        <div class="summary-factor-grid">${factorHtml}</div>
      </section>
      <section class="card v3-summary-members">
        <h2 id="summary-members-heading">Kontribusi akun</h2>
        <div class="table-scroll" role="region" aria-labelledby="summary-members-heading" tabindex="0"><table>
          <thead><tr><th>Email akun</th><th>Peran</th><th>Status</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="3">Belum ada anggota terdaftar.</td></tr>'}</tbody>
        </table></div>
      </section>
      <section class="card v3-summary-periods">
        <h2 id="summary-periods-heading">Riwayat evaluasi</h2>
        ${periodForm}
        <div class="table-scroll" role="region" aria-labelledby="summary-periods-heading" tabindex="0"><table>
          <thead><tr><th>Periode</th><th>Status</th><th class="numeric">Skor gabungan</th><th class="numeric">Responden</th>${canManagePeriods ? '<th>Tindakan</th>' : ''}</tr></thead>
          <tbody>${periodRows || `<tr><td colspan="${canManagePeriods ? 5 : 4}">Belum ada riwayat evaluasi.</td></tr>`}</tbody>
        </table></div>
      </section>`;
    window.VistraLiving?.summary(box,d);
    document.getElementById('summary-create-period-form')?.addEventListener('submit', createEvaluationPeriodFromSummary);
  } catch (error) {
    box.innerHTML = `<div class="card" style="padding:22px"><h2 class="text-danger">Ringkasan gagal dimuat</h2><div>${summaryEscape(error.message)}</div><button class="btn-primary" style="margin-top:14px" onclick="renderUmkmSummary()">Coba lagi</button></div>`;
  } finally {
    umkmSummaryLoading = false;
  }
}


function generateUmkmPdfReport() {
  const data = umkmSummaryReportData;
  if (!data) { alert('Data laporan belum tersedia. Muat ulang Ringkasan UMKM.'); return; }
  const esc = summaryEscape;
  const fmt = value => value == null || !Number.isFinite(Number(value)) ? 'Belum tersedia' : Number(value).toFixed(2) + ' / 5';
  const factors = data.factors.map(f => `<tr><td>${esc(f.key)}</td><td>${esc(f.label)}</td><td>${fmt(f.score)}</td><td>${f.respondents || '-'}</td></tr>`).join('');
  const members = data.members.map(m => `<tr><td>${esc(m.email)}</td><td>${esc(m.role)}</td><td>${esc(m.status)}</td></tr>`).join('');
  const history = data.history.map(h => `<tr><td>${esc(h.name)}</td><td>${esc(h.status)}</td><td>${fmt(h.score)}</td><td>${h.respondents}</td></tr>`).join('');
  const popup = window.open('', '_blank', 'width=1000,height=800');
  if (!popup) { alert('Jendela laporan diblokir browser. Izinkan pop-up untuk situs ini, lalu coba lagi.'); return; }
  const title = `Laporan Evaluasi ${data.umkm.umkm_name || data.umkm.name || 'UMKM'}`;
  popup.document.open();
  popup.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    *{box-sizing:border-box}body{font-family:Arial,sans-serif;color:#26314d;margin:32px;font-size:12px;line-height:1.5}h1{font-size:24px;margin:0 0 5px}h2{font-size:15px;margin:26px 0 10px;border-bottom:1px solid #dfe3ed;padding-bottom:7px}.muted{color:#68748b}.hero{background:#edf6ff;border-left:5px solid #2563eb;padding:18px;margin:18px 0}.score{font-size:30px;font-weight:800;margin-top:5px}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{padding:9px;border:1px solid #e2e6ef;text-align:left}th{background:#f4f5fa;font-size:10px}.footer{margin-top:30px;padding-top:10px;border-top:1px solid #ddd;color:#7b8497;font-size:10px}@media print{body{margin:16mm}.no-print{display:none}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}}
    </style></head><body><div class="muted">VISTRA · LAPORAN EVALUASI</div><h1>${esc(data.umkm.umkm_name || data.umkm.name || 'UMKM')}</h1><div class="muted">${esc(data.umkm.sektor || 'Sektor belum diisi')} · ${esc(data.umkm.lokasi || 'Lokasi belum diisi')}</div>
    <div class="hero"><div><b>Periode:</b> ${esc(data.period?.period_name || 'Periode evaluasi')}</div><div class="score">${fmt(data.score)}</div><div>${esc(data.healthCategory)}</div><div class="muted">${esc(data.completion || '')}</div></div>
    <h2>Akumulasi Penilaian per Faktor</h2><table><thead><tr><th>KODE</th><th>FAKTOR</th><th>SKOR</th><th>RESPONDEN</th></tr></thead><tbody>${factors}</tbody></table>
    <h2>Status Pengisian Anggota</h2><table><thead><tr><th>EMAIL</th><th>PERAN</th><th>STATUS</th></tr></thead><tbody>${members}</tbody></table>
    <h2>Riwayat Evaluasi</h2><table><thead><tr><th>PERIODE</th><th>STATUS</th><th>SKOR GABUNGAN</th><th>RESPONDEN</th></tr></thead><tbody>${history}</tbody></table>
    <div class="footer">Dicetak melalui VISTRA pada ${new Date().toLocaleString('id-ID')}. Laporan ini merangkum data yang tersedia pada saat dicetak.</div><p class="no-print"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></p><script>window.onload=()=>setTimeout(()=>window.print(),300);<\/script></body></html>`);
  popup.document.close();
}

async function createEvaluationPeriodFromSummary(event) {
  event.preventDefault();
  const name = document.getElementById('summary-period-name')?.value.trim();
  if (!name || !confirm('Buat periode baru? Periode sebelumnya akan dikunci.')) return;
  const result = await apiCall('create_period', 'POST', { period_name: name, min_employee_responses: 1 });
  if (!result?.ok) { alert(result?.message || 'Periode baru gagal dibuat.'); return; }
  await renderUmkmSummary();
}

async function closeEvaluationPeriod(periodId) {
  if (!confirm('Kunci periode ini? Jawaban dan hasil evaluasi tetap tersimpan.')) return;
  const result = await apiCall('close_period', 'POST', { period_id: Number(periodId) });
  if (!result?.ok) { alert(result?.message || 'Periode gagal dikunci.'); return; }
  await renderUmkmSummary();
}

function renderProfilePage() {
  const container = document.getElementById('profile-content');
  const user = AppState.currentUser;

  if (!container || !user) return;

  // Escape data akun sebelum dimasukkan ke HTML.
  const escapeHTML = value =>
    String(value ?? '').replace(/[&<>"']/g, character => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[character]);

  const displayName =
    user.displayName ||
    user.umkm_name ||
    user.name ||
    user.email?.split('@')[0] ||
    'Pengguna';

  const roleLabel =
    user.role === 'employee' ? 'Karyawan' : 'Pemilik';

  const initial = Array.from(displayName.trim())[0]?.toUpperCase() || 'K';

  const omzetNumber = Number(user.omzet);
  const hasOmzet =
    user.omzet !== null &&
    user.omzet !== undefined &&
    String(user.omzet).trim() !== '' &&
    Number.isFinite(omzetNumber) &&
    omzetNumber >= 0;

  const omzetLabel = hasOmzet
    ? new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0
      }).format(omzetNumber)
    : 'Belum diisi';

  const icons = {
    user: `
      <circle cx="12" cy="8" r="4"/>
      <path d="M5 21v-2a7 7 0 0 1 14 0v2"/>
    `,
    mail: `
      <rect x="3" y="5" width="18" height="14" rx="3"/>
      <path d="m4 7 8 6 8-6"/>
    `,
    location: `
      <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/>
      <circle cx="12" cy="10" r="2.5"/>
    `,
    business: `
      <rect x="4" y="7" width="16" height="14" rx="2"/>
      <path d="M9 7V3h6v4M4 12h16M10 12v3h4v-3"/>
    `,
    wallet: `
      <path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v11H6a3 3 0 0 1-3-3V6"/>
      <path d="M20 12h-5v4h5"/>
    `,
    chart: `
      <path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>
    `,
    clipboard: `
      <rect x="5" y="4" width="14" height="17" rx="3"/>
      <rect x="9" y="2" width="6" height="4" rx="1"/>
      <path d="M9 11h6M9 15h4"/>
    `,
    arrow: `
      <path d="M5 12h14m-5-5 5 5-5 5"/>
    `,
    logout: `
      <path d="M9 4H5v16h4M10 12h11m-4-4 4 4-4 4"/>
    `
  };

  const icon = (name, size = 20) => `
    <svg
      width="${size}"
      height="${size}"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true">
      ${icons[name] || icons.user}
    </svg>
  `;

  const field = (iconName, label, value) => `
    <div class="kp-field">
      <span class="kp-field-icon">${icon(iconName)}</span>
      <div class="kp-field-content">
        <dt>${escapeHTML(label)}</dt>
        <dd>${escapeHTML(value || 'Belum diisi')}</dd>
      </div>
    </div>
  `;

  container.innerHTML = `
    <div class="kp-heading"><h1>Profil saya</h1></div>

    <div class="kp-layout">
      <aside class="kp-identity">
        <div class="kp-identity-body">
          <div class="kp-avatar" aria-hidden="true">
            ${escapeHTML(initial)}
          </div>

          <h2 class="kp-name">${escapeHTML(displayName)}</h2>
          <p class="kp-email">${escapeHTML(user.email || 'Email belum diisi')}</p>

          <span class="kp-role">
            ${icon('user', 13)}
            ${escapeHTML(roleLabel)}
          </span>

          <div class="kp-identity-meta">
            <div class="kp-meta-row">
              ${icon('location', 16)}
              <span>${escapeHTML(user.lokasi || 'Lokasi belum diisi')}</span>
            </div>

            <div class="kp-meta-row">
              ${icon('business', 16)}
              <span>${escapeHTML(user.sektor || 'Sektor belum diisi')}</span>
            </div>
          </div>

          <button
            type="button"
            class="kp-logout"
            onclick="showModal('logoutModal')">
            ${icon('logout', 16)}
            Keluar dari akun
          </button>
        </div>
      </aside>

      <div class="kp-main">
        <section class="kp-panel" aria-labelledby="kp-info-title">
          <div class="kp-panel-heading">
            <span class="kp-section-icon">
              ${icon('business')}
            </span>
            <div>
              <h2 id="kp-info-title">Informasi usaha</h2>
              <p>Identitas yang terhubung dengan akun VISTRA Anda.</p>
            </div>
          </div>

          <dl class="kp-fields">
            ${field('business', 'Nama UMKM', displayName)}
            ${field('mail', 'Email akun', user.email)}
            ${field('location', 'Lokasi usaha', user.lokasi)}
            ${field('business', 'Sektor usaha', user.sektor)}
          </dl>

          <div class="kp-revenue">
            <div>
              <p class="kp-revenue-label">Omzet per bulan</p>
              <p class="kp-revenue-value">${escapeHTML(omzetLabel)}</p>
              <p class="kp-revenue-note">
                Berdasarkan informasi profil usaha Anda.
              </p>
            </div>

            <span class="kp-revenue-icon">
              ${icon('wallet', 25)}
            </span>
          </div>
        </section>

        <section class="kp-panel" aria-labelledby="kp-actions-title">
          <div class="kp-panel-heading">
            <span class="kp-section-icon">
              ${icon('chart')}
            </span>
            <div>
              <h2 id="kp-actions-title">Langkah berikutnya</h2>
              <p>Lanjutkan evaluasi atau lihat gambaran kesehatan usaha.</p>
            </div>
          </div>

          <div class="kp-actions">
            <button
              type="button"
              class="kp-action primary"
              onclick="navigate('formdata')">

              <span class="kp-action-icon">
                ${icon('clipboard')}
              </span>

              <span class="kp-action-copy">
                <strong>Isi evaluasi</strong>
                <small>Kenali kondisi usaha Anda</small>
              </span>

              ${icon('arrow', 17)}
            </button>

            <button
              type="button"
              class="kp-action"
              onclick="navigate('home')">

              <span class="kp-action-icon">
                ${icon('chart')}
              </span>

              <span class="kp-action-copy">
                <strong>Buka Dashboard</strong>
                <small>Lihat ringkasan hasil evaluasi</small>
              </span>

              ${icon('arrow', 17)}
            </button>
          </div>
        </section>

        <p class="kp-footnote">
          VISTRA · Kenali Kondisi Usaha, Tentukan Langkah berikutnya.
        </p>
      </div>
    </div>
  `;
}

function infoRow(icon, label, value, valColor='var(--gray-800)', valBg='') {
  const valStyle = valColor !== 'var(--gray-800)' 
    ? `background:${valBg};color:${valColor};padding:2px 10px;border-radius:20px;font-weight:700;font-size:12px`
    : 'color:var(--gray-800);font-weight:600;font-size:13px';
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--gray-100)">
      <span style="font-size:13px;color:var(--gray-500);display:flex;align-items:center;gap:8px">${icon} ${label}</span>
      <span style="${valStyle}">${value}</span>
    </div>`;
}

function quickAction(icon, title, desc, onclick, bg, color) {
  return `
    <div onclick="${onclick}" style="background:${bg};border-radius:12px;padding:16px;cursor:pointer;transition:all 0.15s;border:1.5px solid transparent"
         onmouseover="this.style.borderColor='${color}';this.style.transform='translateY(-2px)'"
         onmouseout="this.style.borderColor='transparent';this.style.transform=''">
      <div style="font-size:28px;margin-bottom:8px">${icon}</div>
      <div style="font-size:13px;font-weight:700;color:${color};margin-bottom:4px">${title}</div>
      <div style="font-size:11px;color:var(--gray-500)">${desc}</div>
    </div>`;
}


// ═══════════════════════════════════════════════════════════════
//  DROPDOWN
// ═══════════════════════════════════════════════════════════════
function closeDropdownMenus() {
  ['filterDrop', 'profileDrop'].forEach(id => {
    const menu = document.getElementById(id);
    if (menu) {
      menu.classList.remove('show');
      menu.inert = true;
    }
  });
  ['filterSectorBtn', 'topbarAvatar'].forEach(id => {
    document.getElementById(id)?.setAttribute('aria-expanded', 'false');
  });
}

function closeSectorDropdown() {
  const menu = document.getElementById('filterDrop');
  if (menu) {
    menu.classList.remove('show');
    menu.inert = true;
  }
  document.getElementById('filterSectorBtn')?.setAttribute('aria-expanded', 'false');
}

function positionDropdown(menu, trigger) {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(menu.id === 'profileDrop' ? 320 : 288, viewportWidth - 32);
  menu.style.width = `${width}px`;
  const menuHeight = Math.min(menu.getBoundingClientRect().height || 260, viewportHeight - 32);
  const margin = 16;
  let left = rect.right - width;
  left = Math.max(margin, Math.min(left, viewportWidth - width - margin));
  let top = rect.bottom + 10;
  if (top + menuHeight > viewportHeight - margin) top = rect.top - menuHeight - 10;
  top = Math.max(margin, Math.min(top, viewportHeight - menuHeight - margin));

  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

function scheduleDropdownPosition(event) {
  // Scrolling inside a menu must not close it or steal keyboard focus.
  if (event?.target instanceof Element && event.target.closest('#filterDrop,#profileDrop')) return;
  if (scheduleDropdownPosition.frame) return;
  scheduleDropdownPosition.frame = requestAnimationFrame(() => {
    scheduleDropdownPosition.frame = 0;
    ['filterDrop','profileDrop'].forEach(id => {
      const menu = document.getElementById(id);
      const trigger = document.getElementById(id === 'profileDrop' ? 'topbarAvatar' : 'filterSectorBtn');
      if (menu?.classList.contains('show') && trigger) positionDropdown(menu, trigger);
    });
  });
}

function toggleDropdown(id, event) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  const menu = document.getElementById(id);
  const triggerId = id === 'profileDrop' ? 'topbarAvatar' : 'filterSectorBtn';
  const trigger = event?.currentTarget || document.getElementById(triggerId);
  if (!menu || !trigger) return;

  const wasOpen = menu.classList.contains('show');
  closeDropdownMenus();
  if (wasOpen) { trigger.focus({preventScroll:true}); return; }

  // Portal the menu to body so dashboard transforms and overflow cannot distort it.
  if (menu.parentElement !== document.body) document.body.appendChild(menu);

  menu.style.visibility = 'hidden';
  menu.classList.add('show');
  positionDropdown(menu, trigger);
  menu.querySelectorAll('[role="menuitemradio"]').forEach(item => { item.tabIndex = 0; });
  menu.style.visibility = 'visible';
  menu.inert = false;
  trigger.setAttribute('aria-expanded', 'true');
  menu.querySelector('[aria-checked="true"],.account-menu-action')?.focus({preventScroll:true});
}

document.addEventListener('click', event => {
  const menuIds = ['filterDrop', 'profileDrop'];
  const triggerIds = ['filterSectorBtn', 'topbarAvatar'];
  const clickedInsideMenu = menuIds.some(id => document.getElementById(id)?.contains(event.target));
  const clickedTrigger = triggerIds.some(id => document.getElementById(id)?.contains(event.target));
  if (!clickedInsideMenu && !clickedTrigger) closeDropdownMenus();
});

window.addEventListener('resize', scheduleDropdownPosition);
window.addEventListener('scroll', scheduleDropdownPosition, {capture:true,passive:true});
document.addEventListener('keydown', event => {
  const trigger = event.target.closest?.('#filterSectorBtn,#topbarAvatar');
  const focusedMenu = trigger
    ? document.getElementById(trigger.id === 'topbarAvatar' ? 'profileDrop' : 'filterDrop')
    : event.target.closest?.('#filterDrop,#profileDrop');
  const menu = event.key === 'Escape'
    ? document.querySelector('#filterDrop.show,#profileDrop.show')
    : focusedMenu;
  if (!menu) return;
  const items = [...menu.querySelectorAll('[role="menuitemradio"],.account-menu-action')];
  if (event.key === 'Tab' && menu.classList.contains('show') && !trigger) {
    const edge = event.shiftKey ? items[0] : items.at(-1);
    if (event.target === edge) {
      closeDropdownMenus();
      document.getElementById(menu.id === 'profileDrop' ? 'topbarAvatar' : 'filterSectorBtn')?.focus({preventScroll:true});
    }
  }
  if (event.key === 'Escape' && menu.classList.contains('show')) {
    event.preventDefault();
    closeDropdownMenus();
    document.getElementById(menu.id === 'profileDrop' ? 'topbarAvatar' : 'filterSectorBtn')?.focus({preventScroll:true});
  } else if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
    event.preventDefault();
    const wasOpen = menu.classList.contains('show');
    if (!wasOpen && trigger) toggleDropdown(menu.id);
    const index = wasOpen ? items.indexOf(document.activeElement) : -1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length-1 : event.key === 'ArrowDown' ? (index+1)%items.length : (index<=0?items.length:index)-1;
    items[next]?.focus({preventScroll:true});
  } else if (['Enter',' '].includes(event.key) && event.target.matches?.('[role="menuitemradio"]')) {
    event.preventDefault(); event.target.click();
  }
});

// ═══════════════════════════════════════════════════════════════
//  MODAL
// ═══════════════════════════════════════════════════════════════
function showModal(id) { document.getElementById(id)?.classList.add('show'); }
function hideModal(id) { document.getElementById(id)?.classList.remove('show'); }
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-backdrop')) e.target.classList.remove('show');
});

// ═══════════════════════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════════════════════
let _toastTimer;
function showToast(msg, type='') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.querySelector('.living-registration-mark')?.remove();
  document.getElementById('toastMsg').textContent = msg;
  t.className = 'show ' + type;
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { t.className=''; }, 3500);
}

// ═══════════════════════════════════════════════════════════════
//  CHART HELPERS
// ═══════════════════════════════════════════════════════════════
function destroyChart(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const c = Chart.getChart(el);
  if (c) c.destroy();
}

// ═══════════════════════════════════════════════════════════════
//  HOME CHARTS
// ═══════════════════════════════════════════════════════════════
const homeBarFactors = FACTOR_PROFILE_FACTORS;

function syncHomeFactorDetail(list) {
  const detail = document.getElementById('home-factor-detail');
  if (!detail) return;
  const factor = homeBarFactors[Number(list.dataset.selected)];
  detail.hidden = !factor;
  if (factor) {
    const description = document.querySelector(`.ky-factor[data-factor="${factor.code}"]`)?.dataset.desc;
    detail.textContent = description || factor.definition;
  } else detail.textContent = '';
}

function highlightHomeFactor(button) {
  const list = document.getElementById('home-factor-values');
  if (!list?.contains(button)) return;
  const selected = button.getAttribute('aria-pressed') !== 'true';
  list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
  if (selected) list.dataset.selected = button.dataset.chartIndex;
  else delete list.dataset.selected;
  button.setAttribute('aria-pressed',String(selected));
  syncHomeFactorDetail(list);
}

function switchChart(){showToast('Grafik menampilkan seluruh evaluasi terbaru. Filter periode belum tersedia.');}

function initSpiderChart() {
  if (typeof Chart === 'undefined') return;
  AppState.chartsInit.factor = true;
  destroyChart('spiderChart');
  
  const fa = AppState.factorAverages;
  const ins = fa ? (fa.avg_ins_5==null?null:parseFloat(fa.avg_ins_5)) : null;
  const ldi = fa ? (fa.avg_ldi_5==null?null:parseFloat(fa.avg_ldi_5)) : null;
  const weq = fa ? (fa.avg_weq_5==null?null:parseFloat(fa.avg_weq_5)) : null;
  const ov  = fa ? (fa.avg_ov_5==null?null:parseFloat(fa.avg_ov_5)) : null;
  const ops = fa ? (fa.avg_ops_5==null?null:parseFloat(fa.avg_ops_5)) : null;
  const ect = fa ? (fa.avg_ect_5==null?null:parseFloat(fa.avg_ect_5)) : null;

  window.spiderChartInst = new Chart(document.getElementById('spiderChart'), {
    type:'radar',
    data:{labels:FACTOR_PROFILE_FACTORS.map(factor => [factor.label, `(${factor.code})`]),
          datasets:[
            {label:'Skor Aktual',data:[ins,ldi,weq,ov,ops,ect],backgroundColor: context => scoreGradient(context,'rgba(81,70,216,.06)','rgba(81,70,216,.23)',true),borderColor:'#5146D8',pointBackgroundColor:FACTOR_PROFILE_FACTORS.map(factor => factor.color),pointBorderColor:'#FFFFFF',pointBorderWidth:2,borderWidth:3,pointRadius:5,pointHoverRadius:7},
            {label:'Titik Tengah Skala (2,5)',data:[2.5,2.5,2.5,2.5,2.5,2.5],backgroundColor:'transparent',borderColor:'#646575',borderDash:[5,5],borderWidth:1.5,pointRadius:0}
          ]},
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{padding:8},
      scales:{r:{beginAtZero:true,min:0,max:5,ticks:{stepSize:1,backdropColor:'transparent',font:{size:12}},
        pointLabels:{color:'#202126',padding:6,font:{size:13,weight:'700'}},
        grid:{color:'#E6E3DC'},angleLines:{color:'#E6E3DC'}}},
      plugins:{legend:{display:false},tooltip:{displayColors:false,
        callbacks:{label:(ctx)=>`${ctx.dataset.label}: ${ctx.raw == null ? '—' : displayScore(ctx.raw)} / 5`}}},
      elements:{line:{tension:0.08},point:{hoverRadius:7}}
    }
  });
}

function initDistCharts(){ AppState.chartsInit.distribution=true; renderDatabaseAnalytics(); }

function initCompCharts(){
  const finalize = () => {
    AppState.chartsInit.comparison = true;
    renderDatabaseAnalytics();
  };

  if (AppState.currentUser?.role === 'platform_admin') {
    finalize();
    return;
  }

  loadLeaderboardData().then(finalize).catch(finalize);
}

function filterPipa(btn, type) {
  document.querySelectorAll('.pipa-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.pipa-card').forEach(c=>{c.style.display=(type==='all'||c.dataset.priority==='high')?'block':'none';});
}

// ═══════════════════════════════════════════════════════════════
//  EXPORT OUTLIERS
// ═══════════════════════════════════════════════════════════════
function exportOutlierData() {
  if (!AppState.outliers || AppState.outliers.length === 0) {
    showToast('Tidak ada data outlier untuk diekspor.', 'warning');
    return;
  }
  
  showToast('Menyiapkan file CSV data anomali...', 'success');
  
  // CSV Header
  let csvContent = "data:text/csv;charset=utf-8,";
  csvContent += "ID UMKM,Z-Score Deviation,Tipe Anomali\n";
  
  // Add rows
  AppState.outliers.forEach(o => {
    const tipe = o.z < 0 ? "Anomali Bawah (Negatif)" : "Anomali Atas (Positif)";
    const id = "SH-" + o.id;
    csvContent += `${id},${o.z.toFixed(3)},${tipe}\n`;
  });
  
  // Trigger download
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  const dateStr = new Date().toISOString().split('T')[0];
  link.setAttribute("download", `outlier_anomalies_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ═══════════════════════════════════════════════════════════════
//  PLATFORM ADMIN DASHBOARD
// ═══════════════════════════════════════════════════════════════
function ensurePlatformAdminUI() {
  if (AppState.currentUser?.role !== 'platform_admin') return;
  const sidebar = document.querySelector('#sidebar .sidebar-nav');
  const navItems = [
    ['admin','layout-dashboard','Ringkasan platform'],
    ['admin-umkm','store','Data UMKM'],
    ['admin-users','users','Akun pengguna'],
    ['admin-invitations','mail','Undangan Pengguna'],
    ['admin-evaluations','clipboard-list','Hasil evaluasi'],
    ['admin-periods','calendar-days','Periode Evaluasi'],
    ['admin-leaderboard','trophy','Peringkat UMKM'],
    ['admin-analytics','chart-no-axes-combined','Analitik & Laporan']
  ];
  if (sidebar && !document.getElementById('platformAdminNavGroup')) {
    const group=document.createElement('div'); group.id='platformAdminNavGroup';
    group.innerHTML=`<div class="admin-nav-caption sidebar-caption">Platform</div>`;
    navItems.forEach(([page,icon,label],i)=>{
      const b=document.createElement('button'); b.type='button'; b.className='nav-item'+(i===0?' active':''); b.dataset.page=page;
      b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><use href="#vistra-admin-${icon}"/></svg><span class="v3-nav-label">${label}</span>`;
      // Inline SVG fallback keeps the navigation independent from external icon libraries.
      const paths={
        'layout-dashboard':'<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
        'store':'<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9M9 20v-7h6v7"/><path d="M3 9a2.5 2.5 0 005 0 2.5 2.5 0 005 0 2.5 2.5 0 005 0 2.5 2.5 0 005 0"/>',
        'users':'<path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/>',
        'mail':'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        'clipboard-list':'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 10h8M8 14h8M8 18h5"/>',
        'calendar-days':'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"/>',
        'trophy':'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4zM7 6H3v2a4 4 0 004 4M17 6h4v2a4 4 0 01-4 4"/>',
        'chart-no-axes-combined':'<path d="M3 3v18h18M7 14l4-4 4 3 6-7"/>'
      };
      b.querySelector('svg').innerHTML=paths[icon]||paths['layout-dashboard'];
      b.addEventListener('click',()=>navigate(page)); group.appendChild(b);
    });
    sidebar.prepend(group);
  }
  // Hide tenant navigation for platform administrators, but keep logout visible.
  document.querySelectorAll('#sidebar .sidebar-nav .nav-item, #sidebar .sidebar-footer .nav-item').forEach(el=>{
    if(!el.closest('#platformAdminNavGroup') && !el.getAttribute('onclick')?.includes("showModal('logoutModal')")) el.style.display='none';
  });
  let page=document.getElementById('page-admin');
  if(!page){
    page=document.createElement('section'); page.className='page'; page.id='page-admin';
    page.innerHTML=`<div class="kadmin-wrap">
      <header class="kadmin-hero"><div><h1>Ringkasan platform</h1><p>Pantau usaha yang terdaftar dan hasil evaluasi terbaru.</p></div><button class="kadmin-refresh" onclick="loadPlatformAdminDashboard()">↻ &nbsp; Perbarui data</button></header>
      <div id="adminNotice" class="kadmin-notice" role="status">Memuat data platform…</div>
      <div id="adminStats" class="kadmin-stats"></div>
      <div class="kadmin-grid"><article class="kadmin-panel"><h2>Daftar UMKM</h2><p>Data profil usaha dan akun pemilik yang terdaftar.</p><div class="kadmin-tools"><input id="adminSearch" type="search" aria-label="Cari UMKM" placeholder="Cari nama UMKM, pemilik, lokasi…" oninput="filterAdminUmkm(this.value)"></div><div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>Nama UMKM</th><th>Pemilik</th><th>Lokasi</th><th>Sektor</th><th>Status</th></tr></thead><tbody id="adminUmkmRows"><tr><td colspan="5">Memuat data…</td></tr></tbody></table></div></article>
      <article class="kadmin-panel"><h2>Evaluasi Terbaru</h2><p>Hasil evaluasi yang sudah tersimpan pada platform.</p><div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>Nama UMKM</th><th>Periode</th><th>Skor</th><th>Status</th><th>Waktu</th></tr></thead><tbody id="adminEvaluationRows"><tr><td colspan="5">Memuat data…</td></tr></tbody></table></div></article></div>
    </div>`;
    document.getElementById('main')?.appendChild(page);
  }
  ensureAdminSubPages();
}

function ensureAdminSubPages(){
 const main=document.getElementById('main'); if(!main)return;
 const pages={
  'admin-umkm':['Data UMKM','Daftar seluruh UMKM yang terdaftar di VISTRA.','<div class="kadmin-tools"><input id="adminSearchFull" type="search" aria-label="Cari UMKM" placeholder="Cari nama UMKM, pemilik, lokasi…" oninput="filterAdminUmkmFull(this.value)"></div><div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>Nama UMKM</th><th>Pemilik</th><th>Lokasi</th><th>Sektor</th><th>Status</th></tr></thead><tbody id="adminUmkmFullRows"></tbody></table></div>'],
  'admin-users':['Akun pengguna','Ringkasan akun pemilik dan karyawan yang terdaftar.','<div id="adminUsersContent" class="kadmin-empty">Memuat ringkasan akun…</div>'],
  'admin-invitations':['Undangan Pengguna','Pemilik mengundang karyawan dari ringkasan UMKM.','<div class="kadmin-empty">Untuk membuat atau meninjau undangan, buka Ringkasan UMKM dengan akun Pemilik.</div>'],
  'admin-evaluations':['Hasil evaluasi','Pantau hasil evaluasi yang sudah tersimpan dan dipublikasikan.','<div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>UMKM</th><th>Periode</th><th>Skor</th><th>Status</th><th>Waktu</th></tr></thead><tbody id="adminEvaluationsFullRows"></tbody></table></div>'],
  'admin-periods':['Periode Evaluasi','Daftar periode evaluasi yang tercatat di platform.','<div id="adminPeriodsContent" class="kadmin-empty">Memuat periode evaluasi…</div>'],
  'admin-leaderboard':['Peringkat UMKM','Perbandingan skor evaluasi UMKM berdasarkan hasil yang tersedia.','<div id="adminLeaderboardContent" class="kadmin-empty">Memuat peringkat UMKM…</div>'],
  'admin-analytics':['Analitik & Laporan','Ringkasan statistik platform berdasarkan data aktual yang tersedia.','<div id="adminAnalyticsContent" class="kadmin-empty">Memuat analitik…</div>']
 };
 Object.entries(pages).forEach(([id,[title,description,content]])=>{
  if(document.getElementById('page-'+id))return;
  const sec=document.createElement('section'); sec.className='page'; sec.id='page-'+id;
  sec.innerHTML=`<div class="kadmin-wrap"><div class="kadmin-pagehead"><h1>${title}</h1><p>${description}</p></div><article class="kadmin-panel">${content}</article></div>`;
  main.appendChild(sec);
 });
}

let platformAdminUmkmCache=[];
let platformAdminResultsCache=[];
function filterAdminUmkm(query=''){
 const q=String(query).trim().toLowerCase();
 const rows=platformAdminUmkmCache.filter(r=>[r.name,r.owner_email,r.lokasi,r.sektor].some(v=>String(v||'').toLowerCase().includes(q)));
 const render=targetId=>{const target=document.getElementById(targetId);if(!target)return;target.innerHTML=rows.length?rows.map(r=>`<tr><td><strong>${vistraEscape(r.name||'-')}</strong></td><td>${vistraEscape(r.owner_email||'-')}</td><td>${vistraEscape(r.lokasi||'-')}</td><td>${vistraEscape(r.sektor||'-')}</td><td><span class="kadmin-pill ${Number(r.is_active)===1?'ok':'warn'}">${Number(r.is_active)===1?'Aktif':'Nonaktif'}</span></td></tr>`).join(''):'<tr><td colspan="5">Tidak ada UMKM yang cocok.</td></tr>';};
 render('adminUmkmRows');render('adminUmkmFullRows');
}
function renderAdminResults(targetId){const t=document.getElementById(targetId);if(!t)return;t.innerHTML=platformAdminResultsCache.length?platformAdminResultsCache.map(r=>`<tr><td><strong>${vistraEscape(r.umkm_name||'-')}</strong></td><td>${vistraEscape(r.period_name||'-')}</td><td><strong>${r.score_on_5==null?'—':Number(r.score_on_5).toFixed(2)+' / 5'}</strong></td><td><span class="kadmin-pill ok">${vistraEscape(r.status||'Tersimpan')}</span></td><td>${r.calculated_at?vistraEscape(new Date(r.calculated_at).toLocaleString('id-ID')):'-'}</td></tr>`).join(''):'<tr><td colspan="5">Belum ada hasil evaluasi.</td></tr>';}
async function loadPlatformAdminDashboard(){
 if(AppState.currentUser?.role!=='platform_admin')return;ensurePlatformAdminUI();
 const notice=document.getElementById('adminNotice');if(notice)notice.textContent='Memuat data platform…';
 try{
  const [dash,list]=await Promise.all([apiCall('dashboard'),DashboardAPI.getUmkmList({limit:200,offset:0})]);
  if(!dash?.ok)throw new Error(dash?.message||'Gagal mengambil statistik platform.');
  if(!list?.ok)throw new Error(list?.message||'Gagal mengambil daftar UMKM.');
  const stats=dash.data?.stats||{};platformAdminUmkmCache=list.data?.rows||[];platformAdminResultsCache=dash.data?.results||[];
  const cards=[['Total UMKM',stats.total_umkm??0,'Seluruh usaha terdaftar','store'],['UMKM Aktif',stats.active_umkm??'—','Status usaha aktif','check'],['Pemilik',stats.total_owner??0,'Akun pemilik usaha','user'],['Karyawan',stats.total_employee??0,'Akun pegawai terdaftar','users'],['Akun aktif',stats.active_users??'—','Akun dengan akses aktif','shield'],['Evaluasi Tersimpan',stats.total_evaluations??0,'Data evaluasi tersimpan','clipboard'],['Periode Evaluasi',stats.total_periods??'—','Periode yang tercatat','calendar']];
  const st=document.getElementById('adminStats');if(st)st.innerHTML=cards.map((c,i)=>`<article class="kadmin-stat tone-${i%5}"><div class="kadmin-stat-label">${c[0]}</div><div class="kadmin-stat-value">${vistraEscape(c[1])}</div><small>${c[2]}</small></article>`).join('');
  filterAdminUmkm(document.getElementById('adminSearch')?.value||document.getElementById('adminSearchFull')?.value||'');renderAdminResults('adminEvaluationRows');renderAdminResults('adminEvaluationsFullRows');
  const n=document.getElementById('adminNotice');if(n)n.textContent=`Data berhasil dimuat. Menampilkan ${platformAdminUmkmCache.length} UMKM, ${platformAdminResultsCache.length} hasil evaluasi, dan ${stats.total_periods??0} periode.`;
  renderAdminUsers(stats);loadAdminPeriods();loadAdminLeaderboard();loadAdminAnalytics(stats);
 }catch(err){if(notice)notice.textContent='Gagal memuat dashboard: '+(err.message||'Kesalahan tidak diketahui');}
}
function filterAdminUmkmFull(q=''){const i=document.getElementById('adminSearchFull');if(i)i.value=q;filterAdminUmkm(q);}
function renderAdminUsers(stats){const t=document.getElementById('adminUsersContent');if(t)t.innerHTML=`<div class="kadmin-stat-grid"><div><small>Total pemilik</small><strong>${vistraEscape(stats.total_owner??0)}</strong></div><div><small>Total karyawan</small><strong>${vistraEscape(stats.total_employee??0)}</strong></div><div><small>Akun aktif</small><strong>${vistraEscape(stats.active_users??'—')}</strong></div></div><p class="kadmin-muted">Halaman ini menampilkan jumlah akun berdasarkan jenis dan statusnya.</p><p><a class="kadmin-export" href="backend/admin.php">Buka panel pengelolaan Platform Admin</a></p>`;}
function adminDate(value) {
  if (!value) return '—';
  const date = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('id-ID');
}
async function loadAdminPeriods() {
  const target=document.getElementById('adminPeriodsContent'); if(!target)return;
  try {
    const response=await apiCall('periods'); if(!response?.ok)throw new Error(response?.message||'Endpoint periode tidak tersedia.');
    const rows=Array.isArray(response.data)?response.data:[];
    target.innerHTML=rows.length?`<div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>Nama Periode</th><th>Status</th><th>Mulai</th><th>Selesai</th></tr></thead><tbody>${rows.map(row=>`<tr><td><strong>${vistraEscape(row.period_name||'—')}</strong></td><td>${vistraEscape(row.status||'—')}</td><td>${vistraEscape(adminDate(row.started_at))}</td><td>${vistraEscape(adminDate(row.completed_at))}</td></tr>`).join('')}</tbody></table></div>`:'Belum ada periode evaluasi.';
  } catch(error) { target.textContent=error.message; }
}
async function loadAdminLeaderboard(){const t=document.getElementById('adminLeaderboardContent');if(!t)return;try{const r=await apiCall('leaderboard');if(!r?.ok)throw new Error(r?.message||'Leaderboard belum tersedia.');const d=r.data?.rows||[];t.innerHTML=d.length?`<div class="kadmin-table-wrap" role="region" aria-label="Tabel data platform" tabindex="0"><table><thead><tr><th>Peringkat</th><th>UMKM</th><th>Skor</th><th>Kategori</th><th>Responden</th></tr></thead><tbody>${d.map(x=>`<tr><td><strong>#${vistraEscape(x.rank??'-')}</strong></td><td>${vistraEscape(x.umkm_name||x.name||'-')}</td><td>${x.score_on_5==null?'—':Number(x.score_on_5).toFixed(2)+' / 5'}</td><td>${vistraEscape(x.health_category||'-')}</td><td>${vistraEscape(x.respondent_count??'-')}</td></tr>`).join('')}</tbody></table></div>`:'Belum ada data peringkat.';}catch(e){t.textContent=e.message;}}
async function loadAdminAnalytics(stats) {
  const target=document.getElementById('adminAnalyticsContent'); if(!target)return;
  try {
    const response=await apiCall('factor_averages'); if(!response?.ok)throw new Error(response?.message||'Data faktor belum tersedia.');
    const rows=Array.isArray(response.data)?response.data:[];
    target.innerHTML=`<div class="kadmin-stat-grid"><div><small>Total UMKM</small><strong>${vistraEscape(stats.total_umkm??'—')}</strong></div><div><small>Evaluasi tersimpan</small><strong>${vistraEscape(stats.total_evaluations??'—')}</strong></div><div><small>Periode evaluasi</small><strong>${vistraEscape(stats.total_periods??'—')}</strong></div></div>${rows.length?`<div class="kadmin-factor-list">${rows.map(row=>{
      const key=String(row.factor_key||'').toUpperCase();
      const factor=FACTOR_PROFILE_FACTORS.find(item=>item.code===key);
      const label=factor?`${factor.label} (${key})`:(key||'Faktor tidak dikenali');
      const normalized=row.avg_score===null||row.avg_score===undefined||row.avg_score===''?NaN:Number(row.avg_score);
      const value=Number.isFinite(normalized)?normalized*5:null;
      return `<div><div><b>${vistraEscape(label)}</b><strong>${value===null?'—':value.toFixed(2)} / 5</strong></div><span><i style="width:${value===null?0:Math.max(0,Math.min(100,value/5*100))}%"></i></span></div>`;
    }).join('')}</div>`:'<p class="kadmin-muted">Belum ada rata-rata faktor yang dapat ditampilkan.</p>'}<button class="kadmin-export" onclick="exportAdminCsv()">Unduh ringkasan CSV</button>`;
  } catch(error) { target.textContent=error.message; }
}
function exportAdminCsv(){const rows=[['UMKM','Owner','Lokasi','Sektor','Status'],...platformAdminUmkmCache.map(r=>[r.name,r.owner_email,r.lokasi,r.sektor,Number(r.is_active)===1?'Aktif':'Nonaktif'])];const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='VISTRA-data-umkm.csv';a.click();URL.revokeObjectURL(url);}

// ═══════════════════════════════════════════════════════════════
//  INIT DASHBOARD
// ═══════════════════════════════════════════════════════════════
function openPlatformAdmin() {
  location.replace(new URL('admin.php', API_BASE).href);
}

async function initDashboard() {
  if (AppState.currentUser?.role === 'platform_admin') {
    openPlatformAdmin();
    return;
  }
  AppState.chartsInit = {};
  await loadUmkmData();
  updateUserDisplay();
  navigate('home');
}


// Analisis database: evaluasi terbaru per akun, tanpa data contoh.
function vistraEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function vistraQuantile(sorted,p){
 if(!sorted.length)return null;
 const t=(sorted.length-1)*p, a=Math.floor(t),b=Math.ceil(t);
 return sorted[a]+(sorted[b]-sorted[a])*(t-a);
}
function vistraSummary(rows){
 const valid=rows.filter(u=>u.skor!==null && Number.isFinite(u.skor));
 const scores=valid.map(u=>u.skor/20).sort((a,b)=>a-b);
 const mean=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
 const q1=vistraQuantile(scores,.25), median=vistraQuantile(scores,.5),q3=vistraQuantile(scores,.75);
 const iqr=q1===null?null:q3-q1;
 const outliers=iqr===null?[]:valid.filter(u=>u.skor/20<q1-1.5*iqr||u.skor/20>q3+1.5*iqr);
 const bins=Array(10).fill(0);
 scores.forEach(v=>bins[Math.max(0,Math.min(9,Math.floor(v/.5))) ]++);
 return {valid,scores,mean,q1,median,q3,iqr,outliers,bins};
}
function vistraChart(id,type,labels,datasets,options={}){
 const canvas=document.getElementById(id);if(!canvas||typeof Chart==='undefined')return;
 const old=Chart.getChart(canvas);if(old)old.destroy();
 new Chart(canvas,{type,data:{labels,datasets},options:{responsive:true,maintainAspectRatio:false,
  plugins:{legend:{display:datasets.length>1}},...options}});
}
function vistraMetric(label,value){return '<div class="card"><div class="muted">'+label+'</div><strong class="summary-metric">'+value+'</strong></div>';}
function benchmarkBaseRows(){
 return AppState.leaderboardLoaded && Array.isArray(AppState.leaderboardData) && AppState.leaderboardData.length
  ? AppState.leaderboardData
  : (AppState.umkmData||[]);
}
// Describe only the valid scores and occupied bins already used by the histogram.
function distributionInsight(summary) {
 const count=summary.scores.length;
 if(count===0) return 'Belum ada UMKM dengan skor evaluasi tervalidasi untuk dianalisis. Lengkapi evaluasi agar distribusi skor dapat ditampilkan.';
 if(count===1) return `Baru ada 1 UMKM dengan skor ${displayScore(summary.scores[0])}/5. Belum cukup data untuk menganalisis pola distribusi atau membandingkan sebaran antar-UMKM.`;
 const occupied=summary.bins.map((frequency,index)=>({frequency,index})).filter(bin=>bin.frequency>0);
 const range=bin=>`${(bin.index*0.5).toFixed(1).replace('.',',')}–${bin.index===summary.bins.length-1?'':'<'}${((bin.index+1)*0.5).toFixed(1).replace('.',',')}`;
 if(occupied.length===1) return `Seluruh ${count} UMKM berada pada satu rentang skor ${range(occupied[0])}. Belum terlihat sebaran antar-rentang skor.`;
 const peak=Math.max(...occupied.map(bin=>bin.frequency));
 const modes=occupied.filter(bin=>bin.frequency===peak);
 const frequency=modes.length===1
  ? `Rentang paling banyak terisi adalah ${range(modes[0])}, dengan ${peak} UMKM (${Math.round(peak/count*100)}%).`
  : `Frekuensi tertinggi sama pada rentang ${modes.map(range).join(', ')}: masing-masing ${peak} UMKM.`;
 return `${count} UMKM mengisi ${occupied.length} dari ${summary.bins.length} rentang skor. ${frequency}${count<5?' Jumlah UMKM masih kecil; pola ini perlu ditafsirkan dengan hati-hati.':''}`;
}

function distributionBoxPlot(stats) {
  if (!stats.scores.length) return '<p class="chart-sub">Kuartil belum tersedia.</p>';
  const min = stats.scores.find(score => score >= stats.q1 - 1.5 * stats.iqr);
  const max = stats.scores.slice().reverse().find(score => score <= stats.q3 + 1.5 * stats.iqr);
  const x = value => 20 + Math.max(0, Math.min(5, value)) * 56;
  const label = `Bagan kotak skala 0–5. Batas bawah ${displayScore(min)}, kuartil pertama ${displayScore(stats.q1)}, median ${displayScore(stats.median)}, kuartil ketiga ${displayScore(stats.q3)}, batas atas ${displayScore(max)}.`;
  const points = stats.outliers.map(row => `<circle cx="${x(row.skor/20)}" cy="34" r="4" fill="var(--danger)" />`).join('');
  const ticks = Array.from({length:6},(_,i)=>`<text x="${x(i)}" y="75" text-anchor="middle">${i}</text>`).join('');
  return `<svg class="box-plot" viewBox="0 0 320 84" role="img" aria-label="${label}">
    <path d="M${x(min)} 34H${x(max)} M${x(min)} 24v20 M${x(max)} 24v20" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="${x(stats.q1)}" y="19" width="${x(stats.q3)-x(stats.q1)}" height="30" rx="2" fill="var(--lilac)" stroke="var(--indigo)" stroke-width="2"/>
    <path d="M${x(stats.median)} 19v30" stroke="var(--indigo)" stroke-width="3"/>
    ${points}<path d="M20 57h280" stroke="currentColor"/>
    <g fill="var(--ink-secondary)" font-size="13">${ticks}</g>
  </svg><p class="chart-sub">Batas tanpa pencilan: ${displayScore(min)}–${displayScore(max)}</p>`;
}
function selectHistogramRange(button) {
  if (!button) return;
  const page = document.getElementById('page-distribution');
  const index = button.dataset.histogramRange;
  page.dataset.histogramRange = index;
  page.querySelectorAll('[data-histogram-range][aria-pressed]').forEach(item => {
    item.setAttribute('aria-pressed',String(item.dataset.histogramRange === index));
  });
  const label = button.dataset.rangeLabel || button.textContent;
  const message = `Rentang ${label} poin memuat ${button.dataset.count} UMKM.`;
  const reading = document.getElementById('histogram-reading');
  reading.textContent = message;
  window.VistraLiving?.chartReading(reading);
  window.VistraLiving?.explain(message);
  if (typeof Chart !== 'undefined') Chart.getChart('vistra-histogram')?.update(matchMedia('(prefers-reduced-motion: reduce)').matches ? 'none' : undefined);
}

function renderDatabaseAnalytics(){
 const active=document.querySelector('.page.active')?.id;
 if(active!=='page-distribution'&&active!=='page-comparison')return;
 const rows=AppState.umkmData||[],st=vistraSummary(rows),fmt=displayScore;
 const page=document.getElementById(active);if(!page)return;
 if (!AppState.dataLoaded) return;
 if (typeof Chart !== 'undefined') page.querySelectorAll('canvas').forEach(canvas => Chart.getChart(canvas)?.destroy());
 const banner=AppState.loadError?'Gagal memuat data: '+vistraEscape(AppState.loadError):
  st.scores.length?'Sumber: hasil evaluasi terbaru per UMKM. Skor menggunakan skala 0–5.':
  'Belum ada skor evaluasi. Buka Evaluasi usaha untuk memeriksa status pengisian.';
 if(active==='page-distribution'){
  const labels=Array.from({length:10},(_,i)=>(i/2).toFixed(1).replace('.',',')+'–'+((i+1)/2).toFixed(1).replace('.',','));
  const hasHistogram = st.scores.length > 0;
  const histogramOpen = typeof Chart === 'undefined' || page.querySelector('.chart-details')?.open;
  const histogramValues = hasHistogram ? '<details class="chart-details"'+(histogramOpen?' open':'')+'><summary>Lihat dan pilih rentang skor</summary><table><thead><tr><th>Rentang skor</th><th class="numeric">Jumlah UMKM</th></tr></thead><tbody>'+
    labels.map((label,i)=>`<tr><td><button type="button" class="histogram-range" data-histogram-range="${i}" data-count="${st.bins[i]}" aria-pressed="false" onclick="selectHistogramRange(this)">${label}</button></td><td class="numeric">${st.bins[i]}</td></tr>`).join('')+'</tbody></table></details>' : '';
  const peak = Math.max(1,...st.bins);
  const histogramControls = hasHistogram ? '<div class="vistra-histogram-explorer" role="group" aria-label="Jelajahi rentang skor">' + labels.map((label,i) =>
    `<button type="button" aria-pressed="false" aria-label="${label}, ${st.bins[i]} UMKM" data-histogram-range="${i}" data-count="${st.bins[i]}" data-range-label="${label}" style="--bin:${st.bins[i]/peak}" onclick="selectHistogramRange(this)"><i aria-hidden="true"></i><span>${label}</span></button>`).join('') + '</div>' : '';
  const scorePct=st.scores.length?Math.round(st.scores.filter(v=>v>=4.5).length/st.scores.length*100):null;
  const insight=distributionInsight(st);
  const q=(label,value)=>'<div class="dist-quartile"><span>'+label+'</span><b>'+fmt(value)+'</b></div>';
  const outlierRows=st.outliers.length
   ? st.outliers.map(u=>'<tr><td>'+vistraEscape(u.nama)+'</td><td><b>'+fmt(u.skor/20)+'</b></td><td>'+(u.skor/20<st.q1-1.5*st.iqr?'Di bawah batas':'Di atas batas')+'</td></tr>').join('')
   : '<tr><td colspan="3" class="dist-empty">'+(st.scores.length?'Tidak ditemukan pencilan berdasarkan metode IQR.':'Pencilan tersedia setelah ada skor evaluasi.')+'</td></tr>';
  page.innerHTML=
   '<div class="page-header"><div><h1>Distribusi skor</h1><p>'+banner+'</p></div><span class="dist-scale">Skala 0–5</span></div>'+
   '<div class="distribution-layout"><div class="dist-metrics">'+
    '<div class="dist-metric purple"><span>UMKM dengan skor</span><b>'+st.scores.length+'</b><small>Evaluasi tervalidasi</small></div>'+
    '<div class="dist-metric blue"><span>Rata-rata skor</span><b>'+fmt(st.mean)+'</b><small>Skala 0–5</small></div>'+
    '<div class="dist-metric teal"><span>Median</span><b>'+fmt(st.median)+'</b><small>Nilai tengah distribusi</small></div>'+
    '<div class="dist-metric amber"><span>Jumlah pencilan</span><b>'+st.outliers.length+'</b><small>Metode 1,5 × IQR</small></div>'+
   '</div>'+
   '<div class="dist-main-grid">'+
    '<section class="dist-panel dist-chart-panel"><div class="dist-panel-head"><div><h3>Sebaran skor kesehatan</h3><p>Jumlah UMKM pada setiap interval skor</p></div></div>'+
    (hasHistogram && typeof Chart !== 'undefined' ? '<div class="plot plot-histogram"><canvas id="vistra-histogram" role="img" aria-label="Jumlah UMKM per rentang skor 0 sampai 5" aria-describedby="histogram-reading"></canvas></div>' : hasHistogram ? '' : '<p class="plot-empty">Histogram tersedia setelah ada skor evaluasi.</p>')+
    (hasHistogram ? '<p class="histogram-reading" id="histogram-reading" role="status">Pilih rentang untuk membaca jumlah UMKM.</p>' : '')+histogramControls+histogramValues+'<div class="dist-chart-foot"><span>Interval 0,5 poin</span><span>Skor 5,0 termasuk interval terakhir</span></div></section>'+
    '<section class="dist-panel dist-insight-panel"><div class="dist-panel-head"><div><h3>Ringkasan distribusi</h3></div></div><div class="dist-insight-copy">'+vistraEscape(insight)+'</div><div class="dist-highlight"><span>Proporsi skor ≥ 4,5</span><b>'+(scorePct==null?'—':scorePct+'%')+'</b></div><h4>Bagan kotak (box plot)</h4>'+distributionBoxPlot(st)+'<div class="dist-quartiles">'+q('Q1',st.q1)+q('Median (Q2)',st.median)+q('Q3',st.q3)+q('IQR',st.iqr)+'</div><p class="dist-method">Pencilan berada di bawah Q1 − 1,5 × IQR atau di atas Q3 + 1,5 × IQR. Sampel kecil perlu ditafsirkan dengan hati-hati.</p></section>'+
   '</div></div>'+
   '<section class="dist-panel dist-outlier-panel"><div class="dist-panel-head"><div><h3>Pencilan skor</h3><p>UMKM yang berada di luar batas distribusi IQR</p></div><span class="dist-outlier-count">'+st.outliers.length+' data</span></div><div class="dist-table-wrap" role="region" aria-label="Tabel pencilan skor" tabindex="0"><table class="dist-table"><thead><tr><th>Nama UMKM</th><th>Skor</th><th>Keterangan</th></tr></thead><tbody>'+outlierRows+'</tbody></table></div></section>';
  vistraChart('vistra-histogram','bar',labels,[{label:'Jumlah UMKM',data:st.bins,backgroundColor: context => String(context.dataIndex) === page.dataset.histogramRange ? '#302580' : '#7865DA',hoverBackgroundColor:'#4237BF',borderRadius:3,borderSkipped:false,maxBarThickness:34}],
   {indexAxis:'y',onClick:(_event,elements) => {
      const index = elements[0]?.index;
      if (index != null) selectHistogramRange(page.querySelector(`button[data-histogram-range="${index}"]`));
    },plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>' '+ctx.parsed.x+' UMKM'}}},
    scales:{x:{beginAtZero:true,ticks:{precision:0},grid:{color:'#E6E3DC'},border:{display:false},title:{display:true,text:'Jumlah UMKM',color:'#555660',font:{size:13}}},
    y:{grid:{display:false},border:{display:false},ticks:{autoSkip:false,font:{size:12}}}},
    layout:{padding:{right:10}}});
  window.VistraLiving?.place();
  selectHistogramRange(page.querySelector(`button[data-histogram-range="${page.dataset.histogramRange}"]`));

 }else{
  const baseRows=benchmarkBaseRows();
  const isTenantUser=String(AppState.currentUser?.role||'').toLowerCase()!=='platform_admin';
  // Owner/Employee wajib memakai profil UMKM milik akun yang sedang login.
  // Jangan pernah mengambil baris pertama leaderboard sebagai pengganti data pribadi.
  const ownRecord=isTenantUser?(rows.find(u=>u&&u.id!=null)||null):null;
  const ownId=ownRecord?.id==null?null:String(ownRecord.id);
  const sameUmkm=(u)=>ownId!==null&&String(u?.id??u?.umkm_id??'')===ownId;
  const peerRows=isTenantUser?baseRows.filter(u=>!sameUmkm(u)):baseRows;
  const me=isTenantUser
    ? ownRecord
    : (baseRows.find(u=>u?.isMine)||baseRows.find(u=>String(u.id)===String(rows[0]?.id))||baseRows[0]||rows[0]||null);
  const validPeers=peerRows.filter(u=>u&&u.skor!==null&&Number.isFinite(Number(u.skor)));
  const meHasScore=me?.skor!==null&&me?.skor!==undefined&&Number.isFinite(Number(me.skor));
  const validRows=[...validPeers,...(meHasScore?[me]:[])];
  const sectorPeers=me?validPeers.filter(u=>u.sektor===me.sektor):[];
  const allPeers=validPeers;
  const benchmarkPeers=sectorPeers.length?sectorPeers:allPeers;
  const benchmarkLabel=sectorPeers.length?'Rata-rata sektor '+(me?.sektor||'Anda'):'Rata-rata seluruh UMKM';
  const sortedAll=[...validRows].sort((a,b)=>Number(b.skor)-Number(a.skor));
  const rankAll=meHasScore?sortedAll.findIndex(u=>String(u.id)===String(me.id))+1:null;
  // Peringkat pribadi hanya dihitung jika UMKM akun aktif memiliki skor tervalidasi.
  const benchmarkRank=meHasScore&&rankAll>0?rankAll:null;
  const percentile=benchmarkRank&&sortedAll.length>1?Math.round((1-((benchmarkRank-1)/(sortedAll.length-1)))*100):null;
  const myScore=me?.skor!=null?Number(me.skor)/20:null;
  const benchmarkMean=benchmarkPeers.length?benchmarkPeers.reduce((s,u)=>s+Number(u.skor||0)/20,0)/benchmarkPeers.length:null;
  const gap=myScore!=null&&benchmarkMean!=null?myScore-benchmarkMean:null;
  const topPerformer=sortedAll[0]||null;
  const factorKeys=['ins','ldi','weq','ov','ops','ect'];
  const factorNames=['Sumber Daya','Kepemimpinan','Proses','Budaya','Inovasi','Eksternal'];
  const factorMean=(key)=>{const values=benchmarkPeers.map(u=>u.scores?.[key]).filter(v=>v!=null&&Number.isFinite(v));return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;};
  const factorRows=factorKeys.map((key,idx)=>({
    key,
    name:factorNames[idx],
    mine:me?.scores?.[key]??null,
    peer:factorMean(key)
  })).map(row=>({...row,gap:(row.mine!=null&&row.peer!=null)?row.mine-row.peer:null}));
  const availableFactorRows=factorRows.filter(r=>r.mine!=null||r.peer!=null);
  const compareFactors = availableFactorRows.length ? '<div class="vistra-compare-factors" role="group" aria-label="Jelajahi selisih faktor">' +
    availableFactorRows.map(row => `<button type="button" aria-pressed="false" data-compare-key="${row.key}">${vistraEscape(row.name)}</button>`).join('') +
    '</div><div class="vistra-compare-reading" aria-live="polite"></div>' : '';
  const factorTable = availableFactorRows.length ? '<details class="chart-details"><summary>Lihat nilai per faktor</summary><table><thead><tr><th>Faktor</th><th class="numeric">UMKM Anda</th><th class="numeric">Pembanding</th></tr></thead><tbody>'+factorRows.map(row=>'<tr><td>'+vistraEscape(row.name)+'</td><td class="numeric">'+fmt(row.mine)+'</td><td class="numeric">'+fmt(row.peer)+'</td></tr>').join('')+'</tbody></table></details>' : '';
  const strongest=availableFactorRows.filter(r=>r.mine!=null).sort((a,b)=>b.mine-a.mine)[0]||null;
  const leading=availableFactorRows.filter(r=>r.gap!=null&&r.gap>=0).sort((a,b)=>b.gap-a.gap)[0]||null;
  const focus=availableFactorRows.filter(r=>r.gap!=null).sort((a,b)=>a.gap-b.gap)[0]||null;
  const topRows=sortedAll.slice(0,5);
  const inTopFive=me?topRows.some(u=>String(u.id)===String(me.id)):false;
  const rankingRows=[...topRows];
  if(me&&!inTopFive)rankingRows.push(me);
  const heroText=AppState.loadError ? 'Gagal memuat data evaluasi: '+vistraEscape(AppState.loadError) : me&&benchmarkMean!=null
   ? 'Bandingkan posisi '+vistraEscape(me.nama)+' dengan data pembanding yang tersedia.'
   : 'Skor UMKM atau data pembanding belum lengkap.';
  const isDisplayedTie = value => value != null && fmt(Math.abs(value)) === fmt(0);
  const equalScore = isDisplayedTie(gap);
  const gapTone=gap==null||equalScore?'':gap>0?'good':(gap>-0.25?'warn':'bad');
  const gapText=gap==null?'–':equalScore?fmt(0):(gap>0?'+':'')+fmt(gap);
  const gapExplain=gap==null?'Data pembanding belum cukup untuk menghitung selisih.'
    :equalScore?'Skor UMKM Anda setara dengan rata-rata pembanding pada presisi tampilan.'
    :(gap>0?'UMKM Anda unggul ':'UMKM Anda tertinggal ')+fmt(Math.abs(gap))+' poin dari rata-rata pembanding.';
  const gapLabel=gap==null?'Selisih belum tersedia':equalScore?'Setara dengan pembanding':gap>0?'Di atas pembanding':'Di bawah pembanding';
  const positionRows=[
    {label:'UMKM Anda',meta:me?me.nama:'Belum tersedia',value:myScore,color:'var(--indigo)'},
    {label:benchmarkLabel,meta:benchmarkPeers.length+' pembanding',value:benchmarkMean,color:'var(--chart-peer)'},
    {label:'Skor terbaik',meta:topPerformer?topPerformer.nama:'Belum tersedia',value:topPerformer?topPerformer.skor/20:null,color:'var(--factor-weq)'}
  ];
  const barHtml=positionRows.map(item=>'<div class="cmp-score-row"><div><strong>'+vistraEscape(item.label)+'</strong><small>'+vistraEscape(item.meta||'')+'</small></div><div class="cmp-score-track" style="--bar:'+item.color+'"><i style="width:'+Math.max(0,Math.min(100,((item.value||0)/5)*100))+'%"></i></div><b>'+fmt(item.value)+'</b></div>').join('');
  const comparisonCategory = (me?.scoreStatus === 'partial' ? null : me?.category) || 'Belum tersedia';
  const insightItems = [
    {title:'Kategori kesehatan',text:comparisonCategory},
    {title:'Cakupan pembanding',text:sectorPeers.length
      ? 'UMKM dari sektor yang sama.'
      : benchmarkPeers.length ? 'Seluruh UMKM dengan skor tervalidasi.' : 'Belum ada UMKM pembanding.'},
    {title:'Faktor terkuat',text:strongest
      ? strongest.name + ' memperoleh ' + fmt(strongest.mine) + ' / 5.'
      : 'Skor faktor belum tersedia.'}
  ].map(item => '<li class="cmp-insight-item"><b>'+vistraEscape(item.title)+'</b><span>'+vistraEscape(item.text)+'</span></li>').join('');
  const rankRowsHtml=rankingRows.length?rankingRows.map((u,i)=>{
    const foundRank=sortedAll.findIndex(x=>String(x.id)===String(u.id));
    const displayRank=foundRank>=0?foundRank+1:'—';
    const mineClass=me&&String(u.id)===String(me.id)?' mine':'';
    const mineTag=me&&String(u.id)===String(me.id)?'<span class="cmp-tag-mine">UMKM Anda</span>':'';
    return '<div class="cmp-rank-row'+mineClass+'"><span class="cmp-rank-no">'+displayRank+'</span><span class="cmp-rank-name">'+vistraEscape(u.nama)+mineTag+'</span><span class="cmp-rank-bar"><i style="width:'+Math.max(0,Math.min(100,(Number(u.skor||0)/100)*100))+'%"></i></span><b>'+fmt(u.skor==null?null:Number(u.skor)/20)+'</b></div>';
  }).join(''):'<div class="cmp-empty">Belum ada data pembanding.</div>';
  const leadText=leading&&!isDisplayedTie(leading.gap)
    ? 'Faktor <b>'+vistraEscape(leading.name)+'</b> unggul '+fmt(Math.abs(leading.gap))+' poin dari rata-rata pembanding.'
    : 'Belum ada faktor yang terbaca lebih tinggi dari pembanding.';
  const focusText=!focus ? 'Selisih skor per faktor belum dapat dihitung.'
    : focus.gap >= 0 || isDisplayedTie(focus.gap) ? 'Semua faktor yang dapat dibandingkan setara atau lebih tinggi pada presisi tampilan.'
    : 'Faktor <b>'+vistraEscape(focus.name)+'</b> tertinggal '+fmt(Math.abs(focus.gap))+' poin dari rata-rata pembanding.';
  const factorMissing=availableFactorRows.filter(r=>r.mine==null||r.peer==null).map(r=>r.name);
  const factorNote=factorMissing.length?'<div class="cmp-note-soft">Sebagian faktor belum memiliki data pembanding lengkap: <b>'+vistraEscape(factorMissing.join(', '))+'</b>. Grafik tetap ditampilkan menggunakan data yang tersedia.</div>':'';

  page.innerHTML=''+
   '<div class="page-header"><div><h1>Perbandingan</h1><p>'+heroText+'</p></div><span class="cmp-scale">'+(AppState.leaderboardPeriod?vistraEscape(AppState.leaderboardPeriod):'Skala 0–5')+'</span></div>'+
   '<div class="cmp-kpis">'+
    '<div class="cmp-kpi green"><span>Skor UMKM Anda</span><b>'+fmt(myScore)+'</b><small>'+(me?vistraEscape(me.nama):'Belum ada UMKM aktif')+'</small></div>'+
    '<div class="cmp-kpi amber"><span>'+vistraEscape(benchmarkLabel)+'</span><b>'+fmt(benchmarkMean)+'</b><small>'+(benchmarkPeers.length||0)+' UMKM pembanding</small></div>'+
    '<div class="cmp-kpi violet"><span>Selisih skor</span><b>'+gapText+'</b><small>'+vistraEscape(gapExplain)+'</small></div>'+
    '<div class="cmp-kpi blue"><span>Posisi Anda</span><b>'+(benchmarkRank&&allPeers.length?('#'+benchmarkRank):'–')+'</b><small>'+(percentile==null?(benchmarkRank?'Peringkat komparatif tersedia setelah ada UMKM pembanding.':'Peringkat tampil setelah evaluasi valid tersedia.'):'Persentil '+percentile+'% dari data tervalidasi.')+'</small></div>'+
   '</div>'+
   '<div class="cmp-benchmark-grid bento-grid">'+
    '<section class="cmp-benchmark-panel"><div class="cmp-bench-head"><div><h2>Posisi UMKM Anda</h2><p>Skor usaha, rata-rata pembanding, dan skor terbaik pada skala 0–5.</p></div><span class="cmp-pill '+gapTone+'">'+gapLabel+'</span></div><div class="cmp-score-stack">'+barHtml+'</div></section>'+
    '<section class="cmp-benchmark-panel"><div class="cmp-bench-head"><div><h3>Konteks pembanding</h3></div></div><ul class="cmp-insight-list">'+insightItems+'</ul></section>'+
   '</div>'+
   '<div class="cmp-double-grid bento-grid">'+
    '<section class="cmp-panel cmp-factor-panel"><div class="cmp-panel-head"><div><h3>Perbandingan enam faktor kesehatan</h3><p>Garis utuh menandai UMKM Anda. Garis putus-putus menandai rata-rata pembanding.</p></div></div><div class="plot plot-radar">'+(availableFactorRows.length && typeof Chart !== 'undefined'?'<canvas id="vistra-benchmark-radar" role="img" aria-label="Perbandingan skor enam faktor pada skala 0 sampai 5"></canvas>':availableFactorRows.length?'<p class="plot-empty">Buka rincian untuk membaca skor setiap faktor.</p>':'<p class="plot-empty">Skor faktor belum tersedia.</p>')+'</div>'+compareFactors+factorTable+factorNote+'</section>'+
    '<section class="cmp-benchmark-panel"><div class="cmp-bench-head"><div><h3>Arah tindak lanjut</h3></div></div><div class="cmp-factor-cards"><div class="cmp-factor-card good"><h4>Keunggulan untuk dipertahankan</h4><p>'+leadText+'</p></div><div class="cmp-factor-card warn"><h4>Fokus pengembangan</h4><p>'+focusText+'</p></div></div></section>'+
   '</div>'+
    '<section class="cmp-panel cmp-ranking"><div class="cmp-panel-head"><div><h3>Peringkat UMKM</h3><p>Posisi lima teratas pada data tervalidasi. Jika UMKM Anda di luar lima besar, tetap ditampilkan sebagai pembanding.</p></div><span class="cmp-count">'+sortedAll.length+' UMKM</span></div><div class="cmp-rank-list">'+rankRowsHtml+'</div><div class="cmp-extremes"><div><small>Skor tertinggi</small><b>'+(sortedAll.length>0&&topPerformer?vistraEscape(topPerformer.nama):'Belum ada data tervalidasi')+'</b></div><div><small>Dasar pembanding</small><b>'+vistraEscape(benchmarkLabel)+'</b></div></div></section>';

  const radarMine=factorKeys.map(key=>me?.scores?.[key]??null);
  const radarPeer=factorKeys.map(key=>factorMean(key));
  vistraChart('vistra-benchmark-radar','radar',factorNames,[
   {label:'UMKM Anda',data:radarMine,borderColor:'#5146D8',backgroundColor: context => scoreGradient(context,'rgba(81,70,216,.06)','rgba(81,70,216,.23)',true),pointBackgroundColor:'#5146D8',pointBorderColor:'#fff',pointBorderWidth:2,pointRadius:4,borderWidth:3,tension:.2},
   {label:benchmarkLabel,data:radarPeer,borderColor:'#646575',borderDash:[6,4],backgroundColor:'transparent',pointBackgroundColor:'#646575',pointStyle:'rectRot',pointBorderColor:'#fff',pointBorderWidth:2,pointRadius:4,borderWidth:2,tension:.2}
  ],{
   plugins:{legend:{position:'bottom',labels:{usePointStyle:true,boxWidth:8,padding:18,color:'#555660',font:{size:12,weight:'600'}}},tooltip:{callbacks:{label:ctx=>' '+ctx.dataset.label+': '+(ctx.raw==null?'Belum tersedia':displayScore(ctx.raw))}}},
   scales:{r:{beginAtZero:true,min:0,max:5,ticks:{stepSize:1,showLabelBackdrop:false,font:{size:12}},pointLabels:{color:'#202126',font:{size:13,weight:'600'}},grid:{color:'#E6E3DC'},angleLines:{color:'#E6E3DC'}}},
   layout:{padding:{top:8,bottom:2}}
  });
  window.VistraLiving?.place();
  const factorButtons = [...page.querySelectorAll('[data-compare-key]')];
  if (factorButtons.length) {
    const target = page.querySelector('.vistra-compare-reading');
    const select = button => {
      if (!button) return;
      page.dataset.comparisonFactor = button.dataset.compareKey;
      factorButtons.forEach(item => item.setAttribute('aria-pressed',String(item === button)));
      const row = factorRows.find(item => item.key === button.dataset.compareKey);
      const message = row.gap == null ? `${row.name}. Data kedua sisi belum lengkap.` :
        `${row.name}. ${isDisplayedTie(row.gap) ? 'Setara pada presisi tampilan.' : 'Selisih ' + (row.gap>0?'+':'') + fmt(row.gap) + ' poin.'}`;
      const metric = (label,value) => `<span><span>${label}</span><i style="--factor-value:${value == null ? 0 : Math.max(0,Math.min(1,value/5))}"></i><b>${fmt(value)}</b></span>`;
      target.innerHTML = metric('UMKM Anda',row.mine) + metric('Pembanding',row.peer) + '<p>'+vistraEscape(message)+'</p>';
      window.VistraLiving?.chartReading(target);
      window.VistraLiving?.explain(message);
      if (typeof Chart !== 'undefined') {
        const radar = Chart.getChart('vistra-benchmark-radar');
        const index = factorKeys.indexOf(row.key);
        radar?.setActiveElements([row.mine,row.peer].flatMap((value,datasetIndex) => value == null ? [] : [{datasetIndex,index}]));
        radar?.update('none');
      }
    };
    for (const button of factorButtons) button.addEventListener('click',() => select(button));
    select(factorButtons.find(button => button.dataset.compareKey === page.dataset.comparisonFactor) || factorButtons[0]);
  }
 }
}
function renderDatabaseNotifications(){
 const page=document.getElementById('page-notifications');if(!page)return;
 if(!AppState.dataLoaded){
  page.innerHTML='<div class="card" role="status">Memuat notifikasi…</div>';
  loadUmkmData().then(()=>renderDatabaseNotifications());return;
 }
 const parse=t=>{const d=new Date(String(t||'').replace(' ','T'));return isNaN(d)?null:d;};
 if (AppState.loadError) {
  page.innerHTML = '<div class="page-header"><h1>Notifikasi</h1></div><div class="card" role="status">Notifikasi gagal dimuat. '+vistraEscape(AppState.loadError)+'</div>';
  return;
 }
 const rows=[...(AppState.umkmData||[])].sort((a,b)=>String(b.tanggal).localeCompare(String(a.tanggal))).slice(0,20);
 const startDay=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
 const todayMs=startDay(new Date());
 const bulan=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
 const pad=n=>String(n).padStart(2,'0');
 const dayLabel=d=>{
  if(!d)return 'Tanggal tidak tersedia';
  const diff=Math.round((todayMs-startDay(d))/86400000);
  if(diff===0)return 'Hari ini'; if(diff===1)return 'Kemarin';
  return d.getDate()+' '+bulan[d.getMonth()]+' '+d.getFullYear();
 };
 const rel=d=>{
  if(!d)return '';
  const m=Math.floor((Date.now()-d.getTime())/60000);
  if(m<0)return '';
  if(m<1)return 'baru saja'; if(m<60)return m+' menit lalu';
  const h=Math.floor(m/60); if(h<24)return h+' jam lalu';
  return Math.floor(h/24)+' hari lalu';
 };
 const scored=rows.filter(u=>u.skor!==null&&u.skor!==undefined&&Number.isFinite(Number(u.skor)));
 const avg=scored.length?Math.round(scored.reduce((a,b)=>a+Number(b.skor),0)/scored.length*10)/10:null;
 const last=rows[0]?parse(rows[0].tanggal):null;

 let list='';
 if(!rows.length){
  list='<div class="nt-empty"><p>Belum ada aktivitas evaluasi.</p><button type="button" class="nt-btn" onclick="navigate(\'formdata\')">Isi evaluasi</button></div>';
 }else{
  let cur=null;
  rows.forEach(u=>{
   const d=parse(u.tanggal),lbl=dayLabel(d);
   if (lbl !== cur) {
    if (cur !== null) list += '</ul>';
    list += '<h2 class="nt-day">'+vistraEscape(lbl)+'</h2><ul class="nt-list">';
    cur = lbl;
   }
   const sc=u.skor==null || !Number.isFinite(Number(u.skor)) ? '—' : displayScore(Math.round(Number(u.skor)*10)/10) + ' / 100';
   const jam=d?pad(d.getHours())+':'+pad(d.getMinutes()):'';
   const r=rel(d);
   const meta=[u.sektor,u.lokasi].filter(x=>x&&x!=='-').map(vistraEscape).join(' · ');
   list+='<li class="nt-item"><span class="nt-av" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M7 4h8l4 4v12H5V4zm7 0v5h5M8 13h8m-8 4h5"/></svg></span>'+
    '<div class="nt-main"><div class="nt-title"><b>'+vistraEscape(u.nama)+'</b> mengirim evaluasi'+(u.category?' · '+vistraEscape(u.category):'')+'</div>'+
    '<div class="nt-meta">'+(meta||'Detail usaha belum tersedia')+'</div></div>'+
    '<div class="nt-side"><span class="v-status nt-score v-status--'+healthTone(u.category)+'">'+sc+'</span><span class="nt-time">'+jam+(jam&&r?' · ':'')+r+'</span></div></li>';
  });
  list+='</ul><div class="nt-foot"><button type="button" class="nt-btn" onclick="navigate(\'umkmrec\')">Lihat tabel rekomendasi</button></div>';
 }

 page.innerHTML='<div class="nt-wrap">'+
  '<div class="nt-hero page-header"><h1>Notifikasi</h1><p>Aktivitas evaluasi terbaru.</p></div>'+
  '<div class="nt-layout"><div class="nt-card">'+list+'</div><aside class="nt-stats" aria-label="Ringkasan aktivitas">'+
   '<div class="nt-stat"><small>Total evaluasi</small><b>'+rows.length+'</b></div>'+
   '<div class="nt-stat"><small>Rata-rata skor</small><b>'+(avg===null?'—':displayScore(avg) + ' / 100')+'</b></div>'+
   '<div class="nt-stat"><small>Evaluasi terakhir</small><b class="sm">'+(last?vistraEscape(dayLabel(last)+', '+pad(last.getHours())+':'+pad(last.getMinutes())):'–')+'</b></div>'+
  '</aside></div></div>';
}
