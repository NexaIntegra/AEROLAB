export type Pair=[number,number]
export function naca(code:string,n=64):Pair[]{
 if(!/^\d{4}$/.test(code))throw Error('Expected four digits')
 const m=+code[0]/100,p=+code[1]/10,t=+code.slice(2)/100
 if((m&&!p)||!t)throw Error('Invalid NACA')
 const section=(i:number,s:number):Pair=>{
 const x=(1-Math.cos(Math.PI*i/n))/2
 const k=x<p?p:1-p,h=m/(k*k)
 const y=h*(x<p?2*p*x-x*x:1-2*p+2*p*x-x*x)
 const a=Math.atan(2*h*(p-x))
 const r=s*5*t*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1036*x**4)
 return [x-r*Math.sin(a),y+r*Math.cos(a)]}
 return Array.from({length:2*n+1},(_,i)=>section(Math.abs(i-n),i<=n?1:-1))
}
export function dat(text:string):Pair[]{
 const rows=text.trim().split(/\r?\n/).map(s=>s.trim().split(/[ ,\t]+/).map(Number)).filter(v=>v.length===2&&v.every(Number.isFinite))
 if(rows.length<10||rows.length>2000||rows.some(([x,y])=>x<-.1||x>1.1||Math.abs(y)>.5))throw Error('Use normalized Selig DAT, TE → LE → TE')
 const j=rows.findIndex(r=>r[0]===Math.min(...rows.map(v=>v[0])))
 if(!j||rows[j][0]>.05||rows[0][0]<.95||rows.at(-1)![0]<.95)throw Error('Invalid leading/trailing edges')
 const sides=[rows.slice(0,j+1).reverse(),rows.slice(j)]
 const out:Pair[]=naca('0012').map(([x],i)=>{
 const s=sides[i<=64?0:1],b=s.findIndex(r=>r[0]>=x)
 if(b<=0)return [x,s[b===0?0:s.length-1][1]]
 const [u,v]=s[b-1];return [x,v+(s[b][1]-v)*(x-u)/(s[b][0]-u)]})
 if(out[32][1]<=out[96][1])throw Error('Upper surface must come first')
 return out
}
