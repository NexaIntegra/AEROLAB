import {defaults,profiles,ranges,type Project} from './model'

const types:Record<string,string[]>={Engines:['Turbofan','Turbojet'],Tail:['Classic','T-tail'],Gear:['Extended','Retracted']}
// Turns untrusted AI output into parts the editor accepts: known keys only, numbers inside the sliders' limits.
export function design(raw:unknown):{name:string,parts:Project['parts']}{
 const data=(raw??{}) as {name?:unknown,parts?:Record<string,Record<string,unknown>>}
 const parts:Record<string,Record<string,string|number>>={}
 for(const [part,base] of Object.entries(defaults)){
 const given=data.parts?.[part]
 if(part==='Import'||!given||typeof given!=='object')continue
 parts[part]=Object.fromEntries(Object.entries(base).map(([k,fallback])=>{
 const v=given[k]
 if(typeof fallback==='string'){
 const allowed=k==='type'?types[part]:profiles
 return [k,typeof v==='string'&&allowed.includes(v)?v:fallback]
 }
 const [min,max]=ranges[k],n=typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback
 return [k,k==='pairs'?Math.round(n):n]
 }))
 }
 if(!parts.Fuselage)throw Error('The AI did not return an aircraft. Try describing it again.')
 return {name:typeof data.name==='string'&&data.name.trim()?data.name.trim().slice(0,160):'AI aircraft',parts:parts as Project['parts']}
}
