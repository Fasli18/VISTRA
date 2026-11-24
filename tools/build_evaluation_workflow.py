#!/usr/bin/env python3
"""Generate an inactive import artifact without credentials by default."""
import json
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
VALIDATE=r'''
const b=$json.body;
const keys=['event','event_id','result_id','umkm_id','period_id','email','umkm_name','period_name','score_on_5','health_category','factors'];
if (!b || Object.keys(b).length!==keys.length || keys.some(k=>!(k in b)) || b.event!=='evaluation.published') throw Error('Invalid envelope');
for (const k of ['result_id','umkm_id','period_id']) if (!Number.isInteger(b[k]) || b[k]<1 || b[k]>4294967295) throw Error('Invalid ID');
if(b.event_id!==`vistra.evaluation.published:${b.result_id}`) throw Error('Invalid event ID');
for(const [k,max] of [['email',180],['umkm_name',150],['period_name',180]]) if(typeof b[k]!=='string'||!b[k].trim()||b[k]!==b[k].trim()||[...b[k]].length>max||/[\x00-\x1f\x7f-\x9f]/.test(b[k])) throw Error('Invalid text');
if(!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(b.email)) throw Error('Invalid email');
if(typeof b.score_on_5!=='number'||!Number.isFinite(b.score_on_5)||b.score_on_5<0||b.score_on_5>5||!['SANGAT BAIK','BAIK','CUKUP','PERLU PERHATIAN'].includes(b.health_category)) throw Error('Invalid official result');
const factors=['INS','OV','LDI','WEQ','OPS','ECT'];
if(!b.factors||Object.keys(b.factors).length!==6||factors.some(k=>typeof b.factors[k]!=='number'||!Number.isFinite(b.factors[k])||b.factors[k]<0||b.factors[k]>1)) throw Error('Invalid factors');
return [{json:b}];
'''
PROMPT='''={{ JSON.stringify({prompt:'Anda analis VISTRA. Analisis hasil RESMI berikut tanpa menghitung ulang skor, bobot, atau kategori. Jangan mengarang fakta usaha atau menjanjikan keberhasilan. Jawab HANYA JSON valid dengan analysis (teks Indonesia 1 paragraf, maksimal 1500 karakter) dan recommendations (array TEPAT 3 saran strategis praktis, masing-masing maksimal 500 karakter). Tidak ada HTML atau markdown. Data resmi: '+JSON.stringify({score_on_5:$json.score_on_5,health_category:$json.health_category,factors:$json.factors})}) }}'''
RENDER=r'''
const b=$('Validate Official Result').first().json;
if(typeof $json.reply!=='string'||$json.reply.length>5000) throw Error('Invalid AI reply');
const ai=JSON.parse($json.reply);
if(!ai||Object.keys(ai).sort().join(',')!=='analysis,recommendations'||typeof ai.analysis!=='string'||!ai.analysis.trim()||ai.analysis.length>1500||!Array.isArray(ai.recommendations)||ai.recommendations.length!==3||ai.recommendations.some(v=>typeof v!=='string'||!v.trim()||v.length>500)) throw Error('Invalid AI analysis');
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rows=['INS','OV','LDI','WEQ','OPS','ECT'].map(k=>`<tr><td style="padding:8px;border-bottom:1px solid #ddd">${k}</td><td style="padding:8px;border-bottom:1px solid #ddd">${(b.factors[k]*5).toFixed(2)} / 5</td></tr>`).join('');
const html=`<!doctype html><html lang="id"><body style="margin:0;background:#f2f4f7;font-family:Arial,sans-serif;color:#172337"><main style="max-width:640px;margin:24px auto;background:white;padding:28px"><p style="color:#145b63;font-weight:bold">VISTRA · Visi dan Strategi</p><h1 style="font-size:24px">Laporan kesehatan UMKM</h1><p>${esc(b.umkm_name)}<br>Periode: ${esc(b.period_name)}</p><h2>${b.score_on_5.toFixed(2)} / 5 — ${esc(b.health_category)}</h2><p>Skor dan kategori resmi VISTRA pada publikasi pertama hasil ini.</p><table style="width:100%;border-collapse:collapse"><caption>Enam faktor evaluasi</caption><thead><tr><th scope="col">Faktor</th><th scope="col">Skor</th></tr></thead><tbody>${rows}</tbody></table><h2 style="font-size:20px">Analisis kondisi usaha</h2><p>${esc(ai.analysis)}</p><h2 style="font-size:20px">Tiga rekomendasi strategis</h2><ol>${ai.recommendations.map(v=>`<li style="margin:12px 0">${esc(v)}</li>`).join('')}</ol><p style="font-size:13px;color:#526075">Analisis AI merupakan saran pendamping. Skor resmi dihitung oleh VISTRA. Hasil terbaru tersedia pada dashboard Anda.</p><p>Tim VISTRA</p></main></body></html>`;
return [{json:{email:b.email,subject:'Hasil Evaluasi Kesehatan UMKM VISTRA - '+b.period_name,html}}];
'''

def workflow():
    nodes=[
      {'name':'Webhook Evaluation','webhookId':'vistra-evaluation','type':'n8n-nodes-base.webhook','typeVersion':2.1,'parameters':{'httpMethod':'POST','path':'vistra-evaluation','authentication':'headerAuth','responseMode':'onReceived','options':{'responseCode':{'values':{'responseCode':202}}}}},
      {'name':'Validate Official Result','type':'n8n-nodes-base.code','typeVersion':2,'parameters':{'jsCode':VALIDATE}},
      {'name':'Hermes Analysis','type':'n8n-nodes-base.httpRequest','typeVersion':4.2,'parameters':{'method':'POST','url':'http://host.docker.internal:8787/ask','sendBody':True,'specifyBody':'json','jsonBody':PROMPT,'options':{'timeout':90000,'response':{'response':{'responseFormat':'json'}}}}},
      {'name':'Render VISTRA Email','type':'n8n-nodes-base.code','typeVersion':2,'parameters':{'jsCode':RENDER}},
      {'name':'Gmail Evaluation','type':'n8n-nodes-base.gmail','typeVersion':2.2,'parameters':{'authentication':'oAuth2','resource':'message','operation':'send','sendTo':'={{ $json.email }}','subject':'={{ $json.subject }}','emailType':'html','message':'={{ $json.html }}','options':{'appendAttribution':False}}}
    ]
    for i,n in enumerate(nodes):n.update(id='evaluation-'+str(i),position=[240+i*240,300],retryOnFail=False)
    return {'id':'b46e03a9-781f-4bc6-ae99-0be03741c802','name':'VISTRA - 2. Hasil Evaluasi (Hermes + Gmail)','active':False,'nodes':nodes,'connections':{a['name']:{'main':[[{'node':b['name'],'type':'main','index':0}]]} for a,b in zip(nodes,nodes[1:])},'settings':{'executionOrder':'v1','executionTimeout':150,'saveDataSuccessExecution':'none','saveDataErrorExecution':'none','saveManualExecutions':False,'saveExecutionProgress':False},'pinData':{}}

if __name__=='__main__':
    (ROOT/'deployment/n8n/vistra-evaluation.json').write_text(json.dumps(workflow(),ensure_ascii=False,indent=2)+'\n')
