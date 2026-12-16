import {createContext,useContext,useRef,useState} from 'react'
import {FileSpreadsheet, Download, ImageDown, ChartLine, Table2,ChevronDown} from 'lucide-react'
import {markets,type Snapshot,type Currency} from './model'
import {type Report,report,scaleFor} from './data'
import {date,number,percent,tone,Emblem} from './visuals'

import {ExternalLink} from 'lucide-react'
import {fileFor} from './returns'
import {individualName} from './files'
import {workbook} from './workbook'
export const SnapshotContext=createContext<Snapshot|null>(null)
export function downloadBook(bytes:Uint8Array,filename:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
  a.download=filename+'.xlsx';document.body.appendChild(a);a.click();a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export function OpenExcel({file}:{file:string}){
  const [hint,setHint]=useState(false)
  if(!file||location.protocol==='file:')return null
  return <button className="openOffice" aria-label="Abrir en Excel" title="Abrir el último corte en Excel de escritorio" onClick={()=>{
    const url=new URL('excel/'+file,location.href)
    setHint(true)
    setTimeout(()=>setHint(false),4800)
    location.href='ms-excel:ofv|u|'+url.href
  }}><ExternalLink size={15}/>{hint&&<span role="status" className="toast">Si no se abre, usa la descarga de Excel.</span>}</button>
}
export function ExcelLinks({items,compare='',compact=false}:{items:{id:string,cur:Currency}[],compare?:string,compact?:boolean}){
  const data=useContext(SnapshotContext)
  if(!data||!items.length)return null
  return <div className="xlLinks"><OpenExcel file={fileFor(data,individualName(items,compare))}/><button className="xlsx" onClick={()=>{
    const sheets=items.map(item=>report(data,item,compare)).filter(r=>r!==null)
    if(sheets.length)downloadBook(workbook(sheets),'SIGAL-'+(sheets.length===1?sheets[0].tab:'Reportes')+(data.reinvest?'-reinv-':'-precio-')+data.checked.slice(0,10))
  }} title="Descargar libro con gráficos editables">{compact?<Download size={16}/>:<FileSpreadsheet size={18}/>}<span>{compact?'Excel':'Descargar Excel'}</span></button></div>
}
export function ViewSwitch({gallery,setGallery}:{gallery:boolean,setGallery:(on:boolean)=>void}){
  return <div className="viewSwitch" aria-label="Vista de instrumentos">
    <button aria-pressed={!gallery} onClick={()=>setGallery(false)}><Table2 size={16}/>Tabla</button>
    <button aria-pressed={gallery} onClick={()=>setGallery(true)}><ChartLine size={17}/>Gráficos</button>
  </div>
}
export function Compare({value,onChange,exclude}:{value:string,onChange:(s:string)=>void,exclude?:string}){
  return <label className="compare">Comparar con
    <span><select value={value} onChange={e=>onChange(e.target.value)}>
      <option value="">Sin comparación</option>
      {markets.filter(m=>m.id!==exclude).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
    </select><ChevronDown size={16}/></span>
  </label>
}
export async function saveImage(svg:SVGSVGElement,filename:string){
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml;charset=utf-8'}))
  try{
    const img=new Image();img.src=url;await img.decode()
    const canvas=document.createElement('canvas');canvas.width=2160;canvas.height=Math.round(2160*svg.viewBox.baseVal.height/svg.viewBox.baseVal.width)
    const ctx=canvas.getContext('2d')
    if(!ctx)throw Error()
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'))
    const a=document.createElement('a')
    a.download=filename+'.png';a.href=URL.createObjectURL(png)
    document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }finally{URL.revokeObjectURL(url)}
}
export function ReportCard({r,controls,detail=false}:{r:Report,controls?:React.ReactNode,detail?:boolean}){
  const ref=useRef<SVGSVGElement>(null)
  const [error,setError]=useState(false)
  const {start,end,ticks,digits}=scaleFor(r)
  const {rows,other,cur,instrument:m,latest}=r
  const x=(i:number)=>100+560*i/(rows.length-1)
  const y=(v:number)=>290-206*(v-start)/(end-start)
  const color=other?'#173E68':'#15658A',gray='#828D94'
  const line=(secondary=false)=>rows.map((p,i)=>{
    const v=secondary?p.refLevel:p.level
    if(v===undefined)return ''
    return (i===0||secondary&&rows[i-1]?.refLevel===undefined?'M':'L')+x(i)+' '+y(v)
  }).join(' ')
  const width=Math.min(682,Math.max(357,r.title.length*10+52))
  const font=Math.min(22,1100/r.title.length)
  const lastRef=rows.findLast(p=>p.refDate)?.refDate
  const titleId='graphic-'+(detail?'detail-':'')+m.id
  const notes=(r.lag?'Datos con rezago. ':'')+'SIGAL · Fuentes en Metodología'
  return <section className={'reportCard'+(detail?' embedded':'')}>
    {!detail&&<div className="reportHead"><Emblem id={m.id}/><div><b>{m.region}</b><small>{m.ticker}</small></div><strong className={tone(latest.ytd)}>{percent(latest.ytd*100)}</strong>{controls}</div>}
    <svg ref={ref} viewBox="0 0 720 420" width="720" height="420" xmlns="http://www.w3.org/2000/svg" aria-labelledby={titleId} role="img" fontFamily="Calibri, Arial, sans-serif" fontSize="17" fill="#445466">
      <title id={titleId}>{r.title}, evolución mensual hasta el {date(latest.date,true)}</title>
      <rect width="720" height="420" fill="white"/>
      <rect x={(720-width)/2} y="18" width={width} height="36" rx="18" fill="#164BA6"/>
      <text x="360" y="43" textAnchor="middle" fill="white" fontSize={font}>{r.title}</text>
      {ticks.map((v,i)=><g key={i}><path d={'M89 '+y(v)+'H672'} stroke="#dce2e9" strokeWidth="1.1"/><text x="79" y={y(v)+5} textAnchor="end">{number(v,digits)}</text></g>)}
      {rows.map((p,i)=><text key={p.label} transform={'translate('+x(i)+' 310) rotate(-48)'} textAnchor="end">{p.label}</text>)}
      {other&&<path d={line(true)} stroke={gray} fill="none" strokeWidth="3.8" strokeLinejoin="round"/>}
      <path d={line()} stroke={color} fill="none" strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round"/>
      {rows.map((p,i)=><circle key={i} cx={x(i)} cy={y(p.level)} r="10" fill="transparent"><title>{date(p.date,true)} · {number(p.level)}{p.refLevel===undefined?'':' / '+number(p.refLevel)}</title></circle>)}
      {other&&<g><path d="M65 367h36" stroke={color} strokeWidth="4"/><text x="110" y="372">{r.label}</text><path d="M375 367h36" stroke={gray} strokeWidth="4"/><text x="420" y="372">{r.reference}</text></g>}
      <text x="28" y="404" fontSize="15" fill="#687584">{notes}</text>
      <text x="692" y="404" textAnchor="end" fontSize="15" fill="#687584">{date(latest.date,true)}{other&&latest.date!==lastRef?' / ref. '+date(lastRef,true):''}</text>
    </svg>
    <div className="reportFoot">
      <button className="png" onClick={()=>{setError(false);if(ref.current)saveImage(ref.current,'SIGAL-'+r.tab+(other?'-vs-'+other.id:'')+'-'+cur+'-'+latest.date).catch(()=>setError(true))}}><ImageDown size={16}/>PNG</button>
      <ExcelLinks items={[{id:m.id,cur}]} compare={other?.id} compact/>
    </div>
    {error&&<small role="alert">No se pudo descargar la imagen. Vuelve a intentarlo.</small>}
  </section>
}
