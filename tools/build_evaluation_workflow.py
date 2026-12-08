#!/usr/bin/env python3
"""Generate an inactive import artifact without credentials by default."""
import json
from pathlib import Path
from email_design import COMPONENTS, EXECUTION_HISTORY

ROOT=Path(__file__).resolve().parents[1]
VALIDATE=r'''
const b=$json.body;
const keys=['event','event_id','result_id','umkm_id','period_id','email','umkm_name','period_name','score_on_5','health_category','factors'];
const extra=['recipient_id','recipient_role','site_url'];
const individualized=b && 'recipient_id' in b;
if (individualized) keys.push(...extra);
if (!b || Object.keys(b).length!==keys.length || keys.some(k=>!(k in b)) || b.event!=='evaluation.published') throw Error('Invalid envelope');
for (const k of ['result_id','umkm_id','period_id']) if (!Number.isInteger(b[k]) || b[k]<1 || b[k]>4294967295) throw Error('Invalid ID');
let eventId=`vistra.evaluation.published:${b.result_id}`;
if (individualized) {
  if (!Number.isInteger(b.recipient_id) || b.recipient_id<1 || b.recipient_id>4294967295 ||
      !['owner','employee'].includes(b.recipient_role) ||
      !['http://localhost/VISTRA/','https://vistra-bi.freehosting.dev/'].includes(b.site_url)) throw Error('Invalid recipient scope');
  eventId += ':' + (b.site_url.startsWith('https:') ? 'online' : 'local') + ':' + b.recipient_id;
}
if (b.event_id!==eventId) throw Error('Invalid event ID');
for(const [k,max] of [['email',180],['umkm_name',150],['period_name',180]]) if(typeof b[k]!=='string'||!b[k].trim()||b[k]!==b[k].trim()||[...b[k]].length>max||/[\x00-\x1f\x7f-\x9f]/.test(b[k])) throw Error('Invalid text');
if(!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(b.email)) throw Error('Invalid email');
if(typeof b.score_on_5!=='number'||!Number.isFinite(b.score_on_5)||b.score_on_5<0||b.score_on_5>5||!['SANGAT BAIK','BAIK','CUKUP','PERLU PERHATIAN'].includes(b.health_category)) throw Error('Invalid official result');
const factors=['INS','OV','LDI','WEQ','OPS','ECT'];
if(!b.factors||Object.keys(b.factors).length!==6||factors.some(k=>typeof b.factors[k]!=='number'||!Number.isFinite(b.factors[k])||b.factors[k]<0||b.factors[k]>1)) throw Error('Invalid factors');
return [{json:b}];
'''
PROMPT='''={{ JSON.stringify({prompt:'Anda analis VISTRA. Analisis hasil RESMI berikut tanpa menghitung ulang skor, bobot, atau kategori. Jangan mengarang fakta usaha atau menjanjikan keberhasilan. Jawab HANYA JSON valid dengan analysis (teks Indonesia 1 paragraf, maksimal 1500 karakter) dan recommendations (array TEPAT 3 saran strategis praktis, masing-masing maksimal 500 karakter). Tidak ada HTML atau markdown. Arahkan saran sesuai peran penerima. '+($json.recipient_role==='employee'?'Untuk Karyawan, sarankan tindakan yang dapat dilakukan bersama tim tanpa kewenangan Owner. ':'Untuk Owner, sarankan prioritas yang dapat dikoordinasikan dengan tim. ')+'Data resmi: '+JSON.stringify({score_on_5:$json.score_on_5,health_category:$json.health_category,factors:$json.factors})}) }}'''
RENDER=COMPONENTS + r'''
const b=$('Validate Official Result').first().json;
const labels = {
  INS:'Sumber Daya Kelembagaan', OV:'Nilai Organisasi', LDI:'Keterlibatan Kepemimpinan',
  WEQ:'Kualitas Lingkungan Kerja', OPS:'Stabilitas Operasional', ECT:'Konektivitas Ekonomi',
};
const score = n => n.toFixed(2).replace('.', ',');
const factors = Object.entries(labels).map(([key, label]) => {
  const percentage = Math.round(b.factors[key] * 100);
  const fill = percentage > 0 ? `<td width="${percentage}%" bgcolor="${palette.indigo}" style="height:7px;font-size:1px;line-height:7px">&nbsp;</td>` : '';
  const track = percentage < 100 ? `<td bgcolor="${palette.lilac}" style="height:7px;font-size:1px;line-height:7px">&nbsp;</td>` : '';
  return `<tr><td style="padding:10px 0 4px;font-size:14px;line-height:1.4"><strong>${label}</strong></td>
    <td align="right" style="padding:10px 0 4px 8px;white-space:nowrap;font-size:14px;color:#4238B6">${score(b.factors[key]*5)} / 5</td></tr>
    <tr><td colspan="2" style="padding-bottom:5px">${table(`<tr>${fill}${track}</tr>`, 'table-layout:fixed')}</td></tr>`;
}).join('');
const employee = b.recipient_role === 'employee';
const summary = employee
  ? 'Laporan ini merangkum hasil gabungan UMKM untuk dibahas bersama tim.'
  : 'Hasil gabungan UMKM ini dapat Anda gunakan untuk menentukan prioritas bersama tim.';
let analysis;
if (typeof $json.reply === 'string' && $json.reply.length <= 5000) {
  try {
    const candidate = JSON.parse($json.reply);
    if (candidate && Object.keys(candidate).sort().join(',') === 'analysis,recommendations' &&
        typeof candidate.analysis === 'string' && candidate.analysis.trim() && candidate.analysis.length <= 1500 &&
        Array.isArray(candidate.recommendations) && candidate.recommendations.length === 3 &&
        candidate.recommendations.every(v => typeof v === 'string' && v.trim() && v.length <= 500)) {
      analysis = candidate;
    }
  } catch {}
}
const lowest = Object.keys(labels).reduce((a, k) => b.factors[k] < b.factors[a] ? k : a);
const fallback = [
  employee ? 'Diskusikan hasil faktor ' + labels[lowest] + ' dengan tim dan sampaikan usulan perbaikan.'
    : 'Tinjau faktor ' + labels[lowest] + ' bersama tim dan sepakati satu prioritas perbaikan.',
  employee ? 'Catat satu tindakan yang dapat Anda jalankan dalam pekerjaan sehari-hari.'
    : 'Tentukan penanggung jawab dan waktu untuk meninjau tindak lanjut.',
  'Bandingkan hasilnya pada evaluasi periode berikutnya.',
];
const recommendations = (analysis?.recommendations || fallback).map(v =>
  `<li style="padding:0 0 9px">${esc(v)}</li>`).join('');
const html = email({
  heading:'Hasil evaluasi resmi',
  subtitle:esc(b.umkm_name) + '<br>' + esc(b.period_name),
  feature:`<p style="margin:17px 0 9px;color:#FFFFFF;font-size:46px;line-height:1;font-weight:700;letter-spacing:-1px">${score(b.score_on_5)}
    <span style="font-size:19px;font-weight:400;letter-spacing:0">/ 5</span></p>
    <p style="margin:0"><strong style="display:inline-block;padding:5px 11px;border-radius:14px;background:${palette.lime};color:${palette.ink};font-size:13px">${esc(b.health_category)}</strong></p>`,
  cards:[
    card(title('Enam faktor evaluasi') + table(factors)),
    card(title('Ringkasan hasil') + body(summary) + (analysis ? '<div style="height:8px">&nbsp;</div>' + body(esc(analysis.analysis)) : ''), palette.lilac),
    card(title('Rekomendasi') +
      `<ol style="margin:0 0 5px;padding-left:22px;font-size:15px;line-height:1.55">${recommendations}</ol>` +
      (analysis ? '<p style="margin:0;font-size:13px;line-height:1.5;color:#555460">Analisis dan rekomendasi dari asisten VISTRA bersifat pendamping.</p>' : '')),
    card(button('Buka Dashboard VISTRA', siteUrl(b.site_url) + '?evaluasi=hasil'), palette.lime),
  ],
});
return [{json:{email:b.email,subject:'Hasil Evaluasi Kesehatan UMKM VISTRA - '+b.period_name,html}}];
'''

def workflow():
    nodes=[
      {'name':'Webhook Evaluation','webhookId':'vistra-evaluation','type':'n8n-nodes-base.webhook','typeVersion':2.1,'parameters':{'httpMethod':'POST','path':'vistra-evaluation','authentication':'headerAuth','responseMode':'onReceived','options':{'responseCode':{'values':{'responseCode':202}}}}},
      {'name':'Validate Official Result','type':'n8n-nodes-base.code','typeVersion':2,'parameters':{'jsCode':VALIDATE}},
      {'name':'Hermes Analysis','type':'n8n-nodes-base.httpRequest','typeVersion':4.2,'onError':'continueRegularOutput','parameters':{'method':'POST','url':'http://host.docker.internal:8787/ask','sendBody':True,'specifyBody':'json','jsonBody':PROMPT,'options':{'timeout':90000,'response':{'response':{'responseFormat':'json'}}}}},
      {'name':'Render VISTRA Email','type':'n8n-nodes-base.code','typeVersion':2,'parameters':{'jsCode':RENDER}},
      {'name':'Gmail Evaluation','type':'n8n-nodes-base.gmail','typeVersion':2.2,'parameters':{'authentication':'oAuth2','resource':'message','operation':'send','sendTo':'={{ $json.email }}','subject':'={{ $json.subject }}','emailType':'html','message':'={{ $json.html }}','options':{'appendAttribution':False}}}
    ]
    for i,n in enumerate(nodes):n.update(id='evaluation-'+str(i),position=[240+i*240,300],retryOnFail=False)
    return {'id':'b46e03a9-781f-4bc6-ae99-0be03741c802','name':'VISTRA - 2. Hasil Evaluasi (Hermes + Gmail)','active':False,'nodes':nodes,'connections':{a['name']:{'main':[[{'node':b['name'],'type':'main','index':0}]]} for a,b in zip(nodes,nodes[1:])},'settings':{'executionOrder':'v1','executionTimeout':150,**EXECUTION_HISTORY},'pinData':{}}

if __name__=='__main__':
    (ROOT/'deployment/n8n/vistra-evaluation.json').write_text(json.dumps(workflow(),ensure_ascii=False,indent=2)+'\n')
