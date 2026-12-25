import unittest, math
from solvers import vlm,fem,performance
wing=dict(span=10,chord=1,taper=1,alpha=5,sweep=0,twist=0,dihedral=0,speed=50)
class Tests(unittest.TestCase):
 def test_wing(self):
    self.assertEqual(vlm(dict(wing,alpha=0))['metrics']['CL'],0)
    result=vlm(wing)['metrics']
    self.assertTrue(.38<result['CL']<.5,result)
    self.assertTrue(.8<result['Span efficiency']<1.08,result)
    self.assertAlmostEqual(result['CL'],vlm(wing,80)['metrics']['CL'],delta=.01)
 def test_beam(self):
    m=fem(dict(wing,E=70,force=500,breadth=.25,depth=.15))['metrics']
    self.assertAlmostEqual(m['Max deflection mm'],1000*500*125/(3*70e9*.25*.15**3/12),6)
    self.assertAlmostEqual(m['Max von Mises MPa'],6*500*5/(.25*.15**2)/1e6,6)
 def test_performance(self):
    d=dict(wing,mass=900,clmax=1.5,efficiency=.85,cd0=.023,fuel=180,tsfc=17,total=6)
    m=performance(d)['metrics']
    self.assertAlmostEqual(.5*1.225*m['Stall m/s']**2*10*1.5,900*9.80665)
    self.assertNotIn('Jet range km',performance(dict(d,speed=10))['metrics'])
    with self.assertRaises(ValueError):performance(dict(d,span=-1))
if __name__=='__main__':unittest.main()
