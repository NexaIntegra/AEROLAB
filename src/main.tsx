import {useState,useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {db,workspace,admin,capture,checked} from './cloud'
import {Session,Account,Admin,Preview,Generator} from './Accounts'
import type {User} from '@supabase/supabase-js'
import {call,local,type Status} from './api'
import {Scene,type Asset} from './Scene'
import {Lab} from './Lab'
import {Services} from './Services'
import {defaults,profiles,ranges,fresh,type Part,type Project} from './model'
import {load} from './imports'
import {dat} from './profile'
import './style.css'

function App({user}:{user:User|null}){
 const uid=user?.id||''
 const [store]=useState(()=>workspace(uid))
 const [isAdmin,authorize]=useState(false),[announcement,announce]=useState('')
 const queue=useRef(Promise.resolve()),timer=useRef<number|undefined>(undefined),pending=useRef<Project|undefined>(undefined),failed=useRef<Project|undefined>(undefined)
 const sceneId=useRef<string>('')
 const [page,go]=useState('Hangar'),[p,set]=useState(fresh),[part,pick]=useState<Part>('Fuselage')
 const [fleet,list]=useState<Project[]>([]),[status,connect]=useState<Status>(),[asset,show]=useState<Asset>()
 const [note,tell]=useState(''),[saved,mark]=useState('Draft'),[busy,wait]=useState(false)
 const input=useRef<HTMLInputElement>(null),back=useRef<Project[]>([]),future=useRef<Project[]>([])
 const error=(e:unknown)=>tell(String(e))
 const update=async()=>list(await store.list())
 const refresh=()=>{
 if(local)call('status').then(connect).catch(()=>connect(undefined))
 if(uid){
 admin('status').then(()=>authorize(true)).catch(()=>authorize(false))
 db!.from('aero_settings').select('announcement').single().then(r=>announce(r.data?.announcement||''))
 }
 }
 useEffect(()=>{
 async function init(){
 if(uid)checked(await db!.from('aero_profiles').upsert({id:uid},{ignoreDuplicates:true}))
 await update();refresh()
 }
 init().catch(error)
 const unload=(ev:BeforeUnloadEvent)=>{if(pending.current||failed.current||writing.current){ev.preventDefault();ev.returnValue=''}}
 window.addEventListener('beforeunload',unload)
 return ()=>{window.removeEventListener('beforeunload',unload);window.clearTimeout(timer.current)}
 },[])
 const writing=useRef(0)
 function flush(){
 window.clearTimeout(timer.current)
 const q=pending.current
 if(!q)return queue.current
 pending.current=undefined
 const image=sceneId.current===q.id?capture():undefined
 writing.current++
 queue.current=queue.current.then(async()=>{
 try{
 await store.persist(q,image)
 if(failed.current?.id===q.id)failed.current=undefined
 if(!pending.current&&writing.current===1)mark(uid?'Saved to cloud':'Saved locally')
 }catch(e){failed.current=q;mark('Save failed');error(e)}
 finally{writing.current--}
 })
 return queue.current
 }
 async function finish(){
 if(failed.current&&!pending.current)pending.current=failed.current
 await flush()
 if(failed.current)throw Error('Unsaved changes. Retry saving before switching workspaces.')
 }
 function save(q:Project){
 if(pending.current&&pending.current.id!==q.id)flush()
 pending.current=q;mark('Saving…');window.clearTimeout(timer.current)
 timer.current=window.setTimeout(flush,650)
 }
 async function navigate(n:string){
 try{await finish();tell('');go(n);if(n==='Hangar')await update()}catch(e){error(e)}
 }
  function edit(next:Project,record=true){
 if(record){back.current=[...back.current.slice(-39),p];future.current=[]}
 const q={...next,date:Date.now()};set(q);save(q)
 }
 function change(k:string,v:string|number){
 edit({...p,parts:{...p.parts,[part]:{...p.parts[part], [k]:v}}})
 }
 function start(q:Project,mesh?:Asset){
 sceneId.current=q.id;tell('');back.current=[];future.current=[];show(mesh);set(q);pick(Object.keys(q.parts)[0] as Part||'Fuselage');go('Designer');save(q)
 }
 async function open(q:Project,copy=false){
 try{wait(true);q=await store.hydrate(q);if(copy)q={...q,id:crypto.randomUUID(),name:q.name.slice(0,154)+' copy',created:Date.now(),remote:undefined};start(q,q.files.length?await load(q.files):undefined)}catch(e){error(e)}finally{wait(false)}
 }
 async function importFiles(files:File[]){
 if(!files.length)return
 wait(true);tell('Inspecting geometry…')
 try{
 const source=files[0],ext=source.name.split('.').pop()!.toLowerCase()
 if(['step','stp','iges','igs'].includes(ext)){
 if(!status?.cad)throw Error('Install Gmsh in the local backend to convert STEP/IGES')
 const data=await call(ext.startsWith('s')?'step':'iges',source)
 files=[new File([data],'converted.stl')]
 }
 const mesh=await load(files)
 start({...fresh(),name:source.name,files,parts:{Import:defaults.Import}},mesh)
 }catch(e){error(e)}finally{wait(false)}
 }
 const current=p.parts[part],m=p.parts.Import
 const actions=[['01','Create from scratch','Build a parametric aircraft',()=>start(fresh())],['02','Generate with AI',isAdmin?'Gemini or Meshy · from text':local?'Local Meshy':'Administrator access required',()=>go('Generate')],['03','Import 3D model','STL · OBJ · GLB · GLTF · CAD',()=>input.current?.click()]] as const
 return <><header><b>◢　AEROLAB</b><nav>{['Hangar','Designer','Simulations',...(local?['Settings']:[]),user?'Profile':'Log in',...(isAdmin?['Admin']:[])].map(n=><button disabled={busy} className={page===n?'active':''} key={n} onClick={()=>navigate(n)}>{n}</button>)}</nav><small>{saved}</small></header>
 <input hidden ref={input} type="file" multiple accept=".stl,.obj,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.step,.stp,.iges,.igs" onChange={e=>{importFiles(Array.from(e.target.files??[]));e.target.value=''}}/>
 {note&&<div className="notice" onClick={()=>tell('')}>{note}　×</div>}
 {page==='Hangar'?<main><small>DESIGN. BUILD. TEST. FLY.</small><h1>New aircraft</h1>{announcement&&<article>{announcement}</article>}<p>{uid?'Private workspace · '+user?.email:'Guest workspace · Log in to save new aircraft across devices.'}</p><div className="cards">
 {actions.map(([i,title,desc,click])=><button className="card" key={i} disabled={busy||(i==='02'&&!local&&!isAdmin)} onClick={click}><small>{i}　↗</small><h2>{title}</h2>{desc}</button>)}</div>
 <p>For a multi-file GLTF, select its buffers and images together. CAD requires local Gmsh.</p>
 <div className="bar"><h2>My hangar</h2><button onClick={()=>{const {Import:_,...parts}=defaults;start({...fresh(),parts,name:'Stratus 28'})}}>＋ Sample jet</button></div>
 {!fleet.length&&<p>{uid?'Your private aircraft will appear here.':'Projects autosave in this browser. Clearing site data removes them.'}</p>}
 {fleet.map(q=><article className="bar" key={q.id}><Preview p={q} uid={uid}/><div><strong>{q.name}</strong><p>{q.description}</p></div><p>{Object.keys(q.parts).join(' · ')||'Empty'}　{new Date(q.date).toLocaleString()}</p>
 <div><button disabled={busy} onClick={()=>open(q)}>Open</button><button onClick={()=>open(q,true)}>Duplicate</button>
 <button onClick={async()=>{if(confirm('Delete '+q.name+'?')){try{await store.remove(q);if(q.id===p.id){set(fresh());show(undefined);back.current=[];future.current=[];mark('Draft')}update()}catch(e){error(e)}}}}>Delete</button></div></article>)}</main>:
 page==='Profile'||page==='Log in'?<main><Account user={user} before={finish} done={()=>go('Hangar')}/></main>:
 page==='Admin'&&isAdmin?<Admin refresh={refresh}/>:
 page==='Generate'&&isAdmin?<Generator generated={importFiles} designed={d=>start({...fresh(),...d})}/>:
 page==='Settings'||page==='Generate'?<Services key={page} ai={page==='Generate'} status={status} refresh={refresh} generated={file=>importFiles([file])}/>:
 page==='Simulations'?<Lab p={p} status={status}/>:
 <div className="designer">
 <Scene p={p} asset={asset} pick={pick} active={part}/>
 <aside><input aria-label="Project name" maxLength={160} value={p.name} onChange={ev=>edit({...p,name:ev.target.value})}/>
 <textarea placeholder="Project description" maxLength={2000} value={p.description||''} onChange={ev=>edit({...p,description:ev.target.value})}/>
 <button disabled={!back.current.length} onClick={()=>{future.current.push(p);edit(back.current.pop()!,false)}}>↶ Undo</button>
 <button disabled={!future.current.length} onClick={()=>{back.current.push(p);edit(future.current.pop()!,false)}}>↷ Redo</button>
 <hr/><small>COMPONENTS</small><div>{(Object.keys(defaults) as Part[]).filter(k=>k!=='Import'||asset).map(k=><button key={k} className={part===k?'active':''} onClick={()=>{pick(k);if(!p.parts[k])edit({...p,parts:{...p.parts,[k]:defaults[k]}})}}>{p.parts[k]?'':'＋ '}{k}</button>)}</div>
 {!current?<p>Choose a component to add it to the scene. Drag to orbit, scroll to zoom.</p>:<>
 <div className="bar"><h2>{part}</h2>{part!=='Import'&&<button onClick={()=>{const parts={...p.parts};delete parts[part];edit({...p,parts})}}>Remove</button>}</div>
 {Object.entries(current).map(([k,v])=>{
 const unit=['roll','pitch','yaw','dihedral','sweep','twist'].includes(k)?'°':k==='thrust'?' kN each':['cone','nose'].includes(k)?'%':['pairs','thickness','scale','taper'].includes(k)?'':' m'
 if(typeof v==='string'){
 const items=k==='type'?({Tail:['Classic','T-tail'],Engines:['Turbofan','Turbojet'],Gear:['Extended','Retracted']} as Record<string,string[]>)[part]:[...profiles,...Object.keys(p.profiles)]
 return <label key={k}>{k}<select value={v} onChange={ev=>change(k,ev.target.value)}>{items.map(n=><option key={n}>{n}</option>)}</select></label>
 }
 const [min,max,step=.01]=ranges[k]
 return <label className="numeric" key={part+k}>{k}{unit}<input type="number" min={min} max={max} step={step} key={v} defaultValue={v} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={ev=>{if(!ev.target.value||!ev.target.validity.valid)ev.target.value=String(v);else if(+ev.target.value!==v)change(k,+ev.target.value)}}/>
 {k!=='scale'&&<input type="range" min={min} max={max} step={step} value={v} onChange={e=>change(k,+e.target.value)}/>}</label>
 })}
 {part==='Wings'&&<><p>Import normalized Selig coordinates (upper surface first). Choose the file name under root or tip.</p><input type="file" accept=".dat,.txt" onChange={async ev=>{const f=ev.target.files?.[0];if(f)try{const coords=dat(await f.text());edit({...p,profiles:{...p.profiles,[f.name]:coords}})}catch(e){error(e)}}}/></>}
 {part==='Import'&&asset&&m&&<><h3>Mesh inspection</h3><p>{asset.total} triangles · {asset.bad} degenerate<br/>{asset.open} open edges · {asset.non} non-manifold edges</p><p>Scaled local bounds {asset.size.map(x=>(x*m.scale).toPrecision(4)).join(' × ')} m</p>
 { (Math.max(...asset.size)*m.scale>120||Math.max(...asset.size)*m.scale<.2)&&<strong>Check source units before use.</strong>}
 <details><summary>{asset.groups.length} meshes</summary>{asset.groups.join(', ')}</details></>}
 </>}</aside></div>}
 </>
}
createRoot(document.getElementById('root')!).render(<Session>{user=><App key={user?.id||'guest'} user={user}/>}</Session>)
