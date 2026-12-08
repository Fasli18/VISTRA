"""Official result envelope validation; never recomputes VISTRA scores."""
import math
import re

FACTORS = {'INS', 'OV', 'LDI', 'WEQ', 'OPS', 'ECT'}
SITE_URLS = {'http://localhost/VISTRA/': 'local', 'https://vistra-bi.freehosting.dev/': 'online'}
RECIPIENT_FIELDS = {'recipient_id', 'recipient_role', 'site_url'}
CATEGORIES = {'SANGAT BAIK', 'BAIK', 'CUKUP', 'PERLU PERHATIAN'}
FIELDS = {'event','event_id','result_id','umkm_id','period_id','email','umkm_name','period_name','score_on_5','health_category','factors'}

def validate_evaluation(data):
    if not isinstance(data, dict) or set(data) not in (FIELDS, FIELDS | RECIPIENT_FIELDS) or data['event'] != 'evaluation.published':
        raise ValueError('Invalid evaluation envelope')
    for key in ['result_id','umkm_id','period_id']:
        if type(data[key]) is not int or not 1 <= data[key] <= 4294967295:
            raise ValueError('Invalid evaluation ID')
    event_id = 'vistra.evaluation.published:%d' % data['result_id']
    if 'recipient_id' in data:
        recipient_id = data['recipient_id']
        if type(recipient_id) is not int or not 1 <= recipient_id <= 4294967295 \
                or data['recipient_role'] not in ('owner', 'employee') or data['site_url'] not in SITE_URLS:
            raise ValueError('Invalid evaluation recipient scope')
        event_id += f":{SITE_URLS[data['site_url']]}:{recipient_id}"
    if data['event_id'] != event_id:
        raise ValueError('Invalid evaluation event ID')
    for key, maximum in [('email',180),('umkm_name',150),('period_name',180)]:
        value=data[key]
        if not isinstance(value,str) or not 1 <= len(value) <= maximum or value != value.strip() or any(ord(c)<32 or 127<=ord(c)<=159 for c in value):
            raise ValueError('Invalid evaluation text')
    if not re.fullmatch(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}",data['email']):
        raise ValueError('Invalid recipient')
    def number(value,maximum):
        return type(value) in (float,int) and math.isfinite(value) and 0 <= value <= maximum
    if not number(data['score_on_5'],5) or data['health_category'] not in CATEGORIES:
        raise ValueError('Invalid official result')
    if not isinstance(data['factors'],dict) or set(data['factors']) != FACTORS or not all(number(v,1) for v in data['factors'].values()):
        raise ValueError('Invalid six factors')
    return dict(data,email=data['email'].lower())
