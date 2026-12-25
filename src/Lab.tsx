import {estimate} from './estimates'
import {MapView} from './Maps'
import {useState} from 'react'
import {section,type Project} from './model'
import {call,type Status} from './api'
type Result={metrics:Record<string,number>,columns:string[],rows:number[][],status:string}
const setup:Record<string,Record<string,number>>={
 Drag:{mass:15000,speed:90,clmax:1.5,efficiency:.82,cd0:.025},Speed:{mass:15000,clmax:1.5},Engine:{throttle:75,tsfc:17},
 XFOIL:{re:1500000},VLM:{alpha:4,speed:50},'Beam FEM':{E:70,breadth:.25,depth:.35,force:3500},
 Performance:{mass:15000,speed:90,efficiency:.82,cd0:.025,clmax:1.5,fuel:2200,tsfc:17}}
const notes:Record<string,string>={
 Engine:'Static thrust = installed thrust × selected fraction. Fuel flow = thrust × constant specific consumption. No engine map or altitude correction.',
 Speed:'Stall = √(2mg / (ρ S CLmax)), density 1.225 kg/m³. No safety margin or wind.',
 Drag:'Level flight, sea level. D = ½ρV²S(CD₀ + CL²/(π e AR)). No wave drag or compressibility.',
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

const tests:Record<string,string[]>={
 VLM:['Wing Lift Test','See where the wings carry the most load.','Enter airspeed and the angle of the wing to the air.','Higher points mean more upward force per metre. A negative value means downward force.'],
 Drag:['Air Resistance Test','Find the opposing force your engines must overcome.','Enter flying mass and speed. Start with the suggested drag assumptions.','The lowest point on the curve needs the least thrust. Higher resistance requires more thrust.'],
 Speed:['Aircraft Speed Test','Estimate the low-speed limit for level flight.','Enter total mass including fuel and a maximum lift factor.','Below this speed the model cannot support the weight. This is not a recommended flying speed.'],
 'Beam FEM':['Structural Strength Test','See how much a simplified wing support bends.','Enter the material stiffness, support width and height, and tip force.','More deflection means more bending. Red indicates higher stress, not a proven failure limit.'],
 Performance:['Aircraft Performance Test','Check whether the aircraft can maintain a speed and estimate range.','Add engines and wings. Enter total mass, fuel on board and speed.','Range assumes steady flight without reserves. No range is shown when thrust or lift is insufficient.'],
 Engine:['Engine Performance Test','Compare available thrust with estimated fuel use.','Add engines and choose the fraction of rated thrust.','The first figure is the combined push of all engines. The second is fuel used per hour.'],
 XFOIL:['Air Resistance Test · Wing section','Study drag and lift for the root profile alone.','Set a Reynolds number for the size and speed of the wing section.','A higher lift-to-drag ratio means more lift for the same resistance.']
}
const labels:Record<string,string>={speed:'Airspeed',mass:'Total mass',fuel:'Fuel mass',alpha:'Angle to airflow',E:'Material stiffness',breadth:'Support width',depth:'Support height',force:'Tip force',throttle:'Rated thrust %',clmax:'Maximum lift factor',tsfc:'Fuel per unit of thrust',efficiency:'Wing efficiency',cd0:'Base drag factor',re:'Reynolds number'}
const names:Record<string,string>={'CL':'Lift factor','CDi':'Drag from lift','Γ m²/s':'Circulation','Required CL':'Lift factor needed','T/W':'Thrust / weight','Stall m/s':'Stall speed m/s','Drag N':'Air resistance N','Max von Mises MPa':'Peak stress MPa','Max deflection mm':'Tip bending mm'}
const numerical=(k:string)=>['XFOIL','Beam FEM','VLM'].includes(k)
export function Lab({p,status}:{p:Project,status?:Status}){
 const [solver,choose]=useState('Drag'),[cfg,change]=useState(setup.Drag),[imperial,unitsOn]=useState(false)
 const [r,result]=useState<Result>(),[msg,set]=useState('Ready'),[busy,run]=useState(false)
 const w=p.parts.Wings,e=p.parts.Engines
 const why=(k:string)=>k!=='Engine'&&!w?'Add wings in Designer':(['Performance','Engine'].includes(k)&&!e)?'Add engines in Designer':numerical(k)&&!status?'Unavailable here · requires local Python edition':k==='XFOIL'&&!status?.xfoil?'Unavailable · install XFOIL':''
 const unavailable=why(solver),info=tests[solver]
 function select(k:string){choose(k);change(setup[k]);result(undefined);set('Ready')}
  const input={...w,...cfg,solver,total:e?2*e.pairs*e.thrust:0,points:w?section(p,w.root).map(([x,y])=>[x,y*w.thickness]):[]}
 async function solve(){
 run(true);set('Computing…');result(undefined)
 try{const data=numerical(solver)?await call('solve',input):estimate(solver,{...cfg,span:w?.span||0,chord:w?.chord||0,taper:w?.taper||0,total:input.total});result(data);set(data.status)}catch(err){set(String(err))}finally{run(false)}
 }
 return <main><small>EDUCATIONAL · NO EXPERIMENTAL VALIDATION</small><h1>Simulation laboratory</h1>
 <div className="cards tests">{Object.entries(tests).slice(0,6).map(([k,[title,about]],i)=><button key={k} disabled={busy} onClick={()=>select(k)} className={'card '+(solver===k?'active':'')}><small>0{i+1} · {numerical(k)?'NUMERICAL':'ESTIMATE'}</small><h2>{title}</h2>{about}<p>{why(k)||'Ready to run →'}</p></button>)}</div>
 <div className="split"><article><h2>{info[0]}</h2><p>{info[1]} {info[2]}</p>
 {w&&solver!=='Engine'&&<p>Wing span {w.span} m · Root chord {w.chord} m</p>}
 {['Engine','Performance'].includes(solver)&&<p>Rated thrust {input.total} kN</p>}
  <button onClick={()=>unitsOn(!imperial)}>{imperial?'Imperial':'SI'} inputs</button>
 {Object.entries(cfg).map(([k,v])=>{const [a,b,f]=units[k]??['','',1],factor=imperial?f:1
 return <label key={k}>{labels[k]} {imperial?b:a}<input disabled={busy} type="number" step="any" value={Number((v*factor).toPrecision(8))} onChange={ev=>{change({...cfg,[k]:+ev.target.value/factor});result(undefined);set('Ready')}}/></label>})}
 <button className="primary" disabled={busy||!!unavailable} onClick={solve}>Run test</button>
 <details><summary>Technical Details</summary><strong>{numerical(solver)?solver:'Analytical estimate'}</strong><p>{notes[solver]}</p><p>{msg}</p><p>Imported meshes excluded. Full CFD and solid FEM unavailable. Default values are illustrative assumptions.</p>
 {solver==='Drag'&&<button disabled={busy} onClick={()=>select('XFOIL')}>Analyze wing section with XFOIL</button>}</details></article>
 <article><h2>Reading the results</h2><p>{info[3]}</p><p role="status">{unavailable||(r&&numerical(solver)?'Numerical result · see Technical Details':msg)}</p>{busy&&<progress/>}
 {r&&<>{Object.entries(r.metrics).map(([k,v])=>{const [name,f]=imperial&&conversions[k]||[k,1];return <label key={k}>{names[name]||name}<strong>{(v*f).toPrecision(5)}</strong></label>})}{w&&<MapView rows={r.rows} w={w} solver={solver}/>}<Plot result={r}/>
 <a download={solver+'.json'} href={'data:application/json,'+encodeURIComponent(JSON.stringify({input,result:r,assumptions:notes[solver]},null,2))}>Download SI report ↓</a></>}</article></div></main>
}
