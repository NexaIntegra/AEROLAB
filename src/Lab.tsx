import {MapView} from './Maps'
import {useState} from 'react'
import {section,type Project} from './model'
import {call,type Status} from './api'
type Result={metrics:Record<string,number>,columns:string[],rows:number[][],status:string}
const setup:Record<string,Record<string,number>>={
 XFOIL:{re:1500000},VLM:{alpha:4,speed:50},'Beam FEM':{E:70,breadth:.25,depth:.35,force:3500},
 Performance:{mass:15000,speed:90,efficiency:.82,cd0:.025,clmax:1.5,fuel:2200,tsfc:17}}
const notes:Record<string,string>={
 XFOIL:'Root profile · viscous 2D polar · Mach 0 · −4° to 12° · 160 iterations per angle. Only returned points are plotted.',
 VLM:'Wing alone · 40 horseshoes · ¼ chord bound, ¾ chord collocation · flat mean surface, twist and dihedral included. No camber, viscous drag or stall. ρ = 1.225 kg/m³.',
 'Beam FEM':'Half-span spar · uniform solid rectangle · root fixed, free tip force. Euler–Bernoulli bending, small displacement. Von Mises = absolute outer fibre axial stress. No shell analysis.',
 Performance:'Sea level ρ = 1.225 kg/m³. S = span × mean chord. CL = W/(½ρV²S). CD = CD₀ + CL²/(π e AR). Jet Breguet range with constant L/D and speed. Inputs are assumptions.'}
const units:Record<string,[string,string,number]>={speed:['m/s','ft/s',3.28084],mass:['kg','lb',2.20462],fuel:['kg','lb',2.20462],force:['N','lbf',.224809],depth:['m','ft',3.28084],breadth:['m','ft',3.28084],alpha:['°','°',1],E:['GPa','Msi',.145038],tsfc:['mg/N/s','lb/lbf/h',.035304]}
const conversions:Record<string,[string,number]>={'Area m²':['Area ft²',10.7639],'Loading N/m²':['Loading lbf/ft²',.0208854],'Stall m/s':['Stall ft/s',3.28084],'Drag N':['Drag lbf',.224809],'Jet range km':['Jet range mi',.621371]}
function Plot({result:r}:{result:Result}){
 const [col,set]=useState(1)
 const xs=r.rows.map(row=>row[0]),ys=r.rows.map(row=>row[col])
 const map=(x:number,list:number[])=>(x-Math.min(...list))/(Math.max(...list)-Math.min(...list)||1)
 const pts=xs.map((v,i)=>[12+476*map(v,xs),145-133*map(ys[i],ys)])
 return <><select value={col} onChange={e=>set(+e.target.value)}>{r.columns.slice(1).map((c,i)=><option key={c} value={i+1}>{c}</option>)}</select> vs {r.columns[0]} · SI
 <svg viewBox="0 0 500 158"><path stroke="#778da5" d="M12 10V145H490" fill="none"/><polyline fill="none" stroke="#55bbff" strokeWidth={2} points={pts.join(' ')}/>{pts.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill="#c6e5ff"><title>{xs[i]} → {ys[i]}</title></circle>)}</svg>
 <small>{Math.min(...xs).toPrecision(4)} – {Math.max(...xs).toPrecision(4)} · Y range {Math.min(...ys).toPrecision(4)} to {Math.max(...ys).toPrecision(4)}</small>
 <details><summary>Numerical table</summary><table><thead><tr>{r.columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{r.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v.toPrecision(5)}</td>)}</tr>)}</tbody></table></details></>
}
export function Lab({p,status}:{p:Project,status?:Status}){
 const [solver,choose]=useState('VLM'),[cfg,change]=useState(setup.VLM),[imperial,unitsOn]=useState(false)
 const [r,result]=useState<Result>(),[msg,set]=useState('Ready'),[busy,run]=useState(false)
 const w=p.parts.Wings,e=p.parts.Engines
 const unavailable=!status?'Local Python backend offline':!w?'Add a parametric wing':solver==='XFOIL'&&!status.xfoil?'XFOIL not installed':solver==='Performance'&&!e?'Add engines with rated thrust':''
 const input={...w,...cfg,solver,total:e?2*e.pairs*e.thrust:0,points:w?section(p,w.root).map(([x,y])=>[x,y*w.thickness]):[]}
 async function solve(){
 run(true);set('Computing…');result(undefined)
 try{const data=await call('solve',input);result(data);set(data.status)}catch(err){set(String(err))}finally{run(false)}
 }
 return <main><small>EDUCATIONAL · NO EXPERIMENTAL VALIDATION</small><h1>Simulation laboratory</h1>
 <div className="split"><article><select disabled={busy} value={solver} onChange={ev=>{choose(ev.target.value);change(setup[ev.target.value]);result(undefined);set('Ready')}}>{Object.keys(setup).map(s=><option key={s}>{s}</option>)}</select>
 <p>{notes[solver]}</p><p>Imported meshes are excluded. OpenFOAM CFD and CalculiX 3D FEM unavailable.</p>
 {w&&<p>{w.span} m span · {w.chord} m chord · {w.root} root · {w.tip} tip {solver==='Performance'&&' · '+input.total+' kN installed'}</p>}
 <button onClick={()=>unitsOn(!imperial)}>{imperial?'Imperial':'SI'} inputs</button>
 {Object.entries(cfg).map(([k,v])=>{const [a,b,f]=units[k]??['','',1],factor=imperial?f:1
 return <label key={k}>{k} {imperial?b:a}<input disabled={busy} type="number" step="any" value={Number((v*factor).toPrecision(8))} onChange={ev=>{change({...cfg,[k]:+ev.target.value/factor});result(undefined);set('Ready')}}/></label>})}
 <button className="primary" disabled={busy||!!unavailable} onClick={solve}>Run analysis</button></article>
 <article><h2>{solver}</h2><p role="status">{unavailable||msg}</p>{busy&&<progress/>}
 {r&&<>{Object.entries(r.metrics).map(([k,v])=>{const [name,f]=imperial&&conversions[k]||[k,1];return <label key={k}>{name}<strong>{(v*f).toPrecision(5)}</strong></label>})}{w&&<MapView rows={r.rows} w={w} solver={solver}/>}<Plot result={r}/>
 <a download={solver+'.json'} href={'data:application/json,'+encodeURIComponent(JSON.stringify({input,result:r,assumptions:notes[solver]},null,2))}>Download SI report ↓</a></>}</article></div></main>
}
