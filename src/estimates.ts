export function estimate(kind:string,d:Record<string,number>){
 const {mass:m,speed:v,span:b,chord:c,taper:t,efficiency:e,clmax,cd0,fuel,tsfc,total,throttle}=d
 const metrics:Record<string,number>={}
 const series=(fn:(i:number)=>number[])=>Array.from({length:21},(_,i)=>fn(i/20))
 const positive=(...args:number[])=>args.every(x=>Number.isFinite(x)&&x>0)
 if(kind==='Engine'){
 if(!positive(tsfc,total)||!(throttle>=0&&throttle<=100))throw Error('Use a power fraction from 0 to 100 and positive fuel use and thrust.')
 const at=(f:number)=>[f*100,total*f,total*f*tsfc*3.6]
 return {status:'Static estimate • selected fraction of rated thrust',metrics:{'Thrust kN':at(throttle/100)[1],'Fuel kg/h':at(throttle/100)[2]},columns:['Power %','Thrust kN','Fuel kg/h'],rows:series(at)}
 }
 if(!positive(b,c,t,m,clmax)||clmax>4)throw Error('Check wing dimensions, mass and maximum lift.')
 const area=b*c*(1+t)/2,weight=m*9.80665,rho=1.225
 const stall=Math.sqrt(2*weight/(rho*area*clmax))
 if(kind==='Speed')return {status:'Level flight at sea level',metrics:{'Stall m/s':stall,'Stall km/h':stall*3.6},columns:['Mass kg','Stall m/s'],rows:series(f=>[m*(.5+f),stall*Math.sqrt(.5+f)])}
 if(!positive(e,cd0,v)||e>1||v>250)throw Error('Use a positive speed up to 250 m/s, positive drag and efficiency between 0 and 1.')
 const drag=(s:number)=>{
 const q=.5*rho*s*s*area,lift=weight/q
 return [s,q*(cd0+lift*lift/(Math.PI*e*b*b/area)),lift]}
 const [,D,cl]=drag(v)
 if(stall>250)throw Error('This design falls outside the low-speed model.')
 const rows=series(f=>drag(stall+(Math.min(250,Math.max(v,stall*1.5))-stall)*f))
 Object.assign(metrics,{'Area m²':area,'Stall m/s':stall,'Required CL':cl})
 let status='Steady level flight estimate'
 if(v<stall)status='Below stall speed. The chart starts at the estimated stall speed.'
 else metrics['Drag N']=D
 if(kind==='Performance'){
 if(!(fuel>=0&&fuel<m)||!positive(total,tsfc))throw Error('Fuel must be less than total mass. Use positive thrust and fuel consumption.')
 metrics['T/W']=total*1000/weight;metrics['Loading N/m²']=weight/area
 if(v>=stall&&D<=total*1000)metrics['Jet range km']=v/(tsfc*1e-6*9.80665)*weight/D*Math.log(m/(m-fuel))/1000
 else if(v>=stall)status='Rated thrust cannot overcome resistance at this speed.'
 }
 return {status,metrics,columns:['Speed m/s','Drag N','Required CL'],rows}
}
