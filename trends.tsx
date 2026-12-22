import {useRef,useState,useEffect} from 'react'
import {ImageDown,FileSpreadsheet} from 'lucide-react'
import {fraction,type Observation,type Position,type Side} from './cot'
import {windows,inWindow,cotFilename,type WindowKey,type TrendMode} from './horizons'
import {date,number,percent} from './visuals'
import {OpenExcel,saveImage,downloadBook} from './reports'
import {cotBook} from './cotbook'

const label={long:'Largos',short:'Cortos',net:'Neto'}
const ink={long:'#155DC5',short:'#C56120',net:'#155DC5'}
const share=(p:Observation,k:Side)=>100*fraction(p,k)
const fmt=(p:Observation,k:Side)=>k==='net'?percent(share(p,k)):number(share(p,k))+'%'
const count=(p:Observation,k:Side)=>number(k==='net'?p.long-p.short:p[k],0)

function History({series,p,mode,range}:{series:Observation[],p:Position,mode:TrendMode,range:WindowKey}){
  const ref=useRef<HTMLDivElement>(null)
  const image=useRef<SVGSVGElement>(null)
  const [width,resize]=useState(850),[cursor,move]=useState<number|null>(null),[error,fail]=useState(false)
  useEffect(()=>{
    const observer=new ResizeObserver(entries=>{const w=entries[0].contentRect.width;if(w)resize(Math.round(w))})
    observer.observe(ref.current!)
    return ()=>observer.disconnect()
  },[])
  const name=cotFilename(p,range,mode)
  const keys:Side[]=mode==='both'?['long','short']:['net']
  const values=series.flatMap(q=>keys.map(k=>share(q,k)))
  const min=Math.min(...values),max=Math.max(...values)
  const step=[.1,.2,.5,1,2,2.5,5,10,15,20,25,50].find(n=>(max-min)/n<=4.8)??50
  const low=Math.floor(min/step),high=Math.max(low+1,Math.ceil(max/step))
  const i=cursor===null?series.length-1:Math.min(series.length-1,cursor)
  const current=series[i],first=series[0],last=series.at(-1)!
  const times=series.map(q=>Date.parse(q.date))
  const selected=[date(current.date,true),...keys.map(k=>label[k]+' '+fmt(current,k)),'Interés abierto '+number(current.oi,0)].join(' · ')
  function pointAt(e:React.PointerEvent<SVGSVGElement>){
    const bounds=e.currentTarget.getBoundingClientRect()
    const ratio=((e.clientX-bounds.left)*width/bounds.width-51)/(width-65)
    const target=times[0]+ratio*(times.at(-1)!-times[0])
    move(times.reduce((a,_,b)=>Math.abs(times[b]-target)<Math.abs(times[a]-target)?b:a,0))
  }
  function graph(report=false){
    const w=report?960:width,h=report?450:width<600?208:253
    const x1=report?84:51,x2=w-(report?50:14),y1=report?110:14,y2=h-(report?78:34)
    const x=(j:number)=>x1+(times[j]-times[0])/(times.at(-1)!-times[0])*(x2-x1)
    const y=(v:number)=>y2-(v/step-low)/(high-low)*(y2-y1)
    // Reserve space for both endpoint labels, including at the larger PNG font size.
    const withYear=range==='3A'||range==='1A'
    const gap=withYear?(report?118:94):(report?84:68)
    const tickX=(t:number)=>Math.max(gap/2,Math.min(w-gap/2,x(t)))
    const labels=Math.max(2,Math.min(8,series.length,Math.floor((tickX(times.length-1)-tickX(0))/(gap+10))+1))
    const j=report?series.length-1:i
    const ticks=[0]
    for(let t=1;t<labels-1;t++){
      const idx=Math.round(t*(times.length-1)/(labels-1))
      if(tickX(idx)-tickX(ticks.at(-1)!)>=gap&&tickX(times.length-1)-tickX(idx)>=gap)ticks.push(idx)
    }
    ticks.push(times.length-1)
    return <svg ref={report?image:undefined} viewBox={'0 0 '+w+' '+h} width={w} height={h} xmlns="http://www.w3.org/2000/svg"
      fontFamily="Arial, sans-serif" fontSize={report?15:12} fill="#516782" aria-hidden="true"
      onPointerMove={report?undefined:pointAt} onPointerDown={report?undefined:pointAt}
      onPointerLeave={report?undefined:e=>{if(e.pointerType==='mouse')move(null)}}>
      <rect width={w} height={h} fill="#fff"/>
      {report&&<g textAnchor="middle">
        <rect x="189" width="582" y="16" height="37" rx="19" fill="#154eaf"/>
        <text x={w/2} y="42" fontSize="20" fill="white">{p.name} · {mode==='both'?'Largos y cortos':'Posición neta'}</text>
        {keys.map((k,t)=><text key={k} x={w/2+(t-(keys.length-1)/2)*185} y="81" fill={ink[k]} fontWeight="bold">{label[k]} {fmt(last,k)}</text>)}
        <text x={w/2} y={h-17} fill="#627591">Fuente: CFTC · {p.group} · % del interés abierto · {date(first.date,true)} – {date(last.date,true)}</text>
      </g>}
      {Array.from({length:high-low+1},(_,n)=>{
        const v=(low+n)*step
        return <g key={n}><line x1={x1} x2={x2} y1={y(v)} y2={y(v)} stroke={v===0?'#95a9c2':'#e1e8f1'} strokeWidth={v===0?1.4:1}/>
          <text x={x1-9} y={y(v)+4} textAnchor="end">{number(v,Number.isInteger(v)?0:1)}%</text></g>
      })}
      {ticks.map(idx=><text key={idx} x={tickX(idx)} y={y2+(report?30:24)} textAnchor="middle">
        {date(series[idx].date,withYear)}</text>)}
      {!report&&<line x1={x(j)} x2={x(j)} y1={y1} y2={y2} stroke="#91a8c4" strokeDasharray="4 3"/>}
      {keys.map(k=><g key={k}>
        <polyline points={series.map((q,t)=>x(t).toFixed(2)+','+y(share(q,k)).toFixed(2)).join(' ')} stroke={ink[k]} fill="none" strokeWidth={report?3:2.35} strokeLinejoin="round" strokeLinecap="round"/>
        <circle cx={x(j)} cy={y(share(series[j],k))} r={4.7} fill={ink[k]} stroke="white" strokeWidth={1.7}/>
      </g>)}
    </svg>
  }
  async function save(kind:'excel'|'png'){
    fail(false)
    try{
      if(kind==='excel')downloadBook(cotBook(p,series,mode),name)
      else await saveImage(image.current!,name)
    }catch{fail(true)}
  }
  return <>
    <div className="evolution">
      <div ref={ref} className="timeline" role="slider" aria-label={'Explorar informes de '+p.name} tabIndex={0}
        aria-valuemin={1} aria-valuemax={series.length} aria-valuenow={i+1} aria-valuetext={selected}
        onKeyDown={e=>{
          const next:Record<string,number>={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i+1,ArrowDown:i-1,Home:0,End:series.length-1,Escape:series.length-1}
          if(Object.hasOwn(next,e.key)){e.preventDefault();move(Math.min(series.length-1,Math.max(0,next[e.key])))}
        }} onBlur={()=>move(null)}>{graph()}</div>
      <div className="trendValues">
        <div className="trendStamp"><b>{date(current.date,true)}</b><small>{i===series.length-1?'Último corte':'Corte seleccionado'}</small></div>
        {keys.map(k=><div key={k}><span><i style={{background:ink[k]}}/>{label[k]}</span><b style={{color:ink[k]}}>{fmt(current,k)}</b><small>{count(current,k)} contratos</small></div>)}
        <div className="trendOi"><span>Interés abierto</span><b>{number(current.oi,0)}</b></div>
      </div>
    </div>
    <div className="trendFoot">
      <span>{series.length} informes · {date(first.date,true)} – {date(last.date,true)} · {p.group}</span>
      <div className="exports">
        <button onClick={()=>save('png')} title="Descargar gráfico de posiciones en PNG"><ImageDown size={15}/>PNG</button>
        <button onClick={()=>save('excel')} className="book" title="Descargar gráfico editable y datos de posiciones"><FileSpreadsheet size={15}/>Excel</button>
        <OpenExcel file={name+'.xlsx'}/>
      </div>
      {error&&<span role="alert">No se pudo generar el archivo.</span>}
    </div>
    <div hidden>{graph(true)}</div>
  </>
}

export function Trends({p,markets,choose}:{p:Position,markets:Position[],choose:(code:string)=>void}){
  const [range,windowTo]=useState<WindowKey>('1A'),[mode,show]=useState<TrendMode>('both')
  const series=inWindow(p,range)
  return <section className="trend" id="evolucion" aria-labelledby="trendTitle">
    <div className="trendHead">
      <div><h3 id="trendTitle">Evolución de posiciones</h3><span>% del interés abierto</span></div>
      <select aria-label="Mercado de futuros" value={p.code} onChange={e=>choose(e.target.value)}>
        {markets.map(q=><option key={q.code} value={q.code}>{q.name}</option>)}
      </select>
      <div className="periods" role="group" aria-label="Series de posiciones">
        <button aria-pressed={mode==='both'} onClick={()=>show('both')}>Largos y cortos</button>
        <button aria-pressed={mode==='net'} onClick={()=>show('net')}>Neto</button>
      </div>
      <div className="periods" role="group" aria-label="Historia de posiciones">
        {(Object.keys(windows) as WindowKey[]).map(k=><button key={k} aria-pressed={range===k} onClick={()=>windowTo(k)}>{k}</button>)}
      </div>
    </div>
    {series.length>1?<History key={p.code+range+mode} series={series} p={p} mode={mode} range={range}/>:<p>Sin historial suficiente para este período.</p>}
  </section>
}
