export const local=location.origin==='http://127.0.0.1:8765'
export async function call(route:string,data:unknown={}){
 if(!local)throw Error('Open the local Python edition at http://127.0.0.1:8765')
 const res=await fetch('/api/'+route,{method:'POST',headers:{'X-Aerolab':'1'},body:data instanceof File?data:JSON.stringify(data)})
 if(!res.ok)throw Error((await res.json()).error)
 return res.headers.get('Content-Type')?.includes('octet')?await res.blob():await res.json()
}
export type Status={cad:boolean,xfoil:boolean,key:boolean}
