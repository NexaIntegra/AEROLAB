import * as T from 'three'
import {STLLoader} from 'three/examples/jsm/loaders/STLLoader.js'
import {OBJLoader} from 'three/examples/jsm/loaders/OBJLoader.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
export async function load(files:File[]){
 const file=files.find(f=>/\.(stl|obj|glb|gltf)$/i.test(f.name))
 if(!file)throw Error('Choose one mesh and its sidecars.')
 if(files.reduce((n,f)=>n+f.size,0)>80000000)throw Error('80 MB limit')
 const fmt=file.name.split('.').pop()?.toLowerCase()
 let obj:T.Object3D
 if(fmt==='stl')obj=new T.Mesh(new STLLoader().parse(await file.arrayBuffer()))
 else if(fmt==='obj')obj=new OBJLoader().parse(await file.text())
 else{
 const urls=new Map(files.map(f=>[f.name,URL.createObjectURL(f)]))
 const mgr=new T.LoadingManager().setURLModifier(s=>{
 if(s.startsWith('data:')||s.startsWith('blob:'))return s
 const u=urls.get(decodeURIComponent(s.split('/').pop()!))
 if(!u)throw Error('Missing local file: '+s)
 return u})
 try{obj=(await new GLTFLoader(mgr).parseAsync(await file.arrayBuffer(),'')).scene}
 finally{urls.forEach(u=>URL.revokeObjectURL(u))}
 }
 obj.updateMatrixWorld(true)
 const groups:string[]=[], edges=new Map<string,number>(),verts=new Map<string,number>()
 let bad=0,total=0
 obj.traverse(m=>{
 if(!(m instanceof T.Mesh))return
 groups.push(m.name||'Mesh '+(groups.length+1))
 const g=m.geometry,pos=g.attributes.position,index=g.index
 if(!pos)throw Error('No vertices')
 const n=index?.count??pos.count
 if(n%3||total+n/3>400000)throw Error('Invalid mesh or >400k triangles')
 total+=n/3
 const point=(i:number)=>new T.Vector3().fromBufferAttribute(pos,index?index.getX(i):i).applyMatrix4(m.matrixWorld)
 for(let i=0;i<n;i+=3){
 const v=[point(i),point(i+1),point(i+2)]
 const area=new T.Triangle(...(v as [T.Vector3,T.Vector3,T.Vector3])).getArea()
 if(!isFinite(area))throw Error('Non-finite vertices')
 if(area===0){bad++;continue}
 const ids=v.map(p=>{const key=p.toArray().join(',');if(!verts.has(key))verts.set(key,verts.size);return verts.get(key)!})
 ids.forEach((a,j)=>{const b=ids[(j+1)%3],k=a<b?a+':'+b:b+':'+a;edges.set(k,(edges.get(k)||0)+1)})
 }
 if(fmt==='stl'||fmt==='obj')m.material=new T.MeshStandardMaterial({color:0xd9e4f3,side:T.DoubleSide})
 })
 if(!total||bad===total)throw Error('No usable triangles')
 const box=new T.Box3().setFromObject(obj),size=box.getSize(new T.Vector3())
 const counts=[...edges.values()]
 return {obj,groups,size:size.toArray(),total,bad,open:counts.filter(n=>n===1).length,non:counts.filter(n=>n>2).length}
}
