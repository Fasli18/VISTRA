/* VISTRA Personal Invitations: one email, one code, one use. */
(() => {
  'use strict';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function readUser() {
    try {
      if (typeof AuthAPI !== 'undefined' && typeof AuthAPI.getUser === 'function') {
        const u = AuthAPI.getUser(); if (u) return u;
      }
    } catch (_) {}
    try {
      const raw = localStorage.getItem('vistra_user') || localStorage.getItem('nexa_user') || 'null';
      return JSON.parse(raw);
    } catch (_) { return null; }
  }
  function call(action, method='GET', body=null) {
    if (typeof apiCall === 'function') return apiCall(action, method, body);
    if (typeof window.apiCall === 'function') return window.apiCall(action, method, body);
    throw new Error('Fungsi API tidak tersedia. Muat ulang halaman.');
  }
  function statusLabel(status) {
    return ({pending:'Menunggu',used:'Sudah digunakan',expired:'Kedaluwarsa',revoked:'Dicabut'})[status] || status;
  }
  const historyRequests = new WeakMap();
  function panelHTML() {
    return `
      <section id="vistra-invitation-panel" class="card">
        <h2>Undangan karyawan</h2>
        <p>Kode terikat pada satu alamat email dan hanya bisa digunakan sekali.</p>
        <div class="invite-fields">
          <label><span class="field-label">Email karyawan</span><input id="vistraInviteEmail" type="email" maxlength="190" placeholder="nama@usaha.com" autocomplete="email"></label>
          <label><span class="field-label">Masa berlaku</span><select id="vistraInviteDays"><option value="7">7 hari</option><option value="3">3 hari</option><option value="14">14 hari</option><option value="30">30 hari</option></select></label>
        </div>
        <button id="vistraCreateInvite" class="btn-primary" type="button">Buat undangan</button>
        <div id="vistraInviteResult" aria-live="polite"></div>
        <div class="invite-history-heading">
          <h3 id="vistraInviteHistoryTitle">Riwayat undangan</h3>
          <button id="vistraRefreshInvites" class="btn-secondary" type="button">Muat ulang</button>
        </div>
        <div id="vistraInviteHistory">Memuat riwayat undangan…</div>
      </section>`;
  }
  async function loadHistory(panel) {
    const host = panel.querySelector('#vistraInviteHistory');
    const request = {};
    historyRequests.set(panel,request);
    host.textContent = 'Memuat riwayat undangan...';
    try {
      const r = await call('my_invitations');
      if (!panel.isConnected || historyRequests.get(panel) !== request) return;
      if (!r?.ok) throw new Error(r?.message || 'Riwayat undangan gagal dimuat.');
      const rows = r.data || [];
      window.VistraLiving?.invitations(panel.closest('#umkm-summary-content'),rows);
      if (!rows.length) { host.textContent = 'Belum ada undangan yang dibuat.'; return; }
      host.innerHTML = `<p class="v-invite-scroll-hint" id="vistraInviteHistoryHint"><span aria-hidden="true">↔</span> Geser tabel ke samping bila diperlukan untuk melihat semua kolom dan aksi.</p><div class="v-invite-table-scroll" role="region" aria-labelledby="vistraInviteHistoryTitle" aria-describedby="vistraInviteHistoryHint" tabindex="0"><table class="v-invite-table" ><thead><tr><th>Email karyawan</th><th>Status</th><th>Berlaku sampai</th><th>Aksi</th></tr></thead><tbody>${rows.map(row => {
        const canRevoke = row.invitation_status === 'pending';
        const expiry = row.expires_at ? new Date(String(row.expires_at).replace(' ','T')).toLocaleString('id-ID') : '-';
        return `<tr><td>${esc(row.invited_email)}</td><td><span class="v-status v-status--${({pending:'info',used:'success',expired:'warning',revoked:'neutral'})[row.invitation_status] || 'neutral'}">${esc(statusLabel(row.invitation_status))}</span></td><td>${esc(expiry)}</td><td><div class="v-invite-actions"><button type="button" data-reveal="${Number(row.id)}" class="btn-secondary">Lihat kode</button>${canRevoke ? `<button type="button" data-revoke="${Number(row.id)}" class="btn-danger">Cabut</button>` : ''}</div></td></tr>`;
      }).join('')}</tbody></table></div>`;

      host.querySelectorAll('[data-reveal]').forEach(btn => btn.addEventListener('click', async () => {
        btn.disabled = true; const oldText = btn.textContent; btn.textContent = 'Mengambil...';
        try {
          const result = await call('reveal_invitation_code','POST',{invitation_id:Number(btn.dataset.reveal)});
          if (!result?.ok || !result?.data?.invitation_code) throw new Error(result?.message || 'Kode tidak bisa ditampilkan.');
          const code = String(result.data.invitation_code);
          const row = btn.closest('tr');
          let codeBox = row.nextElementSibling;
          if (!codeBox || !codeBox.dataset.invitationCodeRow) {
            codeBox = document.createElement('tr'); codeBox.dataset.invitationCodeRow = '1';
            codeBox.innerHTML = `<td colspan="4" class="invite-code-cell"><div class="v-invite-code-content"><strong>${esc(code)}</strong><button type="button" data-copy-revealed class="btn-secondary">Salin kode</button></div></td>`;
            row.after(codeBox);
          } else {
            codeBox.querySelector('strong').textContent = code;
          }
          codeBox.querySelector('[data-copy-revealed]').onclick = async () => {
            try { await navigator.clipboard.writeText(code); codeBox.querySelector('[data-copy-revealed]').textContent='Tersalin'; }
            catch (_) { prompt('Salin kode undangan:', code); }
          };
          btn.textContent = 'Kode Ditampilkan';
        } catch (e) { alert(e.message || 'Gagal mengambil kode.'); btn.textContent = oldText; }
        finally { btn.disabled = false; }
      }));
      host.querySelectorAll('[data-revoke]').forEach(btn => btn.addEventListener('click', async () => {
        if (!confirm('Cabut undangan untuk email ini? Kode tidak akan bisa digunakan.')) return;
        btn.disabled = true;
        try {
          const result = await call('revoke_invitation','POST',{invitation_id:Number(btn.dataset.revoke)});
          if (!result?.ok) throw new Error(result?.message || 'Undangan gagal dicabut.');
          await loadHistory(panel);
        } catch (e) { alert(e.message || 'Gagal mencabut undangan.'); btn.disabled = false; }
      }));
    } catch (e) {
      if (historyRequests.get(panel) === request) host.textContent = e.message || 'Riwayat undangan gagal dimuat.';
    }
  }
  function mount() {
    const user = readUser();
    const role = String(user?.role || '').toLowerCase();
    const host = document.getElementById('umkm-summary-content');
    if (!host || role !== 'owner' || host.querySelector('#vistra-invitation-panel')) return;
    host.insertAdjacentHTML('beforeend', panelHTML());
    const panel = host.querySelector('#vistra-invitation-panel');
    panel.querySelector('#vistraCreateInvite').addEventListener('click', async () => {
      const emailInput = panel.querySelector('#vistraInviteEmail');
      const email = emailInput.value.trim().toLowerCase();
      const resultHost = panel.querySelector('#vistraInviteResult');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { resultHost.innerHTML = '<p class="text-danger">Masukkan email karyawan yang valid.</p>'; emailInput.focus(); return; }
      const button = panel.querySelector('#vistraCreateInvite'); button.disabled = true; button.textContent = 'Memproses undangan...'; resultHost.innerHTML = '';
      try {
        const r = await call('create_invitation','POST',{invited_email:email,valid_days:Number(panel.querySelector('#vistraInviteDays').value)});
        if (!r?.ok || !r?.data?.invitation_code) throw new Error(r?.message || 'Undangan gagal dibuat.');
        const code = String(r.data.invitation_code);
        const deliveryMessage = ({
          sent: 'Email undangan berhasil dikirim.',
          failed: 'Email undangan gagal dikirim. Anda dapat menyalin kode untuk dibagikan.',
          unconfirmed: 'Pengiriman email belum dapat dikonfirmasi. Anda dapat menyalin kode untuk dibagikan.'
        })[r.data.email_delivery];
        resultHost.innerHTML = `<div class="invite-code"><div>Kode untuk ${esc(email)}</div><div><strong>${esc(code)}</strong><button id="vistraCopyInvite" type="button" class="btn-secondary">Salin kode</button></div><p>Berlaku ${Number(r.data.expires_in_days)} hari. Hanya dapat digunakan satu kali oleh email penerima.</p>${deliveryMessage ? `<p>${esc(deliveryMessage)}</p>` : ''}<p>Kode dapat dibuka kembali melalui Riwayat Undangan. Kode yang sudah digunakan, dicabut, atau kedaluwarsa tetap tidak dapat dipakai untuk registrasi.</p></div>`;
        panel.querySelector('#vistraCopyInvite').addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); panel.querySelector('#vistraCopyInvite').textContent='Tersalin'; } catch (_) { prompt('Salin kode undangan:',code); } });
        emailInput.value = '';
        await loadHistory(panel);
      } catch (e) { resultHost.innerHTML = `<p class="text-danger">${esc(e.message || e)}</p>`; }
      finally { button.disabled = false; button.textContent = 'Buat undangan'; }
    });
    panel.querySelector('#vistraRefreshInvites').addEventListener('click', () => loadHistory(panel));
    loadHistory(panel);
  }
  function install() {
    if (typeof window.renderUmkmSummary === 'function' && !window.renderUmkmSummary.__vistraInvitationWrapped) {
      const original = window.renderUmkmSummary;
      const wrapped = function (...args) { const out = original.apply(this,args); setTimeout(mount,0); return out; };
      wrapped.__vistraInvitationWrapped = true;
      window.renderUmkmSummary = wrapped;
    }
    mount();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else install();
  const observer = new MutationObserver(() => { if (document.getElementById('umkm-summary-content')) mount(); });
  observer.observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('click', e => { if (e.target.closest('[data-page="umkmsummary"], [data-nav="umkmsummary"]')) setTimeout(install,100); });
})();
