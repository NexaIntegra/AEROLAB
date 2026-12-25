import unittest
from meshy import Meshy
class Adapter(unittest.TestCase):
    def test_adapter_contract(self):
        provider=Meshy()
        calls=[]
        def sample(path,body=None):
            calls.append((path,body))
            return {'id':'a','result':'b','status':'IN_PROGRESS','progress':50}
        provider.call=sample
        self.assertEqual(provider.start({'prompt':'aircraft'})['task'],'text/a')
        self.assertEqual(provider.start({'image':'data:image/png;base64,AA=='})['task'],'image/b')
        self.assertEqual(provider.poll('text/a'),{'progress':50})
        self.assertEqual(calls[-1][0],'v2/tasks/a')
        with self.assertRaises(ValueError):provider.poll('text/../../invalid')
