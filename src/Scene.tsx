import {Canvas} from '@react-three/fiber'
import {OrbitControls,Grid,Bounds,useBounds} from '@react-three/drei'
import {useEffect,useMemo,useState} from 'react'
import * as T from 'three'
import type {Part,Project} from './model'
import {shape} from './parts'
import type {load} from './imports'
const rad=Math.PI/180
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
