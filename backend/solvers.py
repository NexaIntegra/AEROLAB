"""SI units. Wing-local axes: downstream, spanwise, up."""
import numpy as np
import os, shutil, subprocess, tempfile, math
from pathlib import Path

def value(d,k,lo,hi):
    x=float(d[k])
    if not lo<=x<=hi: raise ValueError(f'{k} must be in [{lo}, {hi}]')
    return x

def wing(d):
    return value(d,'span',2,70),value(d,'chord',.4,14),value(d,'taper',.1,1)

def xfoil(d):
    binary=shutil.which('xfoil')
    if not binary: raise ValueError('XFOIL unavailable')
    points=np.asarray(d['points'],float)
    if points.shape!=(129,2) or not np.isfinite(points).all() or abs(points).max()>2: raise ValueError('Invalid profile')
    re=value(d,'re',50000,30000000)
    with tempfile.TemporaryDirectory() as folder:
        np.savetxt(Path(folder)/'profile.dat',points,header='Wing',comments='')
        cmd=f'PLOP\nG\n\nLOAD profile.dat\nPANE\nOPER\nVISC {re}\nITER 160\nPACC\npolar.txt\n\nASEQ -4 12 1\nPACC\n\nQUIT\n'
        subprocess.run([binary],input=cmd,text=True,cwd=folder,timeout=75,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
        rows=[]
        for line in (Path(folder)/'polar.txt').read_text().splitlines():
            try: a,l,c,_,m=map(float,line.split()[:5])
            except ValueError: continue
            if c>0 and all(map(math.isfinite,(a,l,c,m))): rows.append([a,l,c,m,l/c])
        if not rows: raise ValueError('No converged points')
        return dict(status=f'{len(rows)}/17 polar points returned; missing points unresolved',columns=['α °','CL','CD','CM','L/D'],rows=rows,metrics={'Re':re})

def segment(a,b,p):
    r=p-a;s=p-b;cross=np.cross(r,s)
    return cross*(np.sum((b-a)*(r/np.linalg.norm(r,axis=-1,keepdims=True)-s/np.linalg.norm(s,axis=-1,keepdims=True)),axis=-1)/(4*np.pi*np.sum(cross**2,axis=-1)))[...,None]

def vlm(d,n=40):
    span,c,t=wing(d)
    alpha=np.radians(value(d,'alpha',-10,12))
    sweep,dihedral,twist=[np.radians(value(d,k,-25,60)) for k in ['sweep','dihedral','twist']]
    v=value(d,'speed',1,100)
    y=np.linspace(-span/2,span/2,n+1)
    mid=(y[:-1]+y[1:])/2
    def line(y,f):
        return np.stack([abs(y)*np.tan(sweep)+f*c*(1-(1-t)*abs(y)*2/span),y,abs(y)*np.tan(dihedral)],axis=1)
    bound=line(y,.25)
    a,b=bound[:-1],bound[1:]
    p=line(mid,.75)[:,None,:]
    wake=np.array([span*500,0,0])
    vel=segment(a+wake,a,p)+segment(a,b,p)+segment(b,b+wake,p)
    incidence=twist*abs(mid)*2/span
    normal=np.stack([np.sin(incidence),-np.sign(mid)*np.tan(dihedral),np.cos(incidence)],axis=1)
    M=np.einsum('ijk,ik->ij',vel,normal)
    rhs=-normal@np.array([v*np.cos(alpha),0,v*np.sin(alpha)])
    g=np.linalg.solve(M,rhs)
    area=span*c*(1+t)/2
    cl=2*sum(g)*span/n/(v*area)
    # Trefftz plane: half far-wake induced velocity, straight streamwise legs.
    delta=mid[:,None]-y[None,:]
    dz=(abs(mid[:,None])-abs(y[None,:]))*np.tan(dihedral)
    w=-((delta+np.sign(mid[:,None])*np.tan(dihedral)*dz)/(delta**2+dz**2))@np.diff(np.r_[0,g,0])/(4*np.pi)
    cd=-2*np.dot(g,w)*span/n/(v*v*area)
    residual=np.linalg.norm(M@g-rhs,np.inf)
    if residual>1e-6: raise ValueError('Residual too large')
    metrics={'CL':cl,'CDi':cd,'Residual m/s':residual}
    if cd>1e-10: metrics['Span efficiency']=cl**2/(np.pi*(span**2/area)*cd)
    return dict(status=f'Direct solve · {n} horseshoes · no mesh convergence study',metrics=metrics,columns=['Span m','Lift N/m','Γ m²/s'],rows=np.stack([mid,1.225*v*g,g],axis=1).tolist())

def fem(d,n=20):
    # Euler-Bernoulli, two DOFs per node, rectangular cantilever, tip force
    L=value(d,'span',2,70)/2
    E=value(d,'E',1,500)*1e9
    b=value(d,'breadth',.01,4);h=value(d,'depth',.01,2)
    F=value(d,'force',1,1e7);I=b*h**3/12
    l=L/n
    k=E*I/l**3*np.array([[12,6*l,-12,6*l],[6*l,4*l*l,-6*l,2*l*l],[-12,-6*l,12,-6*l],[6*l,2*l*l,-6*l,4*l*l]])
    K=np.zeros((2*n+2,2*n+2))
    for i in range(n): K[2*i:2*i+4,2*i:2*i+4]+=k
    f=np.zeros(2*n);f[-2]=F
    u=np.linalg.solve(K[2:,2:],f)
    residual=np.linalg.norm(K[2:,2:]@u-f,np.inf)/F
    if residual>1e-5: raise ValueError('Unstable solve')
    q=np.r_[0,0,u]
    moments=[(k@q[2*i:2*i+4])[1] for i in range(n)]+[0]
    stress=abs(np.asarray(moments))*h/(2*I)
    status='Direct · 20 beam elements · clamped root, tip load'
    if u[-2]>.05*L or L/h<10: status+=' · WARNING: check small displacement and slenderness'
    return dict(status=status,metrics={'Max deflection mm':u[-2]*1000,'Max von Mises MPa':stress.max()/1e6,'Relative residual':residual},columns=['Station m','Deflection mm','Uniaxial MPa','Strain μɛ'],rows=np.stack([np.linspace(0,L,n+1),q[::2]*1000,stress/1e6,stress/E*1e6],axis=1).tolist())

def performance(d):
    span,c,t=wing(d);S=span*c*(1+t)/2
    m=value(d,'mass',1,1e6);W=m*9.80665
    clmax=value(d,'clmax',.1,4);V=value(d,'speed',1,250)
    eta=value(d,'efficiency',.2,1);cd0=value(d,'cd0',.001,.3)
    fuel=value(d,'fuel',0,m*.9);tsfc=value(d,'tsfc',1,100)
    thrust=value(d,'total',0,4000)*1000
    stall=math.sqrt(2*W/(1.225*S*clmax))
    def drag(v):
        q=.5*1.225*v*v
        cl=W/(q*S)
        return q*S*(cd0+cl*cl*S/(np.pi*eta*span**2))
    D=drag(V)
    metrics={'Area m²':S,'Loading N/m²':W/S,'T/W':thrust/W,'Stall m/s':stall,'Required CL':2*W/(1.225*V*V*S),'Drag N':D}
    status='Analytic · sea level · level flight'
    if V>=stall and thrust>=D: metrics['Jet range km']=V/(tsfc*1e-6*9.80665)*W/D*math.log(m/(m-fuel))/1000
    else: status+=' · infeasible at input speed; range omitted'
    return dict(status=status,metrics=metrics,columns=['Speed m/s','Required thrust N'],rows=[[v,drag(v)] for v in np.linspace(stall,max(stall*1.5,V),25)])
solvers={'XFOIL':xfoil,'VLM':vlm,'Beam FEM':fem,'Performance':performance}
