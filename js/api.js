/**
 * VISTRA - Frontend API Client
 * Seluruh komunikasi frontend ke backend PHP.
 */
// Resolve from this script so both /VISTRA/ and domain-root installs work.
const API_BASE = new URL('../backend/api.php', document.currentScript.src).href;

const TokenStore = {
  get() {
    const token = localStorage.getItem('vistra_token');
    if (token) return token;
    const legacy = localStorage.getItem('nexa_token');
    if (legacy) {
      localStorage.setItem('vistra_token', legacy);
      localStorage.removeItem('nexa_token');
      return legacy;
    }
    return null;
  },
  set(token) {
    localStorage.setItem('vistra_token', token);
    localStorage.removeItem('nexa_token');
  },
  clear() {
    localStorage.removeItem('vistra_token');
    localStorage.removeItem('nexa_token');
  },
  getUser() {
    try {
      const raw = localStorage.getItem('vistra_user');
      if (raw) return JSON.parse(raw);
      const legacy = localStorage.getItem('nexa_user');
      if (legacy) {
        localStorage.setItem('vistra_user', legacy);
        localStorage.removeItem('nexa_user');
        return JSON.parse(legacy);
      }
      return null;
    } catch { return null; }
  },
  setUser(user) {
    localStorage.setItem('vistra_user', JSON.stringify(user));
    localStorage.removeItem('nexa_user');
  },
  clearUser() {
    localStorage.removeItem('vistra_user');
    localStorage.removeItem('nexa_user');
  },
  clearLegacyAdmin() { localStorage.removeItem('koyo_admin_token'); },
  clearAll() { this.clear(); this.clearUser(); this.clearLegacyAdmin(); }
};

async function apiCall(action, method = 'GET', body = null, token = TokenStore.get()) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== null && method !== 'GET') headers['Content-Type'] = 'application/json';

  const url = `${API_BASE}?action=${action}`;
  const options = { method, headers, cache: 'no-store' };
  if (body !== null && method !== 'GET') options.body = JSON.stringify(body);

  try {
    const response = await fetch(url, options);
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const rawText = await response.text();
    let result = null;
    try {
      result = rawText ? JSON.parse(rawText) : null;
    } catch {
      result = null;
    }
    if (!result || typeof result !== 'object') {
      const isHostChallenge = response.status === 200 && /\/aes\.js|__test=/i.test(rawText);
      const isHtml = contentType.includes('text/html') || /^\s*</.test(rawText);
      return {
        ok: false,
        success: false,
        status: response.status,
        needsReload: isHostChallenge || isHtml,
        message: isHostChallenge
          ? 'Sesi koneksi ke server hosting perlu diperbarui. Muat ulang halaman lalu coba kembali.'
          : `Server mengembalikan respons yang bukan JSON. HTTP ${response.status}`,
        data: null
      };
    }

    const actionName = String(action).split('&')[0];
    const publicActions = ['login', 'register', 'umkm_options'];
    if (response.status === 401 && !publicActions.includes(actionName) && token === TokenStore.get()) {
      TokenStore.clearAll();
      window.dispatchEvent(new Event('vistra:auth-expired'));
    }

    return { ...result, ok: response.ok && result.success === true, status: response.status };
  } catch (error) {
    console.error('[VISTRA API Error]', error);
    return {
      ok: false,
      success: false,
      status: 0,
      message: 'Tidak dapat terhubung ke server. Periksa koneksi dan alamat backend.',
      data: null
    };
  }
}

const AuthAPI = {
  async register(payload) {
    const response = await apiCall('register', 'POST', payload);
    if (response.ok && response.data?.token) {
      TokenStore.clearLegacyAdmin();
      TokenStore.set(response.data.token);
      TokenStore.setUser(response.data);
    }
    return response;
  },
  async login(payload) {
    const response = await apiCall('login', 'POST', payload);
    if (response.ok && response.data?.token) {
      TokenStore.clearLegacyAdmin();
      TokenStore.set(response.data.token);
      TokenStore.setUser(response.data);
    }
    return response;
  },
  async restoreAdminSession() {
    const token = localStorage.getItem('koyo_admin_token');
    if (!token || TokenStore.get()) return;
    const result = await apiCall('me', 'GET', null, token);
    if (result.ok && result.data?.role === 'platform_admin' && !TokenStore.get()) {
      TokenStore.set(token);
      TokenStore.setUser({ ...result.data, user_id: result.data.id });
      TokenStore.clearLegacyAdmin();
    } else if (result.ok || result.status === 401 || result.status === 403) {
      TokenStore.clearLegacyAdmin();
    }
  },
  async umkmOptions() { return apiCall('umkm_options'); },
  logout() { TokenStore.clearAll(); },
  getUser() { return TokenStore.getUser(); },
  isLoggedIn() { return Boolean(TokenStore.get() && TokenStore.getUser()); }
};

const FormAPI = {
  async submit(answers, periodId) { return apiCall('submit', 'POST', { ...answers, period_id: periodId }); },
  async getStatus() { return apiCall('submission_status'); }
};

const DashboardAPI = {
  async getStats() { return apiCall('dashboard'); },
  async getUmkmList(opts = {}) {
    const limit = Number(opts.limit) || 15;
    const offset = Number(opts.offset) || 0;
    const search = opts.q || '';
    return apiCall('umkm_list&limit=' + encodeURIComponent(limit) +
      '&offset=' + encodeURIComponent(offset) + '&search=' + encodeURIComponent(search));
  },
  async getFactorAverages() { return apiCall('factor_averages'); },
  async getMe() { return apiCall('me'); },
  async getMyUmkm() { return apiCall('my_umkm'); },
  async setEmployeeStatus(userId, isActive) {
    return apiCall('set_employee_status', 'POST', {
      user_id: userId,
      is_active: isActive ? 1 : 0
    });
  },
  async getInvitations() { return apiCall('my_invitations'); },
  async createInvitation(email, validDays = 7) {
    return apiCall('create_invitation', 'POST', { invited_email: email, valid_days: validDays });
  },
  async revokeInvitation(invitationId) {
    return apiCall('revoke_invitation', 'POST', { invitation_id: invitationId });
  },
  async revealInvitation(invitationId) {
    return apiCall('reveal_invitation_code', 'POST', { invitation_id: invitationId });
  }
};
