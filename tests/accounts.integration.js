import {createClient} from '@supabase/supabase-js'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
const {API_URL,ANON_KEY,DB_URL}=process.env
assert.match(API_URL,/^http:\/\/(127\.0\.0\.1|localhost):/)
assert.match(DB_URL,/@(127\.0\.0\.1|localhost):/)
const client=()=>createClient(API_URL,ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
const sql=q=>execFileSync('psql',[DB_URL,'-v','ON_ERROR_STOP=1','-c',q],{stdio:'pipe'})
const ok=({error,data})=>{if(error)throw error;return data}
async function register(){
 const c=client(),credentials={email:crypto.randomUUID()+'@example.com',password:crypto.randomUUID()+'A!'}
 const {user}=ok(await c.auth.signUp({...credentials,options:{data:{role:'admin'}}}))
 ok(await c.from('aero_profiles').upsert({id:user.id},{ignoreDuplicates:true}))
 return {c,id:user.id,credentials}
}
const a=await register(),b=await register()
const id=crypto.randomUUID(),path=a.id+'/'+id+'/0',bucket='aerolab-files'
const row={id,name:'Test',owner_id:a.id,description:'v1',config:{parts:{Wings:{span:12}}}}
ok(await a.c.from('aero_projects').upsert(row))
ok(await a.c.from('aero_projects').upsert({...row,description:'v2'}))
ok(await a.c.storage.from(bucket).upload(path,new Blob(['proof']),{upsert:true}))
ok(await a.c.from('aero_files').upsert({project_id:id,owner_id:a.id,slot:0,filename:'demo.obj'}))
ok(await a.c.auth.signOut())
assert.equal((await a.c.auth.getSession()).data.session,null)
const other=client()
ok(await other.auth.signInWithPassword(a.credentials))
assert.equal(ok(await other.from('aero_projects').select('*,aero_files(slot,filename)').single()).description,'v2')
assert.equal(await ok(await other.storage.from(bucket).download(path)).text(),'proof')
for(const t of ['aero_projects','aero_files'])assert.deepEqual(ok(await b.c.from(t).select('*')),[])
assert.deepEqual(ok(await b.c.from('aero_projects').delete().eq('id',id).select()),[])
assert.ok((await b.c.from('aero_projects').insert({...row,id:crypto.randomUUID()})).error)
assert.ok((await b.c.storage.from(bucket).download(path)).error)
assert.ok((await b.c.storage.from(bucket).upload(path+'2',new Blob(['bad']))).error)
assert.ok((await b.c.rpc('aero_control',{actor:a.id,operation:'credential'})).error)
console.log('PASS authentication, cross-session persistence and file / row isolation')
const invoke=(c,action,value='')=>c.functions.invoke('aerolab-admin',{body:{action,value}})
assert.equal((await invoke(b.c,'status')).error?.context?.status,403)
sql("insert into aerolab_private.roles values ('"+a.id+"','admin')")
assert.equal(ok(await invoke(other,'status')).projects,1)
const fake=crypto.randomUUID()
ok(await invoke(other,'provider','meshy'))
const saved=ok(await invoke(other,'save',fake))
assert.ok(saved.configured&&!JSON.stringify(saved).includes(fake))
assert.ok((await invoke(other,'credential')).error)
assert.ok((await invoke(b.c,'remove')).error)
assert.equal(ok(await invoke(other,'remove')).configured,false)
ok(await other.storage.from(bucket).remove([path]))
ok(await other.from('aero_projects').delete().eq('id',id))
assert.deepEqual(ok(await other.from('aero_files').select('*')),[])
console.log('PASS admin role, Vault write, key redaction, deletion')
