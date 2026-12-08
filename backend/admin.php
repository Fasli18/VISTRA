<?php
/**
 * KoyoUMKM - Platform Admin Dashboard
 * File terpisah dari halaman Owner dan Pegawai.
 * Letakkan satu folder dengan api.php.
 */
declare(strict_types=1);
?><!doctype html>
<html lang="id">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VISTRA | Platform Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&amp;family=Plus+Jakarta+Sans:wght@400;500;600;700;800&amp;display=swap" rel="stylesheet">
<link rel="stylesheet" href="../css/main.css?v=atlas-2">
<link rel="stylesheet" href="../css/vistra-studio.css?v=observatorium-1">
<style>
.hidden { display:none !important; }
.login-wrap { display:grid; min-height:100dvh; align-items:center; gap:clamp(24px,5vw,80px); padding:clamp(20px,5vw,72px); }
.login-brand { position:relative; isolation:isolate; display:grid; align-content:space-between; gap:clamp(32px,8vw,100px); padding:clamp(20px,4vw,60px); border-radius:4px 56px 12px 12px; background:var(--lilac); color:var(--ink); overflow:hidden; }
.admin-login-mark { position:absolute; inset:20% 0 auto; width:100%; z-index:-1; color:#B6A9EE; }
.brand-logo,.logo { display:flex; align-items:center; gap:10px; font-size:1.15rem; font-weight:800; letter-spacing:.06em; }
.brand-mark { background:var(--indigo); color:var(--surface); }
.brand-copy h2 { font-family:var(--display-face); font-size:clamp(2rem,1.4rem + 2vw,4.4rem); letter-spacing:-.055em; line-height:1.06; max-width:12ch; }
.brand-copy p,.login-brand footer { color:var(--ink-secondary); }
.login-card { width:min(100%,520px); margin-inline:auto; padding:clamp(16px,3.2vw,42px); background:var(--surface); border:1px solid var(--line); border-radius:12px; }
.login-card .sub { margin-top:10px; color:var(--ink-secondary); }
.field { display:grid; gap:5px; margin-block:18px; }
.field label { font-size:var(--small); font-weight:700; }
.btn,.soft-btn,.hamb,.logout { min-height:44px; padding:8px 14px; border-radius:8px; font-weight:700; }
.btn { background:var(--indigo); color:var(--on-indigo); }
.btn:hover { background:var(--indigo-hover); }
.btn.full { width:100%; }
.notice,.error { padding:12px; border-radius:8px; background:var(--danger-bg); color:var(--danger); }
.notice { margin-top:12px; }

.app { min-height:100dvh; }
.sidebar { position:fixed; z-index:8; inset:0 auto 0 0; display:flex; flex-direction:column; width:min(254px,calc(100vw - 24px)); padding:16px; background:#FAF9FD; color:var(--ink); border-inline-end:1px solid var(--line); }
.sidebar :focus-visible { outline-color:var(--indigo); }
.logo { margin-bottom:12px; padding-bottom:14px; border-bottom:1px solid var(--sidebar-edge); }
.logo small { display:block; margin-top:4px; font-weight:500; color:var(--ink-secondary); letter-spacing:normal; }
.nav-scroll { flex:1; min-height:0; overflow:auto; scrollbar-width:thin; }
.nav-label { padding:12px 8px 4px; color:var(--ink-secondary); font-size:var(--caption); font-weight:700; }
.nav { display:grid; gap:4px; }
.nav button { min-height:44px; padding:6px 8px; display:flex; align-items:center; gap:10px; border-radius:6px 12px 6px 12px; color:var(--ink-secondary); text-align:start; font-size:var(--small); }
.nav button:hover,.logout:hover { background:var(--hover); color:var(--ink); }
.nav button.active { background:var(--lilac); color:var(--on-lilac); font-weight:800; box-shadow:inset 3px 0 var(--indigo); }
.nav .ico { width:22px; flex:none; text-align:center; }
.sidebar-bottom { margin-top:8px; border-top:1px solid var(--sidebar-edge); }
.logout { width:100%; color:var(--ink); text-align:start; }
.main { min-width:0; margin-inline-start:254px; }
.topbar { position:sticky; z-index:4; top:0; display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:space-between; padding:8px var(--gutter); border-bottom:1px solid var(--line); background:var(--surface); }
.top-left,.top-right { display:flex; align-items:center; gap:8px; min-width:0; }
.top-left { flex:0 1 340px; }
.top-right { font-size:var(--small); }
.admin-name { overflow-wrap:anywhere; }
.avatar { display:grid; place-items:center; width:36px; height:36px; flex:none; border-radius:9px; background:var(--lilac); color:var(--on-lilac); font-weight:800; }
.hamb,.admin-menu-close,.mobile-overlay { display:none; }
.content { width:min(100%,1480px); margin:auto; padding:clamp(18px,3vw,42px) var(--gutter); }
.page-head { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:14px; margin-bottom:24px; padding-bottom:16px; border-bottom:2px solid var(--indigo); }
.page-desc,.panel-sub { color:var(--ink-secondary); }
.soft-btn,.hamb { border:1px solid var(--control-line); background:var(--surface); color:var(--ink); }
.soft-btn:hover,.hamb:hover { background:var(--hover); }
.stats,.metric-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr)); gap:1px; padding:1px; border-radius:12px; overflow:clip; background:var(--line); }
.stats { display:flex; flex-wrap:wrap; }
.stat { flex:1 1 135px; }
.stat,.metric-box { min-width:0; padding:14px; background:var(--surface); }
.stat:first-child { background:var(--lilac); color:var(--on-lilac); }
.stat-top { display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:var(--small); font-weight:700; }
.stat-icon { color:var(--on-lilac); }
.stat strong,.metric-box b { display:block; font-size:clamp(1.45rem,1rem + 1.4vw,2.55rem); font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.stat small,.metric-box :is(span,small),.module-note { color:var(--ink-secondary); }
.stat small { display:block; max-width:24ch; }
.grid-two { display:grid; grid-template-columns:minmax(0,1.55fr) minmax(0,1fr); align-items:start; gap:16px; margin-top:16px; }
.panel { min-width:0; padding:var(--panel-padding); border:1px solid var(--line); border-radius:12px; background:var(--surface); margin-bottom:16px; }
.grid-two > .panel:first-child { border-radius:4px 28px 12px 12px; }
.grid-two > .panel:nth-child(2) { background:var(--lilac); }
.panel-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px; }
.panel-sub { font-size:var(--small); }
.chart { display:grid; gap:8px; }
.result-reading { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:5px 12px; align-items:baseline; padding:8px 0; border-block-start:1px solid var(--line); }
.result-reading strong { overflow-wrap:anywhere; font-size:var(--small); }
.result-reading b { white-space:nowrap; font-variant-numeric:tabular-nums; }
.result-reading .track { height:6px; }
.factor-list,.activity-list { display:grid; gap:12px; }
.factor-row { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:5px; font-size:var(--small); }
.track,.bar-mini { grid-column:1/-1; display:block; height:8px; border-radius:4px; overflow:hidden; background:var(--surface-muted); }
:is(.track,.bar-mini) i { display:block; height:100%; background:var(--indigo); }
.table-panel { margin-top:16px; }
.table-wrap { overflow-x:auto; }
.table-wrap table { min-width:540px; }
.table-wrap th { background:var(--sidebar-surface); color:var(--sidebar-text); }
tbody tr:hover { background:var(--surface-violet); }
.pill { display:inline-block; border-radius:6px; padding:4px 8px; background:var(--success-bg); color:var(--success); font-size:var(--caption); font-weight:700; }
.pill.warn { background:var(--warning-bg); color:var(--warning); }
.pill.muted { background:var(--neutral-bg); color:var(--neutral); }
.empty,.loading { padding:14px; color:var(--ink-secondary); }
.rank { color:var(--on-lilac); font-weight:800; }
.section { display:none; }
.section.active { display:block; }
#toast.toast { display:block; inset:auto 16px 16px auto; border-color:var(--sidebar-edge); background:var(--sidebar-surface); color:var(--sidebar-text); }
.activity-item,.attention-item { display:flex; align-items:flex-start; gap:12px; padding:14px; border-bottom:1px solid var(--line); overflow-wrap:anywhere; }
.attention-item { flex-wrap:wrap; justify-content:space-between; }
.activity-dot { display:grid; place-items:center; width:34px; height:34px; flex:none; background:var(--lilac); color:var(--on-lilac); border-radius:8px; }
.activity-item small,.attention-item small { display:block; color:var(--ink-secondary); }
.module-note { padding:12px; margin-bottom:12px; background:var(--surface-violet); border-radius:8px; }
@media (min-width:800px) {
  .login-wrap { grid-template-columns:minmax(0,1.15fr) minmax(0,1fr); }
  .login-card { grid-area:1/2; }
  .login-brand { grid-area:1/1; min-height:min(620px,75dvh); align-self:stretch; }
}
@media (max-width:910px) {
  .grid-two { grid-template-columns:minmax(0,1fr); }
}
@media (max-width:760px) {
  .main { margin:0; }
  .top-left { flex:1 1 160px; }
  .top-right > :not(.avatar) { display:none; }
  .sidebar:not(.open) { visibility:hidden; translate:-100% 0; }
  .sidebar { transition:translate 180ms ease-out,visibility 180ms ease-out; }
  .hamb { display:block; }
  .admin-menu-close { display:inline-grid; place-items:center; min-width:44px; min-height:44px; margin-left:auto; }
  .mobile-overlay.show { display:block; position:fixed; z-index:6; inset:0; background:var(--scrim); }
  .login-brand { gap:18px; }
  .stat { flex-basis:calc(46% - 1px); }
  .stat:first-child { flex-basis:100%; }
}
@media (prefers-reduced-motion:no-preference) {
  .section.active .page-head { animation:admin-section-arrival 270ms var(--ease-settle) both; }
  .result-reading .track i { transform-origin:left; animation:admin-draw 520ms calc(var(--row,0) * 40ms) var(--ease-settle) both; }
  .mobile-overlay.show { animation:scrim-arrival 210ms ease-out; }
}
@keyframes admin-draw { from { transform:scaleX(0); } }
@keyframes admin-section-arrival { from { clip-path:inset(0 0 0 10px); transform:translateX(-10px); } }
@media (prefers-reduced-motion:reduce) {
  .sidebar { transition:none; }
}
.admin-manage-grid{display:grid;grid-template-columns:minmax(0,2.1fr) minmax(215px,1fr);gap:16px;align-items:stretch;margin-bottom:16px}
.admin-manage-grid > .panel{margin:0}
.admin-filter-panel{border-radius:5px 24px 12px 12px}
.admin-reset-panel{background:var(--lilac);border-radius:24px 5px 12px 12px;display:flex;flex-direction:column;align-items:flex-start;gap:12px}
.admin-reset-panel p,.admin-dialog-copy{line-height:1.55;color:var(--ink-secondary)}
.admin-filter{display:grid;grid-template-columns:minmax(140px,2fr) minmax(110px,1fr) minmax(110px,1fr) auto;gap:10px;align-items:end}
.admin-filter .field{margin:0;min-width:0}
.admin-filter :is(input,select),.admin-dialog input{display:block;width:100%;min-height:44px;color:var(--ink);background:var(--surface);border:1px solid var(--control-line);border-radius:8px;padding:8px 10px}
.admin-pager{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:12px}
.admin-pager button:disabled{opacity:.55;cursor:default}
.admin-action{border:1px solid var(--control-line);border-radius:8px;background:var(--surface);padding:8px 12px;min-height:38px;color:var(--ink)}
.admin-risk{color:#971F3B;border-color:#BC6275}
.admin-risk:hover{color:#711128;background:#FFF1F4}
.admin-risk-solid{background:#971F3B;color:white;border-color:#971F3B}
.admin-risk-solid:hover{background:#711128;color:white}
.admin-dialog{width:min(560px,calc(100% - 28px));max-height:calc(100dvh - 28px);padding:0;border:1px solid var(--control-line);border-radius:8px 30px 14px 14px;background:var(--surface);color:var(--ink);overflow:auto}
.admin-dialog::backdrop{background:rgba(32,33,38,.56)}
.admin-dialog form{margin:0}
.admin-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:20px 24px;background:var(--lilac)}
.admin-dialog-head h2{margin:0;font-family:var(--display-face);font-size:clamp(21px,4vw,30px);line-height:1.1}
.admin-dialog-body{padding:20px 24px}
.admin-dialog-body dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0 0 16px}
.admin-dialog-body dl div{padding:10px;border:1px solid var(--line);border-radius:8px;min-width:0;background:var(--surface)}
.admin-dialog-body dt{color:var(--ink-secondary);font-size:var(--small)}
.admin-dialog-body dd{margin:4px 0 0;font-weight:700;overflow-wrap:anywhere}
.admin-dialog-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:16px}
.admin-dialog-copy+.admin-dialog-copy{margin-top:10px}
.admin-dialog-copy strong{overflow-wrap:anywhere}
.admin-dialog-body .notice{margin-top:12px}
@media(max-width:1050px){.admin-filter{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:700px){.admin-manage-grid{grid-template-columns:1fr}.admin-dialog-head,.admin-dialog-body{padding:16px}.admin-filter-panel{border-radius:5px 18px 12px 12px}}
</style>
</head>
<body>
<main id="loginView" class="login-wrap">
 <section class="login-card" aria-labelledby="admin-login-title">
  <h1 id="admin-login-title">Masuk sebagai administrator</h1>
  <p class="sub">Gunakan akun Platform Admin VISTRA untuk membuka ruang kerja.</p>
  <form id="loginForm">
   <div class="field"><label for="email">Email administrator</label><input id="email" type="email" autocomplete="username" required placeholder="nama@usaha.com"></div>
   <div class="field"><label for="password">Kata sandi</label><input id="password" type="password" autocomplete="current-password" required></div>
   <button type="submit" class="btn full" id="loginBtn">Masuk ke ruang admin</button>
   <div id="loginError" class="notice hidden" role="alert"></div>
  </form>
 </section>
 <aside class="login-brand" aria-labelledby="admin-context-title">
  <svg class="admin-login-mark" viewBox="0 0 460 190" aria-hidden="true"><path d="M-24 67H95c85 0 84-52 164-52h217m-500 74H95c85 0 84-52 164-52h217m-500 74H95c85 0 84-52 164-52h217m-500 74H95c85 0 84-52 164-52h217m-500 74H95c85 0 84-52 164-52h217m-500 74H95c85 0 84-52 164-52h217" fill="none" stroke="currentColor" stroke-width="12"/></svg>
  <div class="brand-logo"><span class="brand-mark" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 32 32"><path d="M3 7h6l7 14L23 7h6L18 28h-4z" fill="currentColor"/><path d="M12 7h8l-4 8z" fill="currentColor" opacity=".48"/></svg></span>VISTRA</div>
  <div class="brand-copy"><h2 id="admin-context-title">Ruang kendali platform</h2><p>Pantau data UMKM, periode, dan hasil evaluasi.</p></div>
  <footer>© <?= date('Y') ?> VISTRA · Visi dan Strategi</footer>
 </aside>
</main>
<div id="appView" class="app hidden">
 <div class="mobile-overlay" id="overlay" onclick="toggleMenu(false)"></div>
 <aside class="sidebar" id="sidebar" aria-label="Menu administrator"><div class="logo"><span class="brand-mark" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 32 32"><path d="M3 7h6l7 14L23 7h6L18 28h-4z" fill="currentColor"/><path d="M12 7h8l-4 8z" fill="currentColor" opacity=".48"/></svg></span><span>VISTRA<small>Platform Admin</small></span><button type="button" class="admin-menu-close" id="adminMenuClose" aria-label="Tutup navigasi" onclick="toggleMenu(false)">×</button></div><div class="nav-scroll">
 <div class="nav-label">Ringkasan</div><nav class="nav">
 <button class="active" aria-current="page" data-page="overview"><span class="ico" aria-hidden="true">▦</span>Ringkasan platform</button>
 </nav>
 <div class="nav-label">Data usaha</div><nav class="nav">
 <button data-page="umkm"><span class="ico">▤</span>Data UMKM</button>
 <button data-page="members"><span class="ico" aria-hidden="true">♙</span>Akun pengguna</button>
 </nav>
 <div class="nav-label">Evaluasi</div><nav class="nav">
 <button data-page="evaluations"><span class="ico">◫</span>Hasil evaluasi</button>
 <button data-page="periods"><span class="ico">◷</span>Periode evaluasi</button>
 <button data-page="attention"><span class="ico">!</span>Perlu perhatian</button>
 </nav>
 <div class="nav-label">Analitik</div><nav class="nav">
 <button data-page="leaderboard"><span class="ico">♜</span>Peringkat UMKM</button>
 <button data-page="analytics"><span class="ico">▥</span>Analitik &amp; laporan</button>
 <button data-page="activity"><span class="ico">◷</span>Aktivitas terbaru</button>
 </nav>
 </div><div class="sidebar-bottom"><button class="logout" id="logoutBtn">Keluar</button></div></aside>
 <main class="main"><header class="topbar"><div class="top-left"><button class="hamb" id="adminMenuTrigger" type="button" aria-label="Buka navigasi" aria-expanded="false" aria-controls="sidebar" onclick="toggleMenu()">☰</button><input id="globalSearch" class="top-search" type="search" placeholder="Cari UMKM…" aria-label="Cari UMKM"></div><div class="top-right"><span class="avatar" id="avatar" aria-hidden="true">A</span><b class="admin-name" id="adminName">Administrator</b></div></header>
 <div class="content">
 <section id="page-overview" class="section active"><div class="page-head"><div><h1 class="page-title">Ringkasan platform</h1><p class="page-desc">Pantau kondisi platform dan aktivitas evaluasi UMKM.</p></div><div class="head-actions"><button class="soft-btn" onclick="loadAll()">Perbarui data</button></div></div>
 <div id="stats" class="stats"><div class="loading">Memuat statistik...</div></div>
 <div class="grid-two"><div class="panel"><div class="panel-head"><div><h3>Skor evaluasi terbaru</h3><div class="panel-sub">Skor per UMKM pada skala 0–5</div></div></div><div id="resultChart" class="chart"><div class="loading">Memuat data...</div></div></div><div class="panel"><div class="panel-head"><div><h3>Rata-rata faktor evaluasi</h3><div class="panel-sub">Skor rata-rata faktor pada skala 0–5</div></div></div><div id="factorList" class="factor-list"><div class="loading">Memuat data...</div></div></div></div>
 <div class="panel table-panel"><div class="panel-head"><div><h3>UMKM terbaru</h3><div class="panel-sub">Data UMKM yang terdaftar pada platform</div></div><button class="soft-btn" onclick="showPage('umkm')">Lihat direktori</button></div><div class="table-wrap" tabindex="0" role="region" aria-label="Tabel data platform"><table><thead><tr><th>Nama UMKM</th><th>Pemilik</th><th>Lokasi</th><th>Sektor</th><th>Status</th></tr></thead><tbody id="recentUmkm"><tr><td colspan="5" class="loading">Memuat data...</td></tr></tbody></table></div></div>
 </section>
 <section id="page-umkm" class="section"><div class="page-head"><div><h1 class="page-title">Data UMKM</h1><p class="page-desc">Daftar UMKM yang terdaftar pada VISTRA.</p></div><button class="soft-btn" onclick="loadUmkm()">↻ Perbarui</button></div><div class="panel table-panel" style="margin-top:0"><div class="panel-head"><div><h3>Direktori UMKM</h3><div class="panel-sub" id="umkmCount">Memuat data...</div></div><div class="table-tools"><input id="umkmSearch" type="search" aria-label="Cari nama UMKM" placeholder="Cari nama UMKM…" oninput="debouncedUmkm()"></div></div><div class="table-wrap" tabindex="0" role="region" aria-label="Tabel data platform"><table><thead><tr><th>Nama UMKM</th><th>Email pemilik</th><th>Lokasi</th><th>Sektor</th><th>Omzet</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="umkmRows"><tr><td colspan="7" class="loading">Memuat data...</td></tr></tbody></table></div></div></section>
 <section id="page-members" class="section">
  <div class="page-head"><div><h1 class="page-title">Akun pengguna</h1><p class="page-desc">Kelola akses Owner dan Karyawan pada platform.</p></div></div>
  <div class="admin-manage-grid">
   <article class="panel admin-filter-panel"><div class="panel-head"><h3>Cari dan filter akun</h3></div>
    <form class="admin-filter" id="adminAccountFilters">
     <div class="field"><label for="adminAccountQuery">Email atau nama UMKM</label><input id="adminAccountQuery" name="q" type="search" maxlength="180" placeholder="Cari akun"></div>
     <div class="field"><label for="adminAccountRole">Peran</label><select id="adminAccountRole" name="role"><option value="">Semua peran</option><option value="owner">Owner</option><option value="employee">Karyawan</option></select></div>
     <div class="field"><label for="adminAccountActive">Status</label><select id="adminAccountActive" name="active"><option value="">Semua status</option><option value="1">Aktif</option><option value="0">Nonaktif</option></select></div>
     <button class="btn" type="submit">Terapkan</button>
    </form>
   </article>
   <article class="panel admin-reset-panel"><h3>Reset data operasional</h3><p>Hapus seluruh UMKM dan data operasional. Akun Admin, enam faktor, dan 35 pertanyaan tetap tersedia.</p>
    <button class="admin-action admin-risk" type="button" id="adminResetButton">Tinjau cakupan reset</button>
   </article>
  </div>
  <section class="panel"><div class="panel-head"><h3>Daftar akun</h3><p id="adminAccountTotal" class="panel-sub" role="status"></p></div>
   <div class="table-wrap" tabindex="0" role="region" aria-label="Daftar akun Owner dan Karyawan"><table><thead><tr><th>Email</th><th>UMKM</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="adminAccountRows"></tbody></table></div>
   <nav class="admin-pager" aria-label="Halaman daftar akun"><button class="admin-action" id="adminPagePrev" type="button" disabled>Sebelumnya</button><span id="adminPageLabel">Halaman 1</span><button class="admin-action" id="adminPageNext" type="button" disabled>Berikutnya</button></nav>
  </section>
 </section>
 <section id="page-evaluations" class="section"><div class="page-head"><div><h1 class="page-title">Hasil evaluasi</h1><p class="page-desc">Hasil evaluasi gabungan yang telah dipublikasikan.</p></div><button class="soft-btn" onclick="loadEvaluations()">↻ Perbarui</button></div><div class="panel table-panel" style="margin-top:0"><div class="panel-head"><div><h3>Hasil evaluasi</h3><div class="panel-sub">Skor gabungan yang sudah dipublikasikan</div></div></div><div class="table-wrap" tabindex="0" role="region" aria-label="Tabel data platform"><table><thead><tr><th>UMKM</th><th>Periode</th><th>Skor (0–5)</th><th>Kategori</th><th>Responden</th><th>Status</th></tr></thead><tbody id="evaluationRows"><tr><td colspan="6" class="loading">Memuat data...</td></tr></tbody></table></div></div></section>
 <section id="page-periods" class="section"><div class="page-head"><div><h1 class="page-title">Periode evaluasi</h1><p class="page-desc">Pantau periode evaluasi yang tercatat pada platform.</p></div><button class="soft-btn" onclick="loadPeriods()">↻ Perbarui</button></div><div class="panel table-panel" style="margin-top:0"><div class="panel-head"><div><h3>Daftar Periode</h3><div class="panel-sub">Periode seluruh UMKM yang dapat diakses Platform Admin</div></div></div><div class="table-wrap" tabindex="0" role="region" aria-label="Tabel data platform"><table><thead><tr><th>UMKM</th><th>Nama Periode</th><th>Status</th><th>Mulai</th><th>Dibuat</th></tr></thead><tbody id="periodRows"><tr><td colspan="5" class="loading">Memuat data...</td></tr></tbody></table></div></div></section>
 <section id="page-leaderboard" class="section"><div class="page-head"><div><h1 class="page-title">Peringkat UMKM</h1><p class="page-desc">Peringkat berdasarkan hasil evaluasi periode terbaru.</p></div><button class="soft-btn" onclick="loadLeaderboard()">↻ Perbarui</button></div><div class="panel table-panel" style="margin-top:0"><div class="panel-head"><div><h3 id="leaderTitle">Peringkat UMKM</h3><div class="panel-sub">UMKM tanpa hasil evaluasi tetap ditampilkan tanpa peringkat.</div></div></div><div class="table-wrap" tabindex="0" role="region" aria-label="Tabel data platform"><table><thead><tr><th>Peringkat</th><th>Nama UMKM</th><th>Lokasi</th><th>Sektor</th><th>Skor</th><th>Kategori</th><th>Faktor terendah</th></tr></thead><tbody id="leaderRows"><tr><td colspan="7" class="loading">Memuat data...</td></tr></tbody></table></div></div></section>

 <section id="page-attention" class="section"><div class="page-head"><div><h1 class="page-title">Perlu perhatian</h1><p class="page-desc">Daftar UMKM dengan periode terbaru yang belum memiliki hasil evaluasi terpublikasi.</p></div><button class="soft-btn" onclick="loadAttention()">↻ Perbarui</button></div><div class="panel"><div class="panel-head"><div><h3>Periode yang perlu ditindaklanjuti</h3><div class="panel-sub" id="attentionSummary">Memeriksa periode dan hasil evaluasi...</div></div></div><div id="attentionList"><div class="loading">Memuat data...</div></div></div></section>
 <section id="page-analytics" class="section"><div class="page-head"><div><h1 class="page-title">Analitik &amp; laporan</h1><p class="page-desc">Ringkasan data UMKM, evaluasi, periode, dan faktor organisasi berdasarkan data yang tersedia.</p></div><button class="soft-btn" onclick="loadAnalytics()">↻ Perbarui</button></div><div id="analyticsMetrics" class="metric-grid"></div><div class="grid-two"><div class="panel"><div class="panel-head"><div><h3>Distribusi kategori evaluasi</h3><div class="panel-sub">Berdasarkan hasil evaluasi yang tersedia</div></div></div><div id="analyticsCategories" class="factor-list"></div></div><div class="panel"><div class="panel-head"><div><h3>Faktor organisasi</h3><div class="panel-sub">Rata-rata skor pada skala 0–5</div></div></div><div id="analyticsFactors" class="factor-list"></div></div></div><div class="panel"><div class="panel-head"><div><h3>Ringkasan laporan</h3><div class="panel-sub">Data aktual yang dapat ditinjau administrator</div></div><button class="soft-btn" onclick="exportAnalyticsCsv()">Unduh CSV</button></div><div id="analyticsReport" class="table-wrap"></div></div></section>
 <section id="page-activity" class="section"><div class="page-head"><div><h1 class="page-title">Aktivitas terbaru</h1><p class="page-desc">Aktivitas yang dapat ditelusuri dari data pendaftaran UMKM, periode, dan hasil evaluasi.</p></div><button class="soft-btn" onclick="loadActivity()">↻ Perbarui</button></div><div class="module-note">Catatan: halaman ini merangkum aktivitas berdasarkan timestamp yang tersedia pada database. Ini bukan audit log perubahan akun atau tindakan administrator.</div><div class="panel"><div id="activityList" class="activity-list"><div class="loading">Memuat aktivitas...</div></div></div></section>
 <div id="globalError" class="error hidden" style="margin-top:18px"></div>
 </div></main></div><div id="toast" class="toast hidden" role="status"></div>
<dialog id="platformManageDialog" class="admin-dialog" aria-labelledby="platformManageTitle">
 <form id="platformManageForm">
  <header class="admin-dialog-head"><h2 id="platformManageTitle"></h2><button id="platformManageClose" class="admin-action" type="button">Tutup</button></header>
  <div class="admin-dialog-body">
   <div id="platformManageContent"></div>
   <div id="platformManageError" class="notice hidden" role="alert"></div>
   <div id="platformManageActions" class="admin-dialog-actions"></div>
  </div>
 </form>
</dialog>
<script>
const API_URL = new URL('api.php', window.location.href).toString();
let token = localStorage.getItem('koyo_admin_token') || '';
let currentUser = null, dashboardData = null, umkmTimer = null;
const $ = id => document.getElementById(id);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => new Intl.NumberFormat('id-ID').format(Number(v || 0));
const money = v => v === null || v === undefined || v === '' ? '—' : 'Rp ' + num(v);
function toast(msg){$('toast').textContent=msg;$('toast').classList.remove('hidden');setTimeout(()=>$('toast').classList.add('hidden'),2600)}
function setError(msg){$('globalError').textContent=msg;$('globalError').classList.remove('hidden')}
async function api(action, method='GET', body=null, auth=true, params={}){
 const url=new URL(API_URL);url.searchParams.set('action',action);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));
 const headers={'Accept':'application/json'};if(body!==null)headers['Content-Type']='application/json';if(auth&&token)headers['Authorization']='Bearer '+token;
 let res;try{res=await fetch(url,{method,headers,body:body===null?undefined:JSON.stringify(body),credentials:'same-origin'});}catch(e){throw new Error('Tidak dapat terhubung ke API. Periksa alamat api.php dan koneksi hosting.');}
 let json;try{json=await res.json()}catch(e){throw new Error('API tidak mengembalikan JSON. Periksa error PHP pada server.')}
 if(!res.ok||json.success!==true)throw new Error(json.message||'Permintaan gagal ('+res.status+').');return json.data;
}
function showLogin(msg=''){ $('appView').classList.add('hidden');$('loginView').classList.remove('hidden');if(msg){$('loginError').textContent=msg;$('loginError').classList.remove('hidden')} }
function showApp(){ $('loginView').classList.add('hidden');$('appView').classList.remove('hidden'); }
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();$('loginBtn').disabled=true;$('loginBtn').textContent='Memeriksa akun...';$('loginError').classList.add('hidden');try{
 const d=await api('login','POST',{email:$('email').value.trim(),password:$('password').value,role:'platform_admin'},false);
 if(!d.token)throw new Error('Token login tidak ditemukan.');if(d.role!=='platform_admin')throw new Error('Akun ini bukan Platform Admin. Role akun: '+d.role);
 token=d.token;localStorage.setItem('koyo_admin_token',token);await boot();
 }catch(err){showLogin(err.message)}finally{$('loginBtn').disabled=false;$('loginBtn').textContent='Masuk ke ruang admin'}});
$('logoutBtn').addEventListener('click',()=>{token='';currentUser=null;localStorage.removeItem('koyo_admin_token');toggleMenu(false);showLogin();$('password').value=''});
async function boot(){try{currentUser=await api('me');if(currentUser.role!=='platform_admin')throw new Error('Akses khusus Platform Admin.');$('adminName').textContent=currentUser.email||'Administrator';$('avatar').textContent=(currentUser.email||'A').charAt(0).toUpperCase();showApp();await loadAll()}catch(e){token='';localStorage.removeItem('koyo_admin_token');showLogin(e.message)}}
const adminNarrowScreen = matchMedia('(max-width:760px)');
const adminContent = document.querySelector('#appView .main');
function toggleMenu(force) {
 const sidebar = $('sidebar');
 const trigger = $('adminMenuTrigger');
 const wasOpen = sidebar.classList.contains('open');
 const open = adminNarrowScreen.matches && (force ?? !wasOpen);
 sidebar.classList.toggle('open', open);
 $('overlay').classList.toggle('show', open);
 trigger.setAttribute('aria-expanded', String(open));
 adminContent.inert = open;
 if (open) {
  sidebar.setAttribute('role', 'dialog');
  sidebar.setAttribute('aria-modal', 'true');
  $('adminMenuClose').focus();
 } else {
  sidebar.removeAttribute('role');
  sidebar.removeAttribute('aria-modal');
  if (wasOpen && adminNarrowScreen.matches) trigger.focus();
 }
}
adminNarrowScreen.addEventListener('change', () => toggleMenu(false));
document.addEventListener('keydown', event => {
 if (!$('sidebar').classList.contains('open')) return;
 if (event.key === 'Escape') toggleMenu(false);
 if (event.key !== 'Tab') return;
 const first = $('adminMenuClose');
 const last = $('logoutBtn');
 if (event.shiftKey && document.activeElement === first) {
  event.preventDefault();
  last.focus();
 } else if (!event.shiftKey && document.activeElement === last) {
  event.preventDefault();
  first.focus();
 }
});
document.querySelectorAll('.nav button[data-page]').forEach(b=>b.addEventListener('click',()=>{showPage(b.dataset.page);toggleMenu(false)}));
function showPage(page){document.querySelectorAll('.nav button[data-page]').forEach(button => {
  const active = button.dataset.page === page;
  button.classList.toggle('active',active);
  if (active) button.setAttribute('aria-current','page');
  else button.removeAttribute('aria-current');
});document.querySelectorAll('.section').forEach(s=>s.classList.remove('active'));const target=$('page-'+page);if(!target)return;target.classList.add('active');if(page==='umkm')loadUmkm();if(page==='members')loadAdminAccounts();if(page==='evaluations')loadEvaluations();if(page==='periods')loadPeriods();if(page==='leaderboard')loadLeaderboard();if(page==='analytics')loadAnalytics();if(page==='activity')loadActivity();if(page==='attention')loadAttention();}
async function loadAll(){ $('globalError').classList.add('hidden');try{dashboardData=await api('dashboard');renderStats(dashboardData.stats||{});renderChart(dashboardData.results||[]);try{const directory=await api('umkm_list','GET',null,true,{limit:6,offset:0,search:''});renderRecent(directory.rows||[])}catch(e){renderRecent([])}await loadFactors();}catch(e){setError(e.message)}}
function renderStats(s){const items=[['Total UMKM',s.total_umkm,'▤','Terdaftar pada platform'],['UMKM aktif',s.active_umkm,'✓','Status aktif'],['Pemilik',s.total_owner,'♙','Akun pemilik usaha'],['Karyawan',s.total_employee,'♧','Akun karyawan'],['Akun aktif',s.active_users,'●','Pemilik dan karyawan'],['Hasil evaluasi',s.total_evaluations,'◫','Hasil evaluasi tercatat'],['Periode evaluasi',s.total_periods,'◷','Seluruh periode']];$('stats').innerHTML=items.map(([label,value,icon,sub])=>`<article class="stat"><div class="stat-top"><span>${label}</span><span class="stat-icon">${icon}</span></div><strong>${num(value)}</strong><small>${sub}</small></article>`).join('')}
function renderRecent(rows){$('recentUmkm').innerHTML=rows.length?rows.slice(0,6).map(r=>`<tr><td><strong>${esc(r.name||'—')}</strong></td><td>${esc(r.owner_email||'—')}</td><td>${esc(r.lokasi||'—')}</td><td>${esc(r.sektor||'—')}</td><td><span class="pill ${Number(r.is_active)===1?'':'muted'}">${Number(r.is_active)===1?'Aktif':'Nonaktif'}</span></td></tr>`).join(''):'<tr><td colspan="5" class="empty">Belum ada data UMKM.</td></tr>'}
function renderChart(rows) {
  const results = rows.slice(0,7).reverse();
  const chart = $('resultChart');
  if (!results.length) {
    chart.innerHTML = '<p class="empty">Belum ada hasil evaluasi.</p>';
    return;
  }
  chart.innerHTML = results.map((result,index) => {
    const score = result.score_on_5 == null ? NaN : Number(result.score_on_5);
    const available = Number.isFinite(score);
    const width = available ? Math.min(100,Math.max(0,score * 20)) : 0;
    const label = available ? score.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2}) + ' / 5' : 'Belum tersedia';
    return `<div class="result-reading" style="--row:${index}">
      <strong>${esc(result.umkm_name||'UMKM')}</strong><b>${label}</b>
      <span class="track" aria-hidden="true"><i style="width:${width}%"></i></span>
    </div>`;
  }).join('');
}
const factorNames={INS:'Sumber Daya Kelembagaan',OV:'Nilai Organisasi',LDI:'Keterlibatan Kepemimpinan',WEQ:'Kualitas Lingkungan Kerja',OPS:'Inovasi — Operational Stability',ECT:'Konektivitas Ekonomi'};
async function loadFactors(){try{const rows=await api('factor_averages');const map={};rows.forEach(r=>map[String(r.factor_key).toUpperCase()]=Number(r.avg_score||0));$('factorList').innerHTML=Object.keys(factorNames).map(k=>{const v=(map[k]||0)*5;return `<div class="factor-row"><b>${factorNames[k]}</b><span>${v.toFixed(2)} / 5</span><div class="track"><i style="width:${Math.max(0,Math.min(100,v/5*100))}%"></i></div></div>`}).join('')}catch(e){$('factorList').innerHTML=`<div class="error">${esc(e.message)}</div>`}}
async function loadUmkm(){const q=$('umkmSearch').value.trim();$('umkmRows').innerHTML='<tr><td colspan="7" class="loading">Memuat data...</td></tr>';try{const d=await api('umkm_list','GET',null,true,{limit:100,offset:0,search:q});$('umkmCount').textContent=`Menampilkan ${num(d.rows?.length||0)} dari ${num(d.total||0)} UMKM`;$('umkmRows').innerHTML=(d.rows||[]).length?d.rows.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.owner_email||'—')}</td><td>${esc(r.lokasi||'—')}</td><td>${esc(r.sektor||'—')}</td><td>${money(r.omzet)}</td><td><span class="pill ${Number(r.is_active)===1?'':'muted'}">${Number(r.is_active)===1?'Aktif':'Nonaktif'}</span></td><td><button class="admin-action" type="button" data-manage-umkm="${Number(r.id)}">Kelola</button></td></tr>`).join(''):'<tr><td colspan="7" class="empty">UMKM tidak ditemukan.</td></tr>'}catch(e){$('umkmRows').innerHTML=`<tr><td colspan="7" class="error">${esc(e.message)}</td></tr>`}}
function debouncedUmkm(){clearTimeout(umkmTimer);umkmTimer=setTimeout(loadUmkm,300)}
$('globalSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){showPage('umkm');$('umkmSearch').value=e.target.value;loadUmkm()}});
async function loadEvaluations(){ $('evaluationRows').innerHTML='<tr><td colspan="6" class="loading">Memuat data...</td></tr>';try{const d=await api('dashboard');const rows=d.results||[];$('evaluationRows').innerHTML=rows.length?rows.map(r=>`<tr><td><strong>${esc(r.umkm_name||'—')}</strong></td><td>${esc(r.period_name||'—')}</td><td><b>${Number(r.score_on_5||0).toFixed(2)}</b></td><td>${esc(r.health_category||'—')}</td><td>${num(r.respondent_count)}</td><td><span class="pill">${esc(r.status||'published')}</span></td></tr>`).join(''):'<tr><td colspan="6" class="empty">Belum ada hasil evaluasi.</td></tr>'}catch(e){$('evaluationRows').innerHTML=`<tr><td colspan="6" class="error">${esc(e.message)}</td></tr>`}}
async function loadPeriods(){ $('periodRows').innerHTML='<tr><td colspan="5" class="loading">Memuat data...</td></tr>';try{const rows=await api('periods');$('periodRows').innerHTML=rows.length?rows.map(r=>`<tr><td><strong>${esc(r.umkm_name||'—')}</strong></td><td>${esc(r.period_name||'—')}</td><td><span class="pill ${r.status==='open'?'':'muted'}">${esc(r.status||'—')}</span></td><td>${esc(r.started_at||'—')}</td><td>${esc(r.created_at||'—')}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">Belum ada periode evaluasi.</td></tr>'}catch(e){$('periodRows').innerHTML=`<tr><td colspan="5" class="error">${esc(e.message)}</td></tr>`}}
async function loadLeaderboard(){ $('leaderRows').innerHTML='<tr><td colspan="7" class="loading">Memuat data...</td></tr>';try{const d=await api('leaderboard');$('leaderTitle').textContent='Peringkat UMKM'+(d.period_name?' · '+d.period_name:'');const rows=d.rows||[];$('leaderRows').innerHTML=rows.length?rows.map(r=>`<tr><td class="rank">${r.rank?('#'+r.rank):'—'}</td><td><strong>${esc(r.umkm_name)}</strong></td><td>${esc(r.lokasi||'—')}</td><td>${esc(r.sektor||'—')}</td><td>${r.score_on_5===null?'—':Number(r.score_on_5).toFixed(2)}</td><td>${esc(r.health_category||'Belum dievaluasi')}</td><td>${esc(r.lowest_factor_name||'—')}</td></tr>`).join(''):'<tr><td colspan="7" class="empty">Belum ada data leaderboard.</td></tr>'}catch(e){$('leaderRows').innerHTML=`<tr><td colspan="7" class="error">${esc(e.message)}</td></tr>`}}

let analyticsCache=null;
async function getPlatformSnapshot(){
 const [dash,periods,umkm,factors,leader]=await Promise.all([
  api('dashboard'),api('periods'),api('umkm_list','GET',null,true,{limit:500,offset:0,search:''}),api('factor_averages'),api('leaderboard')
 ]);
 return {dash,periods:periods||[],umkms:umkm.rows||[],factors:factors||[],leader};
}
function categoryLabel(v){return String(v||'Belum dikategorikan').trim()||'Belum dikategorikan'}
async function loadAnalytics(){
 $('analyticsMetrics').innerHTML='<div class="loading">Memuat analitik...</div>';
 try{
  const d=await getPlatformSnapshot();analyticsCache=d;const stats=d.dash.stats||{},results=(d.dash.results||[]).filter(r=>String(r.status||'published').toLowerCase()==='published');
  const average=results.length?results.reduce((a,r)=>a+Number(r.score_on_5||0),0)/results.length:0;
  const metrics=[['Total UMKM',stats.total_umkm,'Seluruh usaha terdaftar'],['UMKM aktif',stats.active_umkm,'Status aktif'],['Hasil terpublikasi',results.length,'Hasil evaluasi tersedia'],['Rata-rata skor',results.length?average.toFixed(2)+' / 5':'—','Hanya hasil terpublikasi'],['Periode evaluasi',stats.total_periods,'Seluruh periode tercatat'],['Akun aktif',stats.active_users,'Pemilik dan karyawan']];
  $('analyticsMetrics').innerHTML=metrics.map(x=>`<article class="metric-box"><span>${esc(x[0])}</span><b>${esc(x[1])}</b><small>${esc(x[2])}</small></article>`).join('');
  const cats={};results.forEach(r=>{const k=categoryLabel(r.health_category);cats[k]=(cats[k]||0)+1});const total=results.length;
  $('analyticsCategories').innerHTML=total?Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="factor-row"><b>${esc(k)}</b><span>${v} · ${Math.round(v/total*100)}%</span><div class="track"><i style="width:${v/total*100}%"></i></div></div>`).join(''):'<div class="empty">Belum ada hasil evaluasi terpublikasi.</div>';
  const names={INS:'Sumber Daya Kelembagaan',OV:'Nilai Organisasi',LDI:'Keterlibatan Kepemimpinan',WEQ:'Kualitas Lingkungan Kerja',OPS:'Inovasi — Operational Stability',ECT:'Konektivitas Ekonomi'};const fmap={};d.factors.forEach(r=>fmap[String(r.factor_key).toUpperCase()]=Number(r.avg_score||0)*5);
  $('analyticsFactors').innerHTML=Object.entries(names).map(([k,n])=>{const v=fmap[k];return `<div class="factor-row"><b>${esc(n)}</b><span>${v===undefined?'—':v.toFixed(2)+' / 5'}</span><div class="track"><i style="width:${v===undefined?0:Math.max(0,Math.min(100,v/5*100))}%"></i></div></div>`}).join('');
  $('analyticsReport').innerHTML=`<table><thead><tr><th>Indikator</th><th>Nilai</th><th>Keterangan</th></tr></thead><tbody>${metrics.map(x=>`<tr><td><strong>${esc(x[0])}</strong></td><td>${esc(x[1])}</td><td>${esc(x[2])}</td></tr>`).join('')}</tbody></table>`;
 }catch(e){$('analyticsMetrics').innerHTML=`<div class="error">${esc(e.message)}</div>`;$('analyticsCategories').innerHTML='';$('analyticsFactors').innerHTML='';}
}
function exportAnalyticsCsv(){if(!analyticsCache){toast('Muat analitik terlebih dahulu.');return}const s=analyticsCache.dash.stats||{};const rows=[['Indikator','Nilai'],['Total UMKM',s.total_umkm||0],['UMKM aktif',s.active_umkm||0],['Pemilik',s.total_owner||0],['Karyawan',s.total_employee||0],['Akun aktif',s.active_users||0],['Hasil evaluasi',s.total_evaluations||0],['Periode evaluasi',s.total_periods||0]];const csv='\ufeff'+rows.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='laporan-platform-VISTRA.csv';a.click();URL.revokeObjectURL(url);}
async function loadAttention(){ $('attentionList').innerHTML='<div class="loading">Memeriksa data...</div>';try{const d=await getPlatformSnapshot();const latestByUmkm={};(d.dash.results||[]).filter(r=>String(r.status||'published').toLowerCase()==='published').forEach(r=>{const id=String(r.umkm_id);if(!latestByUmkm[id])latestByUmkm[id]=r});const latestPeriod={};d.periods.forEach(p=>{const id=String(p.umkm_id);if(!latestPeriod[id]||Number(p.id)>Number(latestPeriod[id].id))latestPeriod[id]=p});const pending=d.umkms.filter(u=>{const p=latestPeriod[String(u.id)];if(!p)return false;const r=latestByUmkm[String(u.id)];return !r||Number(r.period_id)!==Number(p.id)});$('attentionSummary').textContent=`${pending.length} UMKM dari ${d.umkms.length} UMKM memiliki periode terbaru tanpa hasil terpublikasi.`;$('attentionList').innerHTML=pending.length?pending.map(u=>{const p=latestPeriod[String(u.id)];return `<div class="attention-item"><div><b>${esc(u.name||'UMKM')}</b><small>${esc(p?.period_name||'Periode terbaru')} · Status periode: ${esc(p?.status||'—')}</small></div><span class="pill warn">Perlu dipantau</span></div>`}).join(''):'<div class="empty">Tidak ada UMKM yang perlu ditindaklanjuti berdasarkan data periode dan hasil terpublikasi saat ini.</div>'}catch(e){$('attentionList').innerHTML=`<div class="error">${esc(e.message)}</div>`}}
async function loadActivity(){ $('activityList').innerHTML='<div class="loading">Memuat aktivitas...</div>';try{const d=await getPlatformSnapshot();const items=[];d.umkms.forEach(u=>{if(u.created_at)items.push({date:u.created_at,icon:'＋',title:'UMKM terdaftar',detail:u.name||'Nama UMKM tidak tersedia'})});d.periods.forEach(p=>{if(p.created_at||p.started_at)items.push({date:p.created_at||p.started_at,icon:'◷',title:'Periode evaluasi dibuat',detail:(p.umkm_name||'UMKM')+' · '+(p.period_name||'Periode')})});(d.dash.results||[]).forEach(r=>{const date=r.calculated_at||r.published_at||r.created_at;if(date)items.push({date,icon:'✓',title:'Hasil evaluasi tercatat',detail:(r.umkm_name||'UMKM')+' · '+(r.period_name||'Periode')+' · '+(Number(r.score_on_5||0).toFixed(2))+'/5'})});items.sort((a,b)=>new Date(String(b.date).replace(' ','T'))-new Date(String(a.date).replace(' ','T')));$('activityList').innerHTML=items.length?items.slice(0,60).map(x=>`<div class="activity-item"><div class="activity-dot">${esc(x.icon)}</div><div><b>${esc(x.title)}</b><small>${esc(x.detail)} · ${esc(x.date)}</small></div></div>`).join(''):'<div class="empty">Belum ada aktivitas bertanggal yang dapat ditampilkan.</div>'}catch(e){$('activityList').innerHTML=`<div class="error">${esc(e.message)}</div>`}}

if(token)boot();
let adminAccountPage = 1;
let adminAccountRequest = 0;
let adminManageRequest = 0;
let adminManageTask = null;
let adminManageBusy = false;
const adminManageDialog = $('platformManageDialog');
const roleLabel = role => role === 'owner' ? 'Owner' : 'Karyawan';
const statusPill = active => Number(active) === 1 ? '<span class="pill">Aktif</span>' : '<span class="pill muted">Nonaktif</span>';

async function loadAdminAccounts(page = 1) {
 const version = ++adminAccountRequest;
 const filters = Object.fromEntries(new FormData($('adminAccountFilters')));
 $('adminAccountRows').innerHTML = '<tr><td colspan="5" class="loading">Memuat akun…</td></tr>';
 $('adminAccountTotal').textContent = '';
 $('adminPagePrev').disabled = $('adminPageNext').disabled = true;
 try {
  const data = await api('admin_accounts','GET',null,true,{...filters,page});
  if (version !== adminAccountRequest) return;
  if (page > 1 && !data.rows.length) return loadAdminAccounts(page - 1);
  adminAccountPage = data.page;
  $('adminAccountTotal').textContent = num(data.total) + ' akun ditemukan';
  $('adminAccountRows').innerHTML = data.rows.map(a => `<tr>
   <td><strong>${esc(a.email)}</strong></td><td>${esc(a.umkm_name || '—')}</td><td>${roleLabel(a.role)}</td>
   <td>${statusPill(a.is_active)}</td><td><button class="admin-action" type="button" data-manage-account="${Number(a.id)}">Kelola</button></td></tr>`).join('')
   || '<tr><td colspan="5" class="empty">Tidak ada akun yang sesuai. Ubah pencarian atau filter.</td></tr>';
  $('adminPageLabel').textContent = 'Halaman ' + data.page;
  $('adminPagePrev').disabled = data.page <= 1;
  $('adminPageNext').disabled = data.page * data.limit >= data.total;
 } catch (error) {
  if (version !== adminAccountRequest) return;
  $('adminAccountRows').innerHTML = `<tr><td colspan="5" class="error">${esc(error.message)}</td></tr>`;
 }
}

function managementDetails(items) {
 return '<dl>' + items.map(([label,value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value ?? '—')}</dd></div>`).join('') + '</dl>';
}

function managementCounts(counts) {
 return managementDetails(Object.entries({
  umkms:'UMKM',owner:'Owner',employee:'Karyawan',invitation_codes:'Undangan',
  evaluation_periods:'Periode',evaluation_results:'Hasil evaluasi',
 }).filter(([key]) => key in counts).map(([key,label]) => [label,num(counts[key])]));
}

function showManagement(title, content, actions = '') {
 adminManageTask = null;
 $('platformManageTitle').textContent = title;
 $('platformManageContent').innerHTML = content;
 $('platformManageActions').innerHTML = actions;
 $('platformManageError').classList.add('hidden');
 if (!adminManageDialog.open) adminManageDialog.showModal();
 $('platformManageClose').focus();
}

function managementError(error) {
 $('platformManageError').textContent = error.message;
 $('platformManageError').classList.remove('hidden');
}

function managementConfirm({title,content,expected,label,action,data}) {
 showManagement(title, content + `<div class="field"><label for="adminConfirmation">Ketik <strong>${esc(expected)}</strong> untuk mengonfirmasi</label>
  <input id="adminConfirmation" name="confirmation" type="text" autocomplete="off" spellcheck="false" required></div>`,
 `<button class="soft-btn" type="button" data-manage-cancel>Batal</button><button id="adminConfirm" class="admin-action admin-risk-solid" type="submit" disabled>${label}</button>`);
 adminManageTask = {action,data};
 const input = $('adminConfirmation');
 input.addEventListener('input', () => { $('adminConfirm').disabled = input.value !== expected; });
}

async function showAccountManagement(id) {
 const request = ++adminManageRequest;
 showManagement('Detail akun','<p class="loading">Memuat detail akun…</p>');
 try {
  const a = await api('admin_account','GET',null,true,{id});
  if (!adminManageDialog.open || request !== adminManageRequest) return;
  const active = Number(a.is_active) === 1;
  const details = managementDetails([
   ['Email',a.email],['Peran',roleLabel(a.role)],['UMKM',a.umkm_name],['Status',active ? 'Aktif' : 'Nonaktif'],
   ['Lokasi',a.lokasi],['Sektor',a.sektor],['Pengiriman evaluasi',num(a.submissions)],['Terdaftar',a.created_at],
  ]);
  const danger = a.role === 'employee' ? '<button class="admin-action admin-risk" type="button" id="adminDeleteEmployee">Hapus Karyawan</button>'
   : (a.umkm_id ? '<button class="admin-action" type="button" id="adminOwnerUmkm">Kelola UMKM</button>' : '');
  showManagement('Detail akun',details,`<button class="admin-action" type="button" id="adminAccountToggle">${active ? 'Nonaktifkan akun' : 'Aktifkan akun'}</button>${danger}`);
  $('adminAccountToggle').addEventListener('click', () => {
   showManagement(active ? 'Nonaktifkan akun' : 'Aktifkan akun',
    `<p class="admin-dialog-copy"><strong>${esc(a.email)}</strong> ${active ? 'akan kehilangan akses masuk.' : 'akan dapat masuk kembali.'} Riwayat evaluasi tetap tersimpan.</p>`,
    `<button class="soft-btn" type="button" data-manage-cancel>Batal</button><button id="adminConfirm" class="btn" type="submit">${active ? 'Nonaktifkan' : 'Aktifkan'}</button>`);
   adminManageTask = {action:'admin_account_status',data:{id,active:!active}};
  });
  $('adminDeleteEmployee')?.addEventListener('click', () => managementConfirm({
   title:'Hapus akun Karyawan',
   content:'<p class="admin-dialog-copy">Akun, jawaban, dan data undangan terkait akan dihapus. Hasil evaluasi yang terdampak dihitung ulang atau ditarik jika syarat jumlah responden tidak terpenuhi.</p>',
   expected:a.email,label:'Hapus Karyawan',action:'admin_delete_employee',data:{id},
  }));
  $('adminOwnerUmkm')?.addEventListener('click', () => showUmkmManagement(Number(a.umkm_id)));
 } catch (error) { if (adminManageDialog.open && request === adminManageRequest) managementError(error); }
}

async function showUmkmManagement(id) {
 const request = ++adminManageRequest;
 showManagement('Detail UMKM','<p class="loading">Memuat detail UMKM…</p>');
 try {
  const {umkm,counts} = await api('admin_umkm','GET',null,true,{id});
  if (!adminManageDialog.open || request !== adminManageRequest) return;
  const details = managementDetails([['UMKM',umkm.name],['Email Owner',umkm.owner_email]]) + managementCounts(counts);
  showManagement('Detail UMKM',details,'<button class="admin-action admin-risk" type="button" id="adminDeleteUmkm">Hapus UMKM</button>');
  $('adminDeleteUmkm').addEventListener('click', () => managementConfirm({
   title:'Hapus UMKM',
   content:'<p class="admin-dialog-copy">UMKM, akun Owner dan Karyawan, undangan, periode, jawaban, dan hasil evaluasi akan dihapus permanen.</p>' + details,
   expected:umkm.name,label:'Hapus UMKM',action:'admin_delete_umkm',data:{id},
  }));
 } catch (error) { if (adminManageDialog.open && request === adminManageRequest) managementError(error); }
}

async function showResetManagement() {
 const request = ++adminManageRequest;
 showManagement('Reset data operasional','<p class="loading">Memeriksa cakupan reset…</p>');
 try {
  const counts = await api('admin_reset_preview');
  if (!adminManageDialog.open || request !== adminManageRequest) return;
  const environment = ['localhost','127.0.0.1','[::1]'].includes(location.hostname) ? 'Localhost' : 'Hosting';
  managementConfirm({
   title:'Reset data operasional',
   content:`<p class="admin-dialog-copy">Lingkungan <strong>${environment}</strong>. Semua data operasional yang tercantum akan dihapus permanen. Akun Platform Admin, enam faktor, dan 35 pertanyaan akan tetap tersedia.</p>` + managementCounts(counts),
   expected:'RESET VISTRA',label:'Reset data operasional',action:'admin_reset',data:{},
  });
 } catch (error) { if (adminManageDialog.open && request === adminManageRequest) managementError(error); }
}

$('adminAccountFilters').addEventListener('submit', event => {event.preventDefault();loadAdminAccounts();});
$('adminPagePrev').addEventListener('click', () => loadAdminAccounts(adminAccountPage - 1));
$('adminPageNext').addEventListener('click', () => loadAdminAccounts(adminAccountPage + 1));
$('adminResetButton').addEventListener('click', showResetManagement);
$('adminAccountRows').addEventListener('click', event => {
 const item = event.target.closest('[data-manage-account]');
 if (item) showAccountManagement(Number(item.dataset.manageAccount));
});
$('umkmRows').addEventListener('click', event => {
 const item = event.target.closest('[data-manage-umkm]');
 if (item) showUmkmManagement(Number(item.dataset.manageUmkm));
});
$('platformManageClose').addEventListener('click', () => adminManageDialog.close());
adminManageDialog.addEventListener('close', () => { adminManageRequest++; });
adminManageDialog.addEventListener('cancel', event => { if (adminManageBusy) event.preventDefault(); });
$('platformManageActions').addEventListener('click', event => {
 if (event.target.closest('[data-manage-cancel]') && !adminManageBusy) adminManageDialog.close();
});
$('platformManageForm').addEventListener('submit', async event => {
 event.preventDefault();
 if (!adminManageTask || adminManageBusy || $('adminConfirm').disabled) return;
 const task = adminManageTask;
 const confirmation = $('adminConfirmation')?.value;
 const controls = [$('adminConfirm'),$('platformManageClose'),$('platformManageActions').querySelector('[data-manage-cancel]')].filter(Boolean);
 adminManageBusy = true;
 controls.forEach(control => {control.disabled = true;});
 $('platformManageError').classList.add('hidden');
 try {
  const result = await api(task.action,'POST',{...task.data,confirmation});
  adminManageDialog.close();
  const message = task.action === 'admin_delete_employee'
   ? `Akun dihapus. ${num(result.recalculated)} hasil dihitung ulang dan ${num(result.results_removed)} hasil ditarik.`
   : ({admin_account_status:'Status akun diperbarui.',admin_delete_umkm:'UMKM dan data terkait dihapus.',admin_reset:'Data operasional direset.'})[task.action];
  toast(message);
  if ($('page-members').classList.contains('active')) loadAdminAccounts(adminAccountPage);
  if ($('page-umkm').classList.contains('active')) loadUmkm();
  loadAll();
 } catch (error) {
  managementError(error);
 } finally {
  adminManageBusy = false;
  controls.forEach(control => {control.disabled = false;});
 }
});
</script>
</body></html>
