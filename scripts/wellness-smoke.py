"""CI-only: schema 2, pending routine and private daily logs through nginx/PostgreSQL."""
import datetime
import http.cookiejar
import json
import urllib.request

BASE='http://127.0.0.1:5088/api'
client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def post(path,body,method='POST'):
    request=urllib.request.Request(BASE+path,data=json.dumps(body).encode(),method=method,headers={'Content-Type':'application/json','X-Hub-Request':'1'})
    with client.open(request,timeout=15) as response: return json.load(response)
post('/auth/login',{'username':'fitness-ci','password':'fitness-ci-test-password-only'})
source={'schema_version':2,'import_mode':'create','plan':{'external_id':'ci-wellness','name':'Synthetic wellness','version':'1','timezone':'America/Costa_Rica','duration_weeks':12,'strength_clearance_pending':True,
    'days':[{'weekday':i,'title':'Pending','exercises':[{'id':'pending','name':'Strength fixture','sets':1,'category':'strength'}]} for i in range(1,8)],
    'temporary_days':[{'weekday':i,'title':'Temporary','exercises':[{'id':'walk','name':'Caminata suave','sets':1,'category':'cardio','image_key':'walking','duration_seconds':{'min':300,'max':600}}]} for i in range(1,8)],
    'nutrition':{'calories':{'min':1500,'max':1700},'water_liters':{'min':1.5,'max':2.5}},'source_document':{'original':'synthetic data only'}}}
p=post('/fitness/import/preview',source)
version=post('/fitness/import/confirm',{'document':p['document'],'expectedHash':p['expectedHash'],'confirm':True})
date=str((datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=6)).date())
session=post('/fitness/sessions',{'planId':version['planId'],'date':date})
assert session['planned']['exercises'][0]['id']=='walk'
entry=post('/fitness/plans/'+version['planId']+'/daily/'+date,{'revision':0,'values':{'waterLiters':0,'weightKg':80,'notes':'Synthetic values'}},'PUT')
assert entry['values']['calories'] is None and entry['values']['waterLiters']==0
assert entry['versionId']==version['id']
with client.open(BASE+'/fitness/plans/'+version['planId']+'/daily?from='+date+'&to='+date) as response: assert len(json.load(response))==1
with client.open('http://127.0.0.1:5088/exercise-guides/walking.png') as response: assert response.read(8)==b'\x89PNG\r\n\x1a\n'
print('Wellness v2 PostgreSQL/nginx import, temporary routine, null/zero diary and local illustration passed.')
