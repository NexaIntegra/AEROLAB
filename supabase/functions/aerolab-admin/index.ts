import {createClient} from 'npm:@supabase/supabase-js@2'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})
const url=Deno.env.get('SUPABASE_URL')!
const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{autoRefreshToken:false,persistSession:false}})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers})
 if(req.method!=='POST')return reply({},405)
 try{
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
 if(!token)return reply({},401)
 const {data:{user},error}=await service.auth.getUser(token)
 if(error||!user?.email_confirmed_at)return reply({},401)
 const {action,value=''}=await req.json()
 if(!['status','provider','announcement','save','remove','test','generate','poll'].includes(action)||typeof value!=='string')return reply({},400)
 const proxy=['test','generate','poll'].includes(action)
 const {data,error:denied}=await service.rpc('aero_control',{actor:user.id,operation:proxy?'credential':action,payload:proxy?'':value})
 if(denied||!data)return reply({},403)
 if(!proxy)return reply({provider:data.provider,configured:data.configured,projects:data.projects,users:data.users,announcement:data.announcement})
 if(!data.credential)return reply({},409)
 if(action==='poll'&&!/^[a-zA-Z0-9_-]{1,100}$/.test(value))return reply({},400)
 if(action==='generate'&&(!value.trim()||value.length>600))return reply({},400)
 const path=action==='test'?'v1/balance':action==='poll'?'v2/tasks/'+value:'v2/text-to-3d'
 const res=await fetch('https://api.meshy.ai/openapi/'+path,{method:action==='generate'?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(25000),headers:{Authorization:'Bearer '+data.credential,'Content-Type':'application/json'},body:action==='generate'?JSON.stringify({prompt:value,should_texture:false}):undefined})
 if(action==='test')return reply({connected:res.ok,status:res.status})
 if(!res.ok)return reply({},502)
 const task=await res.json()
 if(action==='generate')return reply({task:task.id})
 const glb=task.output?.model_urls?.glb
 return reply({status:task.status,progress:task.progress,glb:glb&&new URL(glb).origin==='https://assets.meshy.ai'?glb:null})
 }catch{return reply({},500)}
})
