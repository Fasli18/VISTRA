<?php
// Private runtime destination: backend/php/register_webhook.local.php (ignored by Git).
// Use only if the three VISTRA_REGISTER_* constants are absent from config.php;
// existing constants take precedence. Do not change DB credentials or JWT_SECRET.
return [
    'enabled' => false,
    'url' => 'https://REPLACE_WITH_APPROVED_HOST/webhook/vistra-register',
    'secret' => 'REPLACE_WITH_GATEWAY_INBOUND_SECRET',
];
