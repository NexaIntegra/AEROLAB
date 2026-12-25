import json,sys,subprocess,tempfile,shutil,re,importlib.util,os
from urllib.error import HTTPError
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from solvers import solvers
from meshy import Meshy

ROOT=Path(__file__).resolve().parent
ai=Meshy()
def dispatch(route,d):
    if route=='status':return dict(cad=bool(importlib.util.find_spec('gmsh')),xfoil=bool(shutil.which('xfoil')),key=bool(ai.key))
    if route=='solve':
        if d['solver'] not in solvers:raise ValueError('Unavailable solver')
        return solvers[d['solver']](d)
    if route=='key':
        if not re.fullmatch('[!-~]{0,500}',d['key']):raise ValueError('Invalid key format')
        ai.key=d['key']
        return {'key':bool(ai.key)}
    if route=='test':
        ai.call('v1/balance')
        return {'connected':True}
    if route=='generate':return ai.start(d)
    if route=='poll':return ai.poll(d['task'])
    raise ValueError('Unknown request')

def cad(raw,extension):
    with tempfile.TemporaryDirectory() as td:
        src=Path(td)/('part.'+extension);out=Path(td)/'model.stl'
        src.write_bytes(raw)
        subprocess.run([sys.executable,str(ROOT/'cad.py'),str(src),str(out)],cwd=td,timeout=90,check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        if out.stat().st_size>80000000:raise ValueError('CAD mesh too large')
        return out.read_bytes()

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT.parent/'dist'),**kwargs)
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('X-Content-Type-Options','nosniff')
        super().end_headers()
    def reply(self,obj,status=200):
        binary=isinstance(obj,bytes)
        data=obj if binary else json.dumps(obj,allow_nan=False).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/octet-stream' if binary else 'application/json')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_POST(self):
        if self.headers.get('Host')!='127.0.0.1:8765' or self.headers.get('Origin')!='http://127.0.0.1:8765' or self.headers.get('X-Aerolab')!='1' or not self.path.startswith('/api/'):
            return self.reply({'error':'Local origin required'},403)
        try:
            n=int(self.headers['Content-Length'])
            route=self.path[5:]
            if not 0<n<=(50000000 if route in ('step','iges') else 12000000):raise ValueError('Input size outside limits')
            raw=self.rfile.read(n)
            self.reply(cad(raw,route) if route in ('step','iges') else dispatch(route,json.loads(raw)))
        except HTTPError as e:self.reply({'error':f'Meshy HTTP {e.code}'},502)
        except ValueError as e:self.reply({'error':str(e)[:150]},400)
        except Exception as e:self.reply({'error':type(e).__name__+' · check inputs and local dependencies'},500)
if __name__=='__main__':
    print('AEROLAB single-user · http://127.0.0.1:8765')
    ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
