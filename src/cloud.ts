/// <reference types="vite/client" />
import {createClient} from '@supabase/supabase-js'
import {values,set,del} from 'idb-keyval'
import type {Project} from './model'

const url=import.meta.env.VITE_SUPABASE_URL,key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const db=url&&key?.startsWith('sb_publishable_')?createClient(url,key,{auth:{storageKey:'aerolab-session-v1'}}):null
const storage=()=>db!.storage.from('aerolab-files')
export function checked<T extends {data:unknown,error:{message:string}|null}>({data,error}:T):T["data"]{
 if(error)throw Error(error.message)
 return data
}
export async function admin(action:string,value=''){
 const {data,error}=await db!.functions.invoke('aerolab-admin',{body:{action,value}})
 if(error)throw Error(error.context?.status===403?'Access denied or provider unavailable':'Admin request failed')
 return data
}
export function capture(){
 const canvas=document.querySelector<HTMLCanvasElement>('.stage canvas')
 if(!canvas||!canvas.width)return
 const small=document.createElement('canvas')
 small.width=280;small.height=160
 const g=small.getContext('2d')!
 g.fillStyle='#1b2a40';g.fillRect(0,0,280,160)
 const k=Math.min(280/canvas.width,160/canvas.height)
 g.drawImage(canvas,(280-canvas.width*k)/2,(160-canvas.height*k)/2,canvas.width*k,canvas.height*k)
 return small.toDataURL('image/jpeg',.76)
}
export function workspace(uid:string){
 const uploaded=new Set<string>()
 const prefix=(id:string)=>uid+'/'+id+'/'
 async function list():Promise<Project[]>{
 if(!uid)return (await values<Project>()).sort((a,b)=>b.date-a.date)
 const rows=checked(await db!.from('aero_projects').select('id,name,description,updated_at,created_at,config,aero_files(slot,filename)').eq('owner_id',uid).order('updated_at',{ascending:false}))
 return (rows??[]).map(row=>({id:row.id,name:row.name,description:row.description,created:Date.parse(row.created_at),date:Date.parse(row.updated_at),parts:row.config.parts,profiles:row.config.profiles,files:[],remote:row.aero_files}))
 }
 async function hydrate(q:Project){
 if(!uid||!q.remote)return q
 const files:File[]=[]
 for(const row of q.remote.filter(v=>v.slot>=0).sort((a,b)=>a.slot-b.slot)){
 const blob=checked(await storage().download(prefix(q.id)+row.slot))
 if(!blob)throw Error('Missing file '+row.filename)
 files.push(new File([blob],row.filename,{type:blob.type}))
 }
 uploaded.add(q.id)
 return {...q,files}
 }
 async function persist(q:Project,preview?:string){
 if(!uid)return set(q.id,{...q,preview:preview||q.preview})
 const row={id:q.id,name:q.name,description:q.description||'',owner_id:uid,config:{parts:q.parts,profiles:q.profiles}}
 checked(await db!.from('aero_projects').upsert(row))
 async function upload(slot:number,file:File){
 checked(await storage().upload(prefix(q.id)+slot,file,{upsert:true,cacheControl:'0'}))
 checked(await db!.from('aero_files').upsert({owner_id:uid,project_id:q.id,slot,filename:file.name}))
 }
 if(!uploaded.has(q.id)){
 for(const [i,file] of q.files.entries())await upload(i,file)
 uploaded.add(q.id)
 }
 if(preview)await upload(-1,new File([await (await fetch(preview)).blob()],'preview.jpg',{type:'image/jpeg'}))
 }
 async function remove(q:Project){
 if(!uid)return del(q.id)
 const objects=checked(await storage().list(uid+'/'+q.id,{limit:1000}))
 if(objects?.length)checked(await storage().remove(objects.map(o=>prefix(q.id)+o.name)))
 checked(await db!.from('aero_projects').delete().eq('owner_id',uid).eq('id',q.id))
 uploaded.delete(q.id)
 }
 return {list,hydrate,persist,remove}
}
