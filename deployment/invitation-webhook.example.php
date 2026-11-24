<?php
// Copy to backend/php/invitation_webhook.local.php for the intended environment.
return [
    'enabled' => false,
    'gateway_url' => 'http://127.0.0.1:8790/webhook/vistra-invite-pegawai',
    'secret' => 'REPLACE_WITH_INVITATION_INBOUND_KEY',
    'registration_url' => 'http://localhost/VISTRA/#daftar-karyawan',
];
