// ============================================================
// VISTRA — Tambahan API: daftar UMKM untuk register pegawai
// File: js/api-umkm.js
// Muat SETELAH js/api.js dan SEBELUM js/auth.js.
// Tidak mengubah fungsi lama; hanya menambah AuthAPI.umkmOptions().
// ============================================================
(function () {
  if (typeof AuthAPI === 'undefined') return;

  const API_URL = window.VISTRA_API_URL || API_BASE;

  AuthAPI.umkmOptions = async function (query = '') {
    const action = 'umkm_options' + (query ? '&q=' + encodeURIComponent(query) : '');
    if (API_URL === API_BASE && typeof apiCall === 'function') {
      return apiCall(action);
    }

    const res = await fetch(`${API_URL}?action=${action}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });

    let json = null;
    try { json = await res.json(); } catch (error) { /* respons bukan JSON */ }

    return {
      ok: Boolean(res.ok && json && json.success),
      data: json ? json.data : null,
      message: (json && json.message) || ''
    };
  };
})();
