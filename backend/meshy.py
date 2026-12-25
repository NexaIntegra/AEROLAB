import json,re,urllib.request,urllib.parse
class Meshy:
    def __init__(self): self.key=''
    def call(self,path,body=None):
        if not self.key: raise ValueError('Configure Meshy first')
        req=urllib.request.Request('https://api.meshy.ai/openapi/'+path,
            None if body is None else json.dumps(body).encode(),
            {'Authorization':'Bearer '+self.key,'Content-Type':'application/json'})
        with urllib.request.urlopen(req,timeout=40) as res: return json.load(res)
    def start(self,d):
        if d.get('image'):
            if not re.match('^data:image/(png|jpeg);base64,',d['image']): raise ValueError('Expected PNG/JPEG')
            r=self.call('v1/image-to-3d',dict(image_url=d['image'],should_texture=False))
            return {'task':'image/'+r['result']}
        if not 1<=len(d['prompt'].strip())<=600: raise ValueError('Enter 1–600 characters')
        r=self.call('v2/text-to-3d',dict(prompt=d['prompt'],should_texture=False))
        return {'task':'text/'+r['id']}
    def poll(self,name):
        if not re.fullmatch(r'(text|image)/[a-zA-Z0-9_-]+',name): raise ValueError('Invalid task')
        kind,tid=name.split('/')
        r=self.call(('v2/tasks/' if kind=='text' else 'v1/image-to-3d/')+tid)
        if r['status'] in ('PENDING','IN_PROGRESS'):return {'progress':r.get('progress',0)}
        if r['status']!='SUCCEEDED':raise ValueError('Generation failed or expired')
        url=(r.get('output') or r)['model_urls']['glb']
        if urllib.parse.urlsplit(url).hostname!='assets.meshy.ai' or not url.startswith('https://'):raise ValueError('Unexpected asset host')
        with urllib.request.urlopen(url,timeout=90) as f: data=f.read(80000001)
        if len(data)>80000000 or not data.startswith(b'glTF'):raise ValueError('Invalid or oversized GLB')
        return data
