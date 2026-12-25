import {naca,type Pair} from './profile'
export const defaults={
 Fuselage:{length:28,width:3,height:3.25,nose:18,cone:26},
 Wings:{span:30,chord:5.2,sweep:24,dihedral:5,twist:-2,taper:.32,thickness:1,x:-4,y:-.6,root:'2412',tip:'0010'},
 Engines:{type:'Turbofan',pairs:1,x:-3,y:-1.95,z:5,diameter:1.85,length:3.6,thrust:85},
 Tail:{type:'Classic',span:11,height:5,chord:3.8,x:9,y:.65},
 Gear:{type:'Extended',track:4,height:3.1,x:2,radius:.47},
 Import:{scale:1,x:0,y:0,z:0,roll:0,pitch:0,yaw:0}
}
export type Part=keyof typeof defaults
export type Project={created?:number,description?:string,remote?:{filename:string,slot:number}[],preview?:string,id:string,name:string,date:number,parts:Partial<typeof defaults>,files:File[],profiles:Record<string,Pair[]>}
export const fresh=():Project=>({id:crypto.randomUUID(),name:'Untitled aircraft',date:Date.now(),parts:{},files:[],profiles:{}})
export const profiles=['0010','0012','2412','2415','4412','4415']
export const section=(p:Project,key:string)=>p.profiles[key]??naca(key)
export const ranges:Record<string,number[]>={
 length:[1,65],width:[.4,8],height:[.4,10],nose:[10,30],cone:[15,40],span:[2,70],chord:[.4,14],sweep:[-15,60],dihedral:[-12,20],twist:[-12,12],taper:[.1,1],thickness:[.5,1.6],x:[-40,40],y:[-20,20],z:[-40,40],diameter:[.4,5],pairs:[1,3,1],thrust:[1,500],track:[1,16],radius:[.1,1.6],scale:[.0001,1000,.0001],roll:[-180,180],pitch:[-180,180],yaw:[-180,180]
}
