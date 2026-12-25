import type {Project} from './model'
export function MapView({rows,w,solver}:{rows:number[][],w:NonNullable<Project['parts']['Wings']>,solver:string}){
 if(solver==='VLM'){
 const half=w.span/2,dy=w.span/rows.length
 const edge=(y:number)=>Math.abs(y)*Math.tan(w.sweep*Math.PI/180)
 const chord=(y:number)=>w.chord*(1-(1-w.taper)*Math.abs(y)/half)
 const m=Math.max(...rows.map(row=>Math.abs(row[1])),1e-8)
 const min=Math.min(0,edge(half)),height=Math.max(w.chord,edge(half)+chord(half))-min
 return <><svg viewBox={[-half-.2,min-.2,w.span+.4,height+.4].join(' ')} style={{maxHeight:240}}>
 {rows.map(([y,l],i)=>{const a=y-dy/2,b=y+dy/2
 return <polygon key={i} points={[[a,edge(a)],[b,edge(b)],[b,edge(b)+chord(b)],[a,edge(a)+chord(a)]].join(' ')} fill={'hsl('+(210-190*l/m)+' 80% 60%)'}><title>{y.toFixed(2)} m · {l.toFixed(2)} N/m</title></polygon>})}
 </svg><p>Planform · sectional lift (N/m) · blue zero, orange positive, green negative. Peak |load| {m.toPrecision(4)} N/m.</p></>
 }
 if(solver==='Beam FEM'){
 const max=rows.at(-1)![1],scale=85/max
 return <><svg viewBox="0 0 500 160">
 <path d="M12 10V65 M12 35H478 M478 12V33L473 26 M478 33L483 26" stroke="white" fill="none"/>
 {rows.slice(1).map((row,i)=><line key={i} x1={12+466*i/(rows.length-1)} x2={12+466*(i+1)/(rows.length-1)} y1={35+rows[i][1]*scale} y2={35+row[1]*scale} strokeWidth={6} stroke={'hsl('+(215-208*rows[i][2]/rows[0][2])+' 85% 60%)'}><title>{rows[i][2].toPrecision(4)} MPa</title></line>)}
 {rows.map((row,i)=><circle key={i} cx={12+466*i/(rows.length-1)} cy={35+row[1]*scale} r={2} fill="white"/>)}</svg>
 <p>Fixed root → tip · displacement exaggerated to fit · blue 0 to red {rows[0][2].toPrecision(4)} MPa. Nodes shown in white.</p></>
 }
 return null
}
