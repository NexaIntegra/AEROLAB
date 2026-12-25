import {useState} from 'react'
import {call,type Status} from './api'
export function Services({status,refresh,generated,ai}:{status?:Status,refresh:()=>void,generated:(f:File)=>Promise<void>,ai:boolean}){
 const [message,set]=useState(''),[busy,run]=useState(false)
 async function request(route:string,data:Record<string,string>={}){
 run(true);set('Connecting…')
 try{
 const r=await call(route,data)
 if(route==='generate'){
 for(let i=0;i<180;i++){
 await new Promise(resolve=>setTimeout(resolve,6000))
 const item=await call('poll',r)
 if(item instanceof Blob){await generated(new File([item],'Meshy.glb'));return}
 set('Generating · '+item.progress+'%')
 }
 throw Error('Polling ended. Check Meshy before resubmitting.')
 }
 set(route==='test'?'Connection verified':r.key?'Saved for this server session':'Key removed')
 refresh()
 }catch(error){set(String(error))}finally{run(false)}
 }
 return <main><small>LOCAL SERVICES</small><h1>{ai?'Generate with AI':'Settings / AI integration'}</h1><div className="split"><article><h2>Meshy · 3D generation</h2>
 <p>Meshy can charge credits. Only the chosen input goes to Meshy. Generated GLBs are meshes with editable transforms, not segmented engineering parts.</p>
 {!status?<p>Unavailable. Build and start the Python edition at 127.0.0.1:8765. GitHub Pages cannot store server credentials.</p>:ai?
 !status.key?<p>Configure your key under Settings first.</p>:<form onSubmit={async ev=>{
 ev.preventDefault();const form=new FormData(ev.currentTarget),pic=form.get('image') as File
 if(pic.size>8000000)return set('8 MB image limit')
 if(!confirm('Send to Meshy? Credits may be charged.'))return
 if(pic.size){const reader=new FileReader();reader.onload=()=>request('generate',{image:String(reader.result)});reader.onerror=()=>set('Image read failed');reader.readAsDataURL(pic)}
 else await request('generate',{prompt:String(form.get('prompt'))})
 }}>
 <textarea name="prompt" placeholder="Twin-engine jet with a T-tail" maxLength={600}/>
 <p>Or use one reference photo instead of text</p><input name="image" type="file" accept="image/png,image/jpeg"/>
 <button disabled={busy} className="primary">Generate GLB</button></form>:
 <><form onSubmit={ev=>{ev.preventDefault();const field=ev.currentTarget.elements.namedItem('secret') as HTMLInputElement;request('key',{key:field.value.trim()});field.value=''}}>
 <p>Key {status.key?'configured':'absent'} · kept in Python memory until restart.</p>
 <input required name="secret" type="password" autoComplete="off" placeholder="Meshy API key"/>
 <button disabled={busy}>Save / replace</button></form>
 <button disabled={busy||!status.key} onClick={()=>request('test')}>Test connection</button>
 <button disabled={busy||!status.key} onClick={()=>request('key',{key:''})}>Remove</button></>}
 <p role="status">{message}</p></article>
 <article><h2>Simulation services</h2><p>Python / NumPy · {status?'online':'offline'}</p><p>Gmsh CAD · {status?.cad?'detected':'unavailable'}</p><p>XFOIL · {status?.xfoil?'detected, run to verify':'unavailable'}</p><p>OpenFOAM and CalculiX · unavailable</p><button onClick={refresh}>Check services</button></article></div></main>
}
