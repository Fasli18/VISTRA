"""Shared Gmail-compatible components for the generated VISTRA workflows."""

COMPONENTS = r"""
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const palette = {canvas:'#F5F4F0', white:'#FFFFFF', ink:'#202126', indigo:'#5146D8', lilac:'#E6E2FA', lime:'#D5F59A'};
const table = (rows, style = '') => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="${style}">${rows}</table>`;
const card = (content, background = palette.white, padding = '22px 24px') =>
  table(`<tr><td bgcolor="${background}" style="padding:${padding};border-radius:16px;background:${background};overflow-wrap:break-word;word-wrap:break-word">${content}</td></tr>`);
const title = text => `<h2 style="margin:0 0 10px;font-size:19px;line-height:1.3;letter-spacing:-.2px">${text}</h2>`;
const body = text => `<p style="margin:0;font-size:15px;line-height:1.65">${text}</p>`;
const paragraphs = text => text.trim().split(/\r?\n\s*\n/).map(part =>
  `<p style="margin:0 0 12px;font-size:15px;line-height:1.65">${esc(part).replace(/\r?\n/g, '<br>')}</p>`).join('');
const button = (text, url) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="${palette.indigo}" style="border-radius:10px;background:${palette.indigo}"><a href="${esc(url)}" style="display:inline-block;padding:13px 18px;color:#FFFFFF;text-decoration:none;font-size:15px;line-height:1.4;font-weight:700">${text}</a></td></tr></table>`;
const siteUrl = url => url === 'http://localhost/VISTRA/' || url === 'https://vistra-bi.freehosting.dev/' ? url : 'https://vistra-bi.freehosting.dev/';
const email = ({heading, subtitle, feature = '', cards}) => {
  const hero = card(`<h1 style="margin:0 0 8px;font-size:29px;line-height:1.14;letter-spacing:-.6px;color:#FFFFFF">${heading}</h1>
    <p style="margin:0;color:#FFFFFF;font-size:15px;line-height:1.5">${subtitle}</p>${feature}`, palette.indigo, '25px 24px');
  const rows = [hero, ...cards].map(content => `<tr><td style="padding:0 0 10px">${content}</td></tr>`).join('');
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;background:${palette.canvas};color:${palette.ink};font-family:Arial,Helvetica,sans-serif">
    ${table(`<tr><td align="center" style="padding:14px 12px">${table(`<tr><td style="padding:7px 4px 15px;text-align:left">
    <strong style="font-size:20px;letter-spacing:1px">VISTRA</strong><span style="font-size:13px;color:#555460">&nbsp;&nbsp; Visi dan Strategi</span>
    </td></tr>${rows}<tr><td style="padding:7px 4px 14px;font-size:12px;color:#555460;line-height:1.5;text-align:left">Tim VISTRA</td></tr>`,
    'max-width:600px;text-align:left;font-family:Arial,Helvetica,sans-serif;color:#202126')}` + '</td></tr>', 'background:#F5F4F0')}
  </body></html>`;
};"""

EXECUTION_HISTORY = {
    'saveDataSuccessExecution': 'all',
    'saveDataErrorExecution': 'all',
    'saveManualExecutions': False,
    'saveExecutionProgress': False,
}
