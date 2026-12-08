#!/usr/bin/env python3
"""Refresh the design of the existing invitation workflow."""
import json
from pathlib import Path

from email_design import COMPONENTS, EXECUTION_HISTORY

TARGET = Path(__file__).resolve().parents[1] / 'deployment/n8n/vistra-invite-pegawai.json'
HTML = '={{ (() => {' + COMPONENTS + r"""
const b = $json.body;
const expiry = DateTime.fromISO(b.expires_at, {setZone:true});
if (!expiry.isValid) throw Error('Masa berlaku undangan tidak valid');
const expiryLabel = expiry.setLocale('id').toFormat("d MMMM yyyy, HH.mm 'WIB'");
return email({
  heading:'Undangan bergabung ke tim',
  subtitle:esc(b.nama_umkm),
  cards:[
    card(body('<strong>' + esc(b.email_pengundang) + '</strong> mengundang Anda bergabung sebagai Karyawan untuk mengikuti evaluasi usaha di VISTRA.')),
    card(title('Kode undangan Anda') +
      `<p style="margin:0 0 7px;color:#382CB0;font-size:25px;font-weight:700;letter-spacing:1px">${esc(b.kode_undangan)}</p>` +
      body('Berlaku hingga <strong>' + esc(expiryLabel) + '</strong>'), palette.lilac),
    card(body('Gunakan email <strong>' + esc(b.email) + '</strong> dan kode di atas saat mendaftar. Kode berlaku untuk satu kali pendaftaran.') +
      '<div style="height:14px">&nbsp;</div>' + button('Daftar sebagai Karyawan', b.registration_url), palette.lime),
  ],
});
})() }}"""
VERIFY = """const delivery = $('Send a message').first().json;
if (delivery.error || typeof delivery.id !== 'string' || !delivery.id ||
    typeof delivery.threadId !== 'string' || !delivery.threadId) {
  throw new Error('Pengiriman undangan gagal');
}
return $input.all();"""


def workflow():
    design = json.loads(TARGET.read_text())
    next(node for node in design['nodes'] if node['name'] == 'Send a message')['parameters']['message'] = HTML
    design['settings'].update(EXECUTION_HISTORY)
    verification = dict(name='Catat Status Pengiriman', id='vistra-invitation-status',
                        type='n8n-nodes-base.code', typeVersion=2, position=[960, 300],
                        parameters={'jsCode': VERIFY})
    design['nodes'] = [node for node in design['nodes'] if node['id'] != verification['id']] + [verification]
    design['connections']['Respond to Webhook'] = {
        'main': [[dict(node=verification['name'], type='main', index=0)]]
    }
    return design


if __name__ == '__main__':
    TARGET.write_text(json.dumps(workflow(), ensure_ascii=False, indent=2) + '\n')
