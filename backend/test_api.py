from io import BytesIO
import json, unittest
from server import Handler,dispatch,ai
from test_numeric import wing

class Requests(unittest.TestCase):
 def request(self,origin,route,payload):
    h=object.__new__(Handler)
    raw=json.dumps(payload).encode()
    h.headers={'Host':'127.0.0.1:8765','Origin':origin,'X-Aerolab':'1','Content-Length':str(len(raw))}
    h.path='/api/'+route
    h.rfile=BytesIO(raw)
    h.wfile=BytesIO()
    h.send_response=lambda status:setattr(h,'code',status)
    h.send_header=lambda *a:None
    h.end_headers=lambda:None
    h.do_POST()
    return h.code,json.loads(h.wfile.getvalue())
 def test_local(self):
    origin='http://127.0.0.1:8765'
    self.assertEqual(self.request('https://example.org','key',{'key':'ignored'})[0],403)
    self.assertEqual(self.request(origin,'solve',{'solver':'CFD'})[0],400)
    status,body=self.request(origin,'solve',dict(wing,solver='VLM'))
    self.assertEqual(status,200)
    self.assertEqual(len(body['rows']),40)
    self.assertTrue(self.request(origin,'key',{'key':'test-only'})[1]=={'key':True})
    self.assertNotIn('test-only',str(dispatch('status',{})))
    self.request(origin,'key',{'key':''})
    self.assertFalse(ai.key)
