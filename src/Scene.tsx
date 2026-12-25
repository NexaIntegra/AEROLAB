import {Canvas} from '@react-three/fiber'
import {OrbitControls,Grid,Bounds,useBounds} from '@react-three/drei'
import {useEffect,useMemo,useState} from 'react'
import * as T from 'three'
import {section,type Part,type Project} from './model'
import {naca,type Pair} from './profile'
import type {load} from './imports'
type Point=[number,number,number]
const rad=Math.PI/180, white='#cfdaea',blue='#226af0',dark='#13223b'
function loft(rings:Point[][],cap=false){
 const g=new T.BufferGeometry(),indices:number[]=[],n=rings[0].length
 rings.slice(1).forEach((_,i)=>rings[i].forEach((_,j)=>{
 const a=i*n+j,b=i*n+(j+1)%n;indices.push(a,b,a+n,b,b+n,a+n)
 }))
 if(cap)for(let i=1;i<n-1;i++){const k=(rings.length-1)*n;indices.push(0,i+1,i,k,k+i,k+i+1)}
 g.setAttribute('position',new T.Float32BufferAttribute(rings.flat(2),3));g.setIndex(indices);g.computeVertexNormals();return g
}
function shell(rows:number[][]){
 return loft(rows.map(([x,r,h=r,y=0])=>Array.from({length:48},(_,i):Point=>[x,y+h*Math.cos(i*Math.PI/24),r*Math.sin(i*Math.PI/24)])))
}
function foil(root:Pair[],tip:Pair[],span:number,chord:number,sweep:number,taper:number,angle=0,twist=0,t=1){
 return loft(Array.from({length:21},(_,i)=>{
 const f=i/20,c=chord*(1-f+f*taper),z=f*span,a=f*twist*rad
 return root.map(([u,v],j):Point=>{
 const x=(u*(1-f)+tip[j][0]*f-.25)*c,y=(v*(1-f)+tip[j][1]*f)*c*t
 return [z*Math.tan(sweep*rad)+x*Math.cos(a)+y*Math.sin(a)+.25*c,z*Math.tan(angle*rad)+y*Math.cos(a)-x*Math.sin(a),z]})
 }),true)
}
function surface(g:T.BufferGeometry,color=white){
 return <mesh geometry={g} castShadow receiveShadow><meshStandardMaterial color={color} side={T.DoubleSide} metalness={.25} roughness={.32}/></mesh>
}
function shape(p:Project,k:Part){
 const {Wings:w,Fuselage:b,Tail:t,Engines:e,Gear:l}=p.parts
 if(k==='Fuselage'&&b){
 const L=b.length,r=b.width/2,h=b.height/2,N=b.nose/100,C=b.cone/100
 const rows=Array.from({length:101},(_,i)=>{
 const x=i/100,u=Math.max(0,1-x/N),v=Math.max(0,1-(1-x)/C),f=Math.sqrt(1-u*u)*(1-v*v*(1.85-.85*v))
 return [(x-.5)*L,r*f,h*f,h*(.54*v*v-.24*u*u)]})
 return <>{surface(shell(rows))}
 {[-1,1].map(s=><group key={s} scale={[1,1,s]}>
 {Array.from({length:Math.floor(L*(1-N-C)/.82)},(_,i)=><mesh key={i} position={[(N-.5)*L+.42+i*.82,h*.19,r*.98]} scale={[.14,.205,.048]}><sphereGeometry args={[1,16,10]}/><meshStandardMaterial color={dark}/></mesh>)}
 <mesh position={[(N*.67-.5)*L,h*.34,r*.69]} rotation={[.37,-.24,0]} scale={[L*N*.22,.17*h,r*.18]}><sphereGeometry args={[1,32,16]}/><meshStandardMaterial color={dark}/></mesh>
 </group>)}</>
 }
 if(k==='Wings'&&w)return [-1,1].map(s=><group key={s} position={[w.x,w.y,0]} scale={[1,1,s]}>{surface(foil(section(p,w.root),section(p,w.tip),w.span/2,w.chord,w.sweep,w.taper,w.dihedral,w.twist,w.thickness))}</group>)
 if(k==='Tail'&&t){
 const a=naca('0012')
 return <group position={[t.x,t.y,0]}>
 <group rotation={[-Math.PI/2,0,0]}>{surface(foil(a,a,t.height,t.chord,32,.35),blue)}</group>
 {[-1,1].map(s=><group key={s} scale={[1,1,s]} position={t.type==='T-tail'?[t.height*.57,t.height*.96,0]:[0,0,0]}>{surface(foil(a,a,t.span/2,t.chord*.73,27,.38,4))}</group>)}</group>
 }
 if(k==='Engines'&&e)return [-1,1].map(s=><group key={s}>
 {Array.from({length:e.pairs},(_,i)=><group key={i} position={[e.x+i*1.4,e.y,s*(e.z+i*e.diameter*1.85)]} scale={[e.length,e.diameter/2,e.diameter/2]}>
 {surface(shell([[.82,.62],[.65,.89],[.35,1],[.1,.98],[.03,.94],[0,.87],[.015,.82],[.08,.78],[.21,.76]]),e.type==='Turbofan'?blue:white)}
 {surface(shell([[.12,0],[.12,.78],[.65,.77],[1,.52],[1,0]]),dark)}
 {surface(shell([[.01,0],[.04,.13],[.12,.2]]))}
 {Array.from({length:22},(_,j)=><group key={j} rotation={[j*Math.PI/11,0,0]}><mesh position={[.09,.46,0]} rotation={[.18,.2,.05]} scale={[.016,.31,.054]}><sphereGeometry args={[1,10,6]}/><meshStandardMaterial color="#607794"/></mesh></group>)}
 <group rotation={[-Math.PI/2,0,0]} position={[.29,.78,0]}>{surface(foil(naca('0012'),naca('0012'),.87,.47,12,.8))}</group>
 </group>)}</group>)
 if(k==='Gear'&&l&&l.type==='Extended')return [[l.x,l.track/2],[l.x,-l.track/2],[-(b?.length??24)*.32,0]].map(([x,z],i)=><group key={i} position={[x,-l.height,z]}>
 <mesh position={[0,l.height/2,0]}><cylinderGeometry args={[.09,.13,l.height,16]}/><meshStandardMaterial color="#8497a9"/></mesh>
 {[-1,1].map(s=><mesh key={s} position={[0,0,s*l.radius*.37]}><torusGeometry args={[l.radius*.69,l.radius*.31,18,38]}/><meshStandardMaterial color="#141923"/></mesh>)}</group>)
 return null
}
function Fit({token}:{token:string}){const bounds=useBounds();useEffect(()=>{bounds.refresh().clip().fit()},[token,bounds]);return null}
export type Asset=Awaited<ReturnType<typeof load>>
export function Scene({p,asset,pick,active}:{p:Project,asset?:Asset,pick:(k:Part)=>void,active:Part}){
 const [fit,setFit]=useState(0),[grid,setGrid]=useState(true)
 const m=p.parts.Import
 const nodes=useMemo(()=>Object.keys(p.parts).map(key=>{
 const k=key as Part
 return <group key={k} onClick={ev=>{if(ev.delta<4){ev.stopPropagation();pick(k)}}}>
 {k==='Import'&&asset&&m?<group scale={m.scale} position={[m.x,m.y,m.z]} rotation={[m.roll*rad,m.yaw*rad,m.pitch*rad]}><primitive object={asset.obj}/></group>:shape(p,k)}</group>
 }),[p,asset,pick])
 return <div className="stage"><Canvas camera={{position:[-28,16,29],fov:38}} gl={{antialias:true,preserveDrawingBuffer:true}}>
 <hemisphereLight args={['#e8f4ff','#8797ba',1.75]}/><directionalLight position={[-10,18,9]} intensity={2.2}/><directionalLight position={[5,2,-8]} color="#94c7ff" intensity={2}/>
 {grid&&<Grid infiniteGrid position={[0,-4,0]} sectionSize={5} cellColor="#394961" sectionColor="#516785" fadeDistance={85}/>}
 <OrbitControls makeDefault/>
 {(Object.keys(p.parts).some(k=>k!=="Import"&&(k!=="Gear"||p.parts.Gear?.type==="Extended"))||!!asset)&&<Bounds margin={1.21}><Fit token={p.id+Object.keys(p.parts).join()+fit+!!asset}/>{nodes}</Bounds>}
 </Canvas><div className="hud">3D / {active} · metres</div>
 <div className="dock"><button onClick={()=>setFit(fit+1)}>Fit view</button><button onClick={()=>setGrid(!grid)}>Grid {grid?'on':'off'}</button></div></div>
}
