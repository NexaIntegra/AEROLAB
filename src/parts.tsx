import {Line} from '@react-three/drei'
import * as T from 'three'
import {section,type Part,type Project} from './model'
import {naca,type Pair} from './profile'

type Point=[number,number,number]
const rad=Math.PI/180
const white='#dce4ef',blue='#1f63dc',dark='#141f36',metal='#aebccd',steel='#66778e',rubber='#12161e',glass='#0d1b30'
const range=(n:number)=>Array.from({length:n},(_,i)=>i)

// Skin through a list of rings. Caps use their own vertices so the edges stay sharp.
function loft(rings:Point[][],cap=false){
 const g=new T.BufferGeometry(),n=rings[0].length,position=rings.flat(2),indices:number[]=[]
 rings.slice(1).forEach((_,i)=>range(n).forEach(j=>{
 const a=i*n+j,b=i*n+(j+1)%n;indices.push(a,b,a+n,b,b+n,a+n)
 }))
 if(cap)for(const [ring,flip] of [[rings[0],false],[rings[rings.length-1],true]] as const){
 const k=position.length/3;position.push(...ring.flat())
 for(let i=1;i<n-1;i++)indices.push(k,k+(flip?i+1:i),k+(flip?i:i+1))
 }
 g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(indices);g.computeVertexNormals();return g
}
// Body of revolution along X. Rows are [x, radius].
function revolve(rows:number[][],n=56){
 return loft(rows.map(([x,r])=>range(n).map((i):Point=>[x,r*Math.cos(i*2*Math.PI/n),r*Math.sin(i*2*Math.PI/n)])))
}
function mesh(g:T.BufferGeometry,color=white,metalness=.22,roughness=.34){
 return <mesh geometry={g} castShadow receiveShadow><meshStandardMaterial color={color} side={T.DoubleSide} metalness={metalness} roughness={roughness}/></mesh>
}
function rod(a:Point,b:Point,r:number,color=metal){
 const from=new T.Vector3(...a),to=new T.Vector3(...b),d=to.clone().sub(from),length=d.length()
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())
 return <mesh position={from.add(to).multiplyScalar(.5)} quaternion={q}><cylinderGeometry args={[r,r,length,14]}/><meshStandardMaterial color={color} metalness={.6} roughness={.3}/></mesh>
}

type Surface={root:Pair[],tip:Pair[],span:number,chord:number,sweep:number,taper:number,angle?:number,twist?:number,t?:number}
// Point at span fraction f for profile vertex j.
function at(s:Surface,f:number,j:number):Point{
 const [u,v]=s.root[j],c=s.chord*(1-f+f*s.taper),z=f*s.span,a=f*(s.twist??0)*rad
 const x=(u*(1-f)+s.tip[j][0]*f-.25)*c,y=(v*(1-f)+s.tip[j][1]*f)*c*(s.t??1)
 return [z*Math.tan(s.sweep*rad)+x*Math.cos(a)+y*Math.sin(a)+.25*c,z*Math.tan((s.angle??0)*rad)+y*Math.cos(a)-x*Math.sin(a),z]
}
const foil=(s:Surface)=>loft(range(33).map(i=>s.root.map((_,j)=>at(s,i/32,j))),true)
// Hinge line of a control surface, drawn just above the upper skin.
function hinge(s:Surface,from:number,to:number,u:number){
 const upper=s.root.slice(0,(s.root.length+1)/2)
 const j=upper.reduce((best,p,i)=>Math.abs(p[0]-u)<Math.abs(upper[best][0]-u)?i:best,0)
 const points=range(9).map(i=>{const [x,y,z]=at(s,from+(to-from)*i/8,j);return [x,y+.015,z] as Point})
 const end=(f:number)=>range(j+1).reverse().map(k=>{const [x,y,z]=at(s,f,k);return [x,y+.015,z] as Point})
 return <Line points={[...end(from).reverse(),...points,...end(to)]} color={steel} lineWidth={1.2}/>
}
function winglet(s:Surface){
 const ct=s.chord*s.taper,height=Math.min(ct*1.25,s.span*.13),[x0,y0]=[s.span*Math.tan(s.sweep*rad),s.span*Math.tan((s.angle??0)*rad)]
 const profile=naca('0010'),a=(s.twist??0)*rad
 return loft(range(21).map(i=>{
 const f=i/20,c=ct*(1-.68*f),cant=78*rad*Math.min(1,f*2.2)
 return profile.map(([u,v]):Point=>{
 const x=(u-.25)*c,y=v*c,twisted=(1-f)*a
 const px=x*Math.cos(twisted)+y*Math.sin(twisted),py=y*Math.cos(twisted)-x*Math.sin(twisted)
 return [x0+.25*c+height*.85*f*f+px,y0+height*f**1.7+py*Math.cos(cant),s.span+height*.55*f-py*Math.sin(cant)]})
 }),true)
}

// Fuselage cross-section at fraction u of its length.
function hull(b:NonNullable<Project['parts']['Fuselage']>){
 const L=b.length,N=b.nose/100,C=b.cone/100
 return (u:number)=>{
 const n=Math.max(0,1-u/N),c=Math.max(0,1-(1-u)/C),f=Math.pow(Math.max(0,1-n*n),.56)*(1-c*c*(1.82-.85*c))
 return {x:(u-.5)*L,r:b.width/2*f,h:b.height/2*f,y:b.height/2*(.54*c*c-.22*n*n)}
 }
}
// Point on the skin. Angle is measured from the top towards +Z.
function skin(b:NonNullable<Project['parts']['Fuselage']>,u:number,angle:number,lift=1.006):Point{
 const s=hull(b)(u)
 return [s.x,s.y+s.h*lift*Math.cos(angle*rad),s.r*lift*Math.sin(angle*rad)]
}
// Curved panel lying on the skin, given four corners as [fraction, angle].
function panel(b:NonNullable<Project['parts']['Fuselage']>,[p,q,r,s]:Pair[],lift=1.008){
 const mix=(a:Pair,c:Pair,t:number):Pair=>[a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t]
 const n=14,positions:number[]=[],indices:number[]=[]
 for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
 const [u,a]=mix(mix(p,q,i/n),mix(s,r,i/n),j/n);positions.push(...skin(b,u,a,lift))
 }
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){const k=i*(n+1)+j;indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g
}
function fuselage(b:NonNullable<Project['parts']['Fuselage']>){
 const L=b.length,N=b.nose/100,C=b.cone/100,section=hull(b)
 const rings=range(161).map(i=>{const s=section(i/160);return range(72).map((j):Point=>[s.x,s.y+s.h*Math.cos(j*Math.PI/36),s.r*Math.sin(j*Math.PI/36)])})
 const start=N+.025,end=1-C-.01,windows=Math.max(0,Math.floor((end-start)*L/.62))
 const window=(u:number,side:number)=>{
 const w=.13/L,a=side*73,n=16,positions=skin(b,u,a,1.009) as number[],indices:number[]=[]
 for(let i=0;i<n;i++){
 const t=i*2*Math.PI/n,c=Math.cos(t),d=Math.sin(t)
 positions.push(...skin(b,u+w*Math.sign(c)*Math.abs(c)**.6,a+8*Math.sign(d)*Math.abs(d)**.6,1.009))
 indices.push(0,i+1,(i+1)%n+1)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();return g
 }
 const door=(u:number,side:number)=>{
 const w=.42/L
 const corners:Pair[]=[[u-w,side*58],[u+w,side*58],[u+w,side*112],[u-w,side*112],[u-w,side*58]]
 const points=corners.slice(1).flatMap((c,i)=>range(9).map(k=>skin(b,corners[i][0]+(c[0]-corners[i][0])*k/8,corners[i][1]+(c[1]-corners[i][1])*k/8,1.012)))
 return <Line points={points} color={steel} lineWidth={1}/>
 }
 return <>{mesh(loft(rings))}
 {[-1,1].map(side=><group key={side}>
 {mesh(panel(b,[[N*.34,side*3],[N*.56,side*3],[N*.66,side*31],[N*.4,side*27]]),glass,.75,.08)}
 {mesh(panel(b,[[N*.42,side*31],[N*.67,side*35],[N*.8,side*55],[N*.57,side*53]]),glass,.75,.08)}
 {mesh(panel(b,[[N*.72,side*38],[N*.94,side*46],[N*.94,side*59],[N*.83,side*58]]),glass,.75,.08)}
 {mesh(panel(b,[[N*.8,side*92],[1-C*.55,side*78],[1-C*.55,side*86],[N*.8,side*101]]),blue)}
 {range(windows).map(i=><group key={i}>{mesh(window(start+(i+.5)*(end-start)/windows,side),glass,.6,.15)}</group>)}
 {door(N+.005,side)}{door(1-C+.02,side)}
 </group>)}</>
}
function wings(p:Project,w:NonNullable<Project['parts']['Wings']>){
 const s:Surface={root:section(p,w.root),tip:section(p,w.tip),span:w.span/2,chord:w.chord,sweep:w.sweep,taper:w.taper,angle:w.dihedral,twist:w.twist,t:w.thickness}
 const b=p.parts.Fuselage
 return <>{[-1,1].map(side=><group key={side} position={[w.x,w.y,0]} scale={[1,1,side]}>
 {mesh(foil(s))}
 {mesh(winglet(s),blue)}
 {hinge(s,.13,.62,.74)}{hinge(s,.65,.93,.76)}
 {[.22,.42,.6].map(f=>{const c=w.chord*(1-f+f*w.taper),[x,y,z]=at(s,f,96);return <mesh key={f} position={[x+c*.22,y-.04,z]} scale={[c*.34,Math.min(.2,c*.055),Math.min(.17,c*.045)]}><sphereGeometry args={[1,24,12]}/><meshStandardMaterial color={metal} metalness={.3} roughness={.35}/></mesh>})}
 <mesh position={at(s,.995,64)}><sphereGeometry args={[.09,12,8]}/><meshStandardMaterial color={side>0?'#22e07a':'#ff3b3b'} emissive={side>0?'#22e07a':'#ff3b3b'} emissiveIntensity={1.4}/></mesh>
 </group>)}
 {b&&Math.abs(w.y)<b.height/2+.3&&<mesh position={[w.x+w.chord*.52,w.y-.12,0]} scale={[w.chord*.82,Math.min(b.height*.2,.75),b.width*.53]}><sphereGeometry args={[1,48,24]}/><meshStandardMaterial color={white} metalness={.22} roughness={.34}/></mesh>}</>
}
function tail(t:NonNullable<Project['parts']['Tail']>){
 const a=naca('0012'),tee=t.type==='T-tail'
 const fin:Surface={root:a,tip:a,span:t.height,chord:t.chord,sweep:36,taper:.36}
 const stab:Surface={root:a,tip:a,span:t.span/2,chord:t.chord*(tee?.6:.73),sweep:29,taper:.36,angle:tee?-1:5}
 return <group position={[t.x,t.y,0]}>
 <group rotation={[-Math.PI/2,0,0]}>{mesh(foil(fin),blue)}
 {[1,-1].map(side=><group key={side} scale={[1,side,1]}>{hinge(fin,.08,.92,.68)}</group>)}</group>
 {[-1,1].map(side=><group key={side} scale={[1,1,side]} position={tee?[t.height*Math.tan(36*rad),t.height,0]:[t.chord*.2,0,0]}>{mesh(foil(stab))}{hinge(stab,.08,.92,.7)}</group>)}
 {tee&&<mesh position={[t.height*Math.tan(36*rad)+t.chord*.24,t.height,0]} scale={[t.chord*.34,.2,.2]}><sphereGeometry args={[1,24,12]}/><meshStandardMaterial color={blue}/></mesh>}
 </group>
}
// One engine drawn in unit space: length 1 along X, radius 1.
function nacelle(fan:boolean){
 const blades=fan?24:36,a=naca('0010')
 const blade=loft(range(9).map(i=>{
 const f=i/8,radius=.16+f*.6,twist=(28+32*f)*rad,chord=.07+.035*f
 return a.map(([u,v]):Point=>{const x=(u-.5)*chord,z=v*chord*2.4;return [.1+x*Math.cos(twist)-z*Math.sin(twist)*.5,radius,x*Math.sin(twist)*3+z*Math.cos(twist)*.5]})
 }),true)
 return <>
 {mesh(revolve([[.05,.99],[.14,1.03],[.3,1.04],[.48,1.01],[.62,.93],[.7,.86],[.69,.83],[.55,.84],[.4,.8]]),fan?blue:white)}
 {mesh(revolve([[.05,.99],[.012,.95],[0,.9],[.012,.85],[.05,.82]]),metal,.85,.18)}
 {mesh(revolve([[.05,.82],[.1,.79],[.2,.8],[.4,.8]]),steel,.5,.4)}
 {mesh(revolve([[.19,0],[.19,.8]]),dark,.3,.6)}
 {range(blades).map(i=><group key={i} rotation={[i*2*Math.PI/blades,0,0]}>{mesh(blade,metal,.75,.28)}</group>)}
 {mesh(revolve([[-.015,0],[0,.06],[.045,.14],[.1,.19],[.17,.2]]),white,.5,.25)}
 {mesh(revolve([[.55,.62],[.72,.6],[.88,.47],[.86,.43],[.72,.45]]),metal,.8,.3)}
 {mesh(revolve([[.72,.34],[.86,.27],[1.04,.02],[1.06,0]]),steel,.8,.35)}
 {mesh(revolve([[.68,0],[.68,.6]]),dark,.3,.7)}
 </>
}
function engines(p:Project,e:NonNullable<Project['parts']['Engines']>){
 const w=p.parts.Wings,r=e.diameter/2
 return [-1,1].map(side=><group key={side}>{range(e.pairs).map(i=>{
 const x=e.x+i*1.4,z=e.z+i*e.diameter*1.85,half=(w?.span??0)/2,f=half?Math.min(1,z/half):0
 const wingY=w?w.y+z*Math.tan(w.dihedral*rad):0,wingX=w?w.x+z*Math.tan(w.sweep*rad):0,c=w?w.chord*(1-f+f*w.taper):0
 const under=!!w&&z<half&&wingY>e.y+r*.6&&Math.abs(wingX-x)<e.length+c
 const top=e.y+r*.9,pylon=under&&loft([[top,x+e.length*.2,x+e.length*.82,.11],[wingY-.04,Math.max(x+e.length*.3,wingX+c*.08),wingX+c*.55,.09]].map(([y,front,back,t])=>naca('0010',24).map(([u,v]):Point=>[front+(back-front)*u,y,side*z+v*(t/.1)*(back-front)*.35])),true)
 return <group key={i}>
 <group position={[x,e.y,side*z]} scale={[e.length,r,r]}>{nacelle(e.type==='Turbofan')}</group>
 {pylon&&mesh(pylon,metal,.3,.35)}
 </group>})}</group>)
}
function wheel(radius:number){
 return <>
 <mesh><torusGeometry args={[radius*.72,radius*.28,20,44]}/><meshStandardMaterial color={rubber} roughness={.9}/></mesh>
 <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[radius*.5,radius*.5,radius*.34,32]}/><meshStandardMaterial color={metal} metalness={.8} roughness={.25}/></mesh>
 <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[radius*.16,radius*.16,radius*.48,20]}/><meshStandardMaterial color={steel} metalness={.7} roughness={.3}/></mesh>
 </>
}
function gear(p:Project,l:NonNullable<Project['parts']['Gear']>){
 const nose=-(p.parts.Fuselage?.length??24)*.32,h=l.height
 return [{x:l.x,z:l.track/2},{x:l.x,z:-l.track/2},{x:nose,z:0}].map(({x,z},i)=>{
 const main=i<2,r=l.radius*(main?1:.78),lean=main?-Math.sign(z):0,y=main?0:l.radius*.22-h*.02
 const bottom=-h-(l.radius-r)
 return <group key={i} position={[x,0,z]}>
 {rod([0,y,0],[0,bottom+h*.36,0],.14,white)}
 {rod([0,bottom+h*.4,0],[0,bottom,0],.085)}
 {rod([0,bottom+h*.55,0],main?[0,-h*.08,lean*h*.32]:[h*.32,-h*.08,0],.055,steel)}
 {rod([.13,bottom+h*.36,0],[.34,bottom+h*.21,0],.035,steel)}{rod([.34,bottom+h*.21,0],[.09,bottom+h*.05,0],.035,steel)}
 {rod([0,bottom,-r*.62],[0,bottom,r*.62],.07,steel)}
 {[-1,1].map(s=><group key={s} position={[0,bottom,s*r*.48]}>{wheel(r)}</group>)}
 <mesh position={[0,-h*.3,main?-lean*.24:.3]}><boxGeometry args={[r*1.7,h*.34,.045]}/><meshStandardMaterial color={white} metalness={.22} roughness={.34}/></mesh>
 </group>})
}
export function shape(p:Project,k:Part){
 const {Wings:w,Fuselage:b,Tail:t,Engines:e,Gear:l}=p.parts
 if(k==='Fuselage'&&b)return fuselage(b)
 if(k==='Wings'&&w)return wings(p,w)
 if(k==='Tail'&&t)return tail(t)
 if(k==='Engines'&&e)return engines(p,e)
 if(k==='Gear'&&l&&l.type==='Extended')return gear(p,l)
 return null
}
