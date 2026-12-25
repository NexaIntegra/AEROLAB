import {createClient} from 'npm:@supabase/supabase-js@2'
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'}
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})
const url=Deno.env.get('SUPABASE_URL')!
const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{autoRefreshToken:false,persistSession:false}})
const guide=`You design parametric aircraft. Reply with JSON only: {"name":string,"parts":{...}}.
Units are metres, degrees and kN per engine. X grows from nose to tail, Y is up, Z is spanwise. The fuselage is centred on the origin.
A good airliner to adapt:
{"Fuselage":{"length":28,"width":3,"height":3.25,"nose":18,"cone":26},"Wings":{"span":30,"chord":5.2,"sweep":24,"dihedral":5,"twist":-2,"taper":0.32,"thickness":1,"x":-4,"y":-0.6,"root":"2412","tip":"0010"},"Engines":{"type":"Turbofan","pairs":1,"x":-3,"y":-1.95,"z":5,"diameter":1.85,"length":3.6,"thrust":85},"Tail":{"type":"Classic","span":11,"height":5,"chord":3.8,"x":9,"y":0.65},"Gear":{"type":"Extended","track":4,"height":3.1,"x":2,"radius":0.47}}
Limits: length 1-65, width 0.4-8, height 0.4-10, nose 10-30 (%), cone 15-40 (%), wing span 2-70, chord 0.4-14, sweep -15 to 60, taper 0.1-1, engine pairs 1-3, diameter 0.4-5, thrust 1-500.
Engines type: Turbofan or Turbojet. Tail type: Classic or T-tail. Gear type: Extended or Retracted. Profiles: 0010, 0012, 2412, 2415, 4412, 4415.
Scale positions with the size so wings, engines, tail and gear stay attached to the aircraft.`
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers})
 if(req.method!=='POST')return reply({},405)
 try{
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
 if(!token)return reply({},401)
 const {data:{user},error}=await service.auth.getUser(token)
 if(error||!user?.email_confirmed_at)return reply({},401)
 const {action,value=''}=await req.json()
 if(!['status','provider','announcement','save','remove','test','generate','poll','design'].includes(action)||typeof value!=='string')return reply({},400)
 const proxy=['test','generate','poll','design'].includes(action)
 const {data,error:denied}=await service.rpc('aero_control',{actor:user.id,operation:proxy?'credential':action,payload:proxy?'':value})
 if(denied||!data)return reply({},403)
 if(!proxy)return reply({provider:data.provider,configured:data.configured,projects:data.projects,users:data.users,announcement:data.announcement})
 if(!data.credential)return reply({},409)
 if(action==='poll'&&!/^[a-zA-Z0-9_-]{1,100}$/.test(value))return reply({},400)
 if(action==='generate'&&(!value.trim()||value.length>600))return reply({},400)
 if(data.provider==='gemini'){
  if(action!=='test'&&action!=='design')return reply({},409)
  if(action==='design'&&(!value.trim()||value.length>600))return reply({},400)
  const model='https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash'
  const res=await fetch(action==='test'?model:model+':generateContent',{method:action==='test'?'GET':'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{'x-goog-api-key':data.credential,'Content-Type':'application/json'},body:action==='test'?undefined:JSON.stringify({systemInstruction:{parts:[{text:guide}]},contents:[{role:'user',parts:[{text:value}]}],generationConfig:{responseMimeType:'application/json'}})})
  if(action==='test')return reply({connected:res.ok,status:res.status})
  if(!res.ok)return reply({},502)
  const answer=await res.json()
  const text=(answer.candidates?.[0]?.content?.parts??[]).filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??'').join('')
  return reply({design:JSON.parse(text)})
 }
 if(action==='design')return reply({},409)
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
