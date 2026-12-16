import { useState } from 'react'
import {Cpu, Landmark, DollarSign, Droplet, Globe2, Earth, EarthLock, Coins} from 'lucide-react'
import type {Point} from './model'

export const number=(val:number,digits=2)=>val.toLocaleString('es-CL',{minimumFractionDigits:digits,maximumFractionDigits:digits})
export const percent=(v:number|null)=>v===null?'—':(v>=0?'+':'−')+number(Math.abs(v))+'%'
export const tone=(v:number|null)=>v===null||v===0?'flat':v>0?'up':'down'
export function date(iso?:string,long=false) {
  if(!iso)return '—'
  return new Date(iso.slice(0,10)+'T12:00Z').toLocaleDateString('es-CL',{day:'2-digit',month:'short',year:long?'numeric':undefined,timeZone:'UTC'}).replaceAll(' de ',' ').replaceAll('.','')
}
export function Emblem({id}:{id:string}){
  if(id==='sp'||id==='cl'||id==='eu')return <svg viewBox="0 0 32 32" aria-hidden className="flag">
    {id==='sp'?<>
      <rect width="32" height="32" fill="#fff"/>
      {Array.from({length:7},(_,i)=><rect key={i} y={i*64/13} width="32" height={32/13} fill="#da3448"/>)}
      <rect width="16.8" height="17.3" fill="#254788"/>
      {Array.from({length:25},(_,i)=><circle key={i} cx={1.6+i%5*3.3} cy={2+Math.floor(i/5)*3.15} r=".72" fill="white"/>)}
    </>:id==='cl'?<>
      <rect width="32" height="32" fill="white"/><rect width="15" height="16" fill="#174187"/><path d="M0 16h32v16H0z" fill="#e63541"/><path d="m8.7 5.1 1 2.8h3.1l-2.5 1.9.9 3-2.5-1.9-2.6 1.9 1-3-2.5-1.9h3.1Z" fill="white"/>
    </>:<>
      <rect width="32" height="32" fill="#1849ae"/>
      {Array.from({length:12},(_,i)=><path key={i} transform={'rotate('+i*30+' 16 16)'} fill="#ffd950" d="m16 4.2.47 1.2 1.32.07-1.03.83.34 1.28L16 6.86l-1.1.72.34-1.28-1.03-.83 1.32-.07Z"/>)}
    </>}
  </svg>
  const Icon=({ac:Globe2,la:Earth,asia:EarthLock,mag:Cpu,chb:Landmark,iei:Landmark,dxy:DollarSign,gold:Coins,oil:Droplet} as Record<string,typeof Globe2>)[id]||Globe2
  return <span className={'flag '+id}><Icon size={20} strokeWidth={1.85}/></span>
}

export function Chart({data,id,big=false}:{data:Point[],id:string,big?:boolean}) {
  const [at,setAt]=useState<number|null>(null)
  if(data.length<2)return <span>—</span>
  const vis=big?data:data.filter((_,i)=>i%Math.ceil(data.length/68)===0||i===data.length-1)
  const ys=vis.map(([,v])=>(v/data[0][1]-1)*100)
  const hi=Math.max(...ys),lo=Math.min(...ys),w=big?550:126,h=big?164:34
  const x=(i:number)=>2+i*(w-4)/(ys.length-1)
  const y=(p:number)=>h-3-(p-lo)*(h-6)/(hi-lo||1)
  const path=ys.map((p,i)=>(i===0?'M':'L')+x(i).toFixed(2)+' '+y(p).toFixed(2)).join('')
  const idx=at==null?vis.length-1:Math.min(at,vis.length-1)
  const mark='fill'+id+(big?'detail':'')
  return <div className={(big?'large ':'mini ')+tone(ys.at(-1)!)} onPointerLeave={()=>setAt(null)}>
    {big&&<div className="readout"><span>{date(vis[idx][0],true)}</span><b>{number(vis[idx][1])}</b><strong>{percent(ys[idx])}</strong></div>}
    <svg aria-hidden viewBox={'0 0 '+w+' '+h} preserveAspectRatio="none" onPointerMove={big?e=>{const b=e.currentTarget.getBoundingClientRect();setAt(Math.max(0,Math.round((e.clientX-b.left)/b.width*(vis.length-1))))}:undefined}>
      <defs><linearGradient id={mark} x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".19"/><stop offset="1" stopColor="currentColor" stopOpacity=".015"/></linearGradient></defs>
      {big&&<path d={'M0 '+y(0)+'h'+w} stroke="#a8b8cb" strokeDasharray="4 4"/>}
      <path d={path+'V'+h+'H2Z'} fill={'url(#'+mark+')'}/>
      <path d={path} fill="none" stroke="currentColor" strokeWidth={big?2:1.65} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
      {big&&<path d={'M'+x(idx)+' 0v'+h} stroke="currentColor" strokeOpacity=".38"/>}
      <circle cx={x(idx)} cy={y(ys[idx])} r={big?4:2} fill="currentColor"/>
    </svg>
    {big&&<div className="axis"><span>{date(vis[0][0],true)}</span><span>{date(vis.at(-1)?.[0],true)}</span></div>}
  </div>
}
