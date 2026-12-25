import {useState,useEffect,type ReactNode} from 'react'
import {db,checked,admin} from './cloud'
import type {User} from '@supabase/supabase-js'
import type {Project} from './model'
import {design} from './design'

export function Session({children}:{children:(u:User|null)=>ReactNode}){
 const [user,set]=useState<User|null|undefined>(db?undefined:null)
 const [recover,reset]=useState(false)
 useEffect(()=>{
 if(!db)return
 const sub=db.auth.onAuthStateChange((event,s)=>{
 if(event==='PASSWORD_RECOVERY')reset(true)
 if(!s)reset(false)
 set(s?.user||null)
 })
 return ()=>sub.data.subscription.unsubscribe()
 },[])
 if(user===undefined)return <main>Loading workspace…</main>
 if(recover)return <main><Account user={user} recovery done={()=>reset(false)}/></main>
 return children(user)
}
export function Account({user,recovery=false,done,before}:{user:User|null,recovery?:boolean,done:()=>void,before?:()=>Promise<void>}){
 const [mode,select]=useState(recovery?'New password':user?'Profile':'Log in')
 const [note,set]=useState(''),[busy,wait]=useState(false),[name,rename]=useState('')
 useEffect(()=>{if(user&&db)db.from('aero_profiles').select('display_name').eq('id',user.id).maybeSingle().then(r=>rename(r.data?.display_name||''))},[user])
 if(!db)return <article>Supabase not configured. Guest projects stay on this device.</article>
 const redirectTo=location.origin+location.pathname
 async function submit(form:HTMLFormElement){
 wait(true);set('')
 try{
 const fields=new FormData(form),email=String(fields.get('email')).trim(),password=String(fields.get('password'))
 const auth=db!.auth
 if(mode==='Log in'){await before?.();checked(await auth.signInWithPassword({email,password}));done()}
 if(mode==='Create account'){
 await before?.()
 const data=checked(await auth.signUp({email,password,options:{emailRedirectTo:redirectTo,data:{username:'pilot-'+crypto.randomUUID().slice(0,12)}}}))
 if(data.session)done();else set('Check your inbox to confirm your email. Already registered? Log in instead.')
 }
 if(mode==='Recover password'){checked(await auth.resetPasswordForEmail(email,{redirectTo}));set('If registered, check your inbox for a reset link.')}
 if(mode==='New password'){checked(await auth.updateUser({password}));done()}
 if(mode==='Profile'){checked(await db!.from('aero_profiles').update({display_name:name.trim()}).eq('id',user!.id).select().single());set('Profile saved')}
 }catch(e){set(String(e))}finally{wait(false)}
 }
 return <article><small>PRIVATE WORKSPACE</small><h2>{mode}</h2>
 {!user&&<p>Sign in for cloud projects. Guest designs stay on this browser.</p>}
 <form onSubmit={ev=>{ev.preventDefault();submit(ev.currentTarget)}}>
 {mode==='Profile'?<><p>{user?.email}</p><label>Display name<input required maxLength={72} value={name} onChange={e=>rename(e.target.value)}/></label></>:<>
 {!recovery&&<label>Email<input type="email" name="email" autoComplete="email" required/></label>}
 {mode!=='Recover password'&&<label>Password<input name="password" type="password" required minLength={mode==='Log in'?1:8} autoComplete={mode==='Log in'?'current-password':'new-password'}/></label>}</>}
 <button className="primary" disabled={busy}>{mode==='Profile'?'Save profile':mode==='Recover password'?'Send reset link':mode==='New password'?'Update password':mode}</button>
 </form><p role="status">{note}</p>
 {user?<button onClick={async()=>{try{await before?.();checked({...await db!.auth.signOut({scope:'local'}),data:null});done()}catch(e){set(String(e))}}}>Log out</button>:
 ['Log in','Create account','Recover password'].filter(k=>k!==mode).map(k=><button key={k} disabled={busy} onClick={()=>{select(k);set('')}}>{k}</button>)}
 </article>
}
export function Preview({p,uid}:{p:Project,uid:string}){
 const [url,show]=useState(p.preview)
 useEffect(()=>{
 if(!uid||!p.remote?.some(x=>x.slot===-1))return
 let active=true,src=''
 db!.storage.from('aerolab-files').download(uid+'/'+p.id+'/-1').then(({data})=>{if(data&&active){src=URL.createObjectURL(data);show(src)}})
 return ()=>{active=false;if(src)URL.revokeObjectURL(src)}
 },[uid,p.id,p.date])
 return url?<img className="preview" src={url} alt={p.name}/>:null
}
export function Admin({refresh}:{refresh:()=>void}){
 const [info,update]=useState<any>(),[message,tell]=useState(''),[busy,wait]=useState(false)
 async function request(action:string,value=''){
 wait(true);tell('')
 try{const r=await admin(action,value)
 if(action==='test')tell(r.connected?'Connection verified':'Connection failed · HTTP '+r.status)
 else{update(r);refresh();if(action!=='status')tell('Settings updated')}
 }catch(e){tell(String(e))}finally{wait(false)}
 }
 useEffect(()=>{request('status')},[])
 return <main><small>ADMINISTRATOR</small><h1>Control panel</h1><p role="status">{message}</p>{info&&<div className="split"><article><h2>{info.users} pilots · {info.projects} aircraft</h2><p>Only AEROLAB workspaces are counted.</p>
 <form onSubmit={e=>{e.preventDefault();request('announcement',String(new FormData(e.currentTarget).get('text')))}}><label>Hangar announcement</label><textarea name="text" maxLength={180} defaultValue={info.announcement}/><button disabled={busy}>Save announcement</button></form></article>
 <article><small>AI &amp; API SETTINGS</small><h2>Generation provider</h2>
 <select value={info.provider} disabled={busy} onChange={e=>request('provider',e.target.value)}><option value="off">Disabled</option><option value="gemini">Gemini</option><option value="meshy">Meshy</option></select>
 <p>{info.configured?'Stored in Vault':'No key configured'} · Generation is admin-only and may use credits.</p>
 <form onSubmit={e=>{e.preventDefault();const input=e.currentTarget.elements.namedItem('credential') as HTMLInputElement;const value=input.value.trim();input.value='';request('save',value)}}>
 <input name="credential" type="password" placeholder={(info.provider==='meshy'?'Meshy':'Gemini')+' API key'} required minLength={8} maxLength={500} autoComplete="off"/>
 <button disabled={busy}>{info.configured?'Replace key':'Save key'}</button></form>
 <button disabled={busy||!info.configured||info.provider==='off'} onClick={()=>request('test')}>Test connection</button><button disabled={busy||!info.configured} onClick={()=>confirm('Remove the stored API key?')&&request('remove')}>Remove key</button></article></div>}</main>
}
export function Generator({generated,designed}:{generated:(files:File[])=>Promise<void>,designed:(d:ReturnType<typeof design>)=>void}){
 const [busy,wait]=useState(false),[message,tell]=useState(''),[provider,choose]=useState('')
 useEffect(()=>{admin('status').then(r=>choose(r.provider)).catch(e=>tell(String(e)))},[])
 const gemini=provider==='gemini'
 return <main><article><h2>Generate with {gemini?'Gemini':'Meshy'}</h2><p>{gemini?'Describe an aircraft. Gemini assembles it from editable parts.':provider==='off'?'Choose a provider and save its key in the Admin tab first.':'Admin only · a request can spend credits. Keep this tab open while the mesh is created.'}</p>
 <form onSubmit={async e=>{
 e.preventDefault();const prompt=String(new FormData(e.currentTarget).get('prompt'))
 if(!confirm('Send this prompt to '+(gemini?'Gemini':'Meshy')+'? It may use credits.'))return
 wait(true);tell('Sending…')
 try{
 if(gemini){designed(design((await admin('design',prompt)).design));return}
 const {task}=await admin('generate',prompt)
 for(let i=0;i<120;i++){
 await new Promise(resolve=>setTimeout(resolve,6000))
 const r=await admin('poll',task)
 if(r.glb){const response=await fetch(r.glb,{credentials:'omit'});if(!response.ok)throw Error('Download failed')
 await generated([new File([await response.blob()],'Meshy.glb')]);return}
 if(!['PENDING','IN_PROGRESS'].includes(r.status))throw Error('No downloadable mesh returned')
 tell('Generating · '+r.progress+'%')
 }
 throw Error('Check your Meshy dashboard before retrying')
 }catch(e){tell(String(e))}finally{wait(false)}
 }}><textarea name="prompt" required maxLength={600}/><button disabled={busy||!provider||provider==='off'}>{gemini?'Generate aircraft':'Generate GLB'}</button></form><p>{message}</p></article></main>
}
