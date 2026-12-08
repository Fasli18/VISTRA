"""Shared Gmail-compatible components for the generated VISTRA workflows."""

COMPONENTS = r"""
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const palette = {canvas:'#F5F4F0', white:'#FFFFFF', ink:'#202126', indigo:'#5146D8', muted:'#555460', line:'#E6E2FA'};
const table = (rows, style = '') => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="${style}">${rows}</table>`;
const section = content => `<tr><td style="border-top:1px solid ${palette.line};padding:20px 0;overflow-wrap:break-word;word-wrap:break-word">${content}</td></tr>`;
const title = text => `<h2 style="margin:0 0 10px;font-size:18px;line-height:1.35;color:${palette.ink}">${text}</h2>`;
const body = text => `<p style="margin:0;font-size:15px;line-height:1.65">${text}</p>`;
const paragraphs = text => text.trim().split(/\r?\n\s*\n/).map((part, index) =>
  `<p style="margin:${index ? '12px 0 0' : '0'};font-size:15px;line-height:1.65">${esc(part).replace(/\r?\n/g, '<br>')}</p>`).join('');
const button = (text, url) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:16px"><tr><td bgcolor="${palette.indigo}" style="background-color:${palette.indigo};border-radius:5px"><a href="${esc(url)}" style="display:inline-block;padding:13px 18px;color:#FFFFFF;text-decoration:none;font-size:15px;line-height:20px;font-weight:700">${text}</a></td></tr></table>`;
const siteUrl = url => url === 'http://localhost/VISTRA/' || url === 'https://vistra-bi.freehosting.dev/' ? url : 'https://vistra-bi.freehosting.dev/';
const email = ({heading, subtitle, feature = '', sections}) => {
  const content = table(`
    <tr><td style="border-top:3px solid ${palette.indigo};padding:15px 0 15px;border-bottom:1px solid ${palette.line}">
      <strong style="font-size:19px;color:${palette.indigo}">VISTRA</strong><span style="font-size:13px;color:${palette.muted}">&nbsp;&nbsp; Visi dan Strategi</span>
    </td></tr>
    <tr><td style="padding:25px 0 22px;overflow-wrap:break-word;word-wrap:break-word">
      <h1 style="margin:0 0 9px;color:${palette.ink};font-family:Georgia,'Times New Roman',serif;font-size:32px;font-weight:normal;line-height:1.13">${heading}</h1>
      <p style="margin:0;color:${palette.muted};font-size:15px;line-height:1.5">${subtitle}</p>${feature}
    </td></tr>
    ${sections.map(section).join('')}
    <tr><td style="border-top:1px solid ${palette.line};padding:14px 0 2px;font-size:13px;color:${palette.muted};line-height:1.5">Tim VISTRA</td></tr>
  `);
  const surface = table(`<tr><td bgcolor="${palette.white}" style="padding:20px 24px;background-color:${palette.white}">${content}</td></tr>`,
    `max-width:580px;text-align:left;font-family:Arial,Helvetica,sans-serif;color:${palette.ink}`);
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;background-color:${palette.canvas};color:${palette.ink};font-family:Arial,Helvetica,sans-serif">
    ${table(`<tr><td align="center" bgcolor="${palette.canvas}" style="padding:14px 10px">${surface}</td></tr>`)}
  </body></html>`;
};"""

EXECUTION_HISTORY = {
    'saveDataSuccessExecution': 'all',
    'saveDataErrorExecution': 'all',
    'saveManualExecutions': False,
    'saveExecutionProgress': False,
}
