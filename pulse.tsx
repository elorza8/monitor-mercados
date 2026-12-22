import {Matrix} from './matrix'
import {Breakdown} from './breakdown'
import {useState,useRef} from 'react'
import {RefreshCw,ImageDown,FileSpreadsheet,ChevronDown,ArrowDownRight,ArrowUpRight} from 'lucide-react'
import {santiago,type Currency,type Snapshot} from './model'
import {ranking,periods,views,scale,limits,type Ranked,type View,type Period} from './rank'
import {countries} from './universe'
import world from './world.json'
import {rankingBook} from './workbook'
import {date,number,percent,tone} from './visuals'
import {etfLabel,fileFor} from './returns'
import {rankingName} from './files'
import {downloadBook,saveImage,OpenExcel} from './reports'

const zones=[...new Set(countries.map(c=>c.region))]
const blue='#233cf5',neutral='#9aafca'
const colors=['#a92946','#d64759','#ed7b7d','#fac2be','#e6e9ef','#a5e4cb','#5fc89e','#1c9e76','#057351']
function color(v:number|null,limit:number){
  if(v===null)return '#dce3ec'
  const n=Math.ceil(Math.min(1,Math.abs(v)/limit)*4)
  return colors[4+Math.sign(v)*n]
}
function label(r:Ranked){
  return r.name+' · '+r.symbol+' · '+(r.first&&r.last?date(r.first[0],true)+' – '+date(r.last[0],true)+' · '+percent(r.value):'Sin datos comparables')+(r.lag?' · Con rezago':'')
}
function details(r:Ranked){
  return r.refSymbol?' · '+r.refSymbol+' '+percent(r.ref)+(r.ref!==null&&r.value!==null?' · '+number(r.value-r.ref)+' pp':''):''
}
const dates=(rows:Ranked[])=>rows.flatMap(r=>r.last?[r.last[0]]:[]).sort()
function asOf(rows:Ranked[]){
  const ends=dates(rows)
  return !ends.length?'Sin datos':(ends[0]!==ends.at(-1)?date(ends[0])+' – ':'')+date(ends.at(-1),true)
}
function Bars({rows,title,dual,filename,currency,file,onPick}:{onPick:(id:string)=>void,file:string,currency:Currency,rows:Ranked[],title:string,dual:boolean,filename:string}){
  const ref=useRef<SVGSVGElement>(null)
  const [highlight,hover]=useState('')
  const pick=(id:string)=>{hover(id);onPick(id)}
  const [error,setError]=useState(false)
  const {ticks,start,end,digits}=scale(rows)
  const pos=(v:number)=>238+390*(v-start)/(end-start)
  const h=43+rows.length*36,active=rows.find(r=>r.id===highlight)??rows[0]
  const relative=(v:number)=>(v-start)*100/(end-start)+'%'
  function mobile(v:number|null,fill:string,top:string){
    return v!==null&&<i style={{left:relative(Math.min(v,0)),width:Math.abs(v)*100/(end-start)+'%',top,height:dual?6:9,background:fill}}/>
  }
  const heading=title+' · '+asOf(rows)
  function bar(v:number|null,y:number,fill:string){
    return v!==null&&<rect x={pos(Math.min(v,0))} y={y} width={Math.abs(pos(v)-pos(0))} height={dual?8:12} fill={fill}/>
  }
  async function image(){
    if(!ref.current)return
    setError(false)
    const svg=ref.current.cloneNode(true) as SVGSVGElement
    svg.querySelectorAll('.screenOnly').forEach(el=>el.remove())
    svg.querySelectorAll('.printOnly').forEach(el=>el.removeAttribute('display'))
    svg.setAttribute('viewBox','0 -36 740 '+(h+72))
    svg.setAttribute('width','740');svg.setAttribute('height',String(h+72))
    try{await saveImage(svg,filename)}catch{setError(true)}
  }
  return <section className="panel ranking">
    <div className="boxTitle"><h2>Ranking de rendimiento</h2>
      <div className="exports">{rows.some(r=>r.last)&&<OpenExcel file={file}/>}<button onClick={image} aria-label="Descargar ranking en PNG"><ImageDown size={16}/>PNG</button>
      <button className="book" disabled={!rows.some(r=>r.last)} onClick={()=>downloadBook(rankingBook(rows,heading,currency),filename)} aria-label="Descargar ranking en Excel"><FileSpreadsheet size={16}/>Excel</button></div>
    </div>
    <div className="subline">{title}{dual&&<span className="keys"><i/>Igual peso <i/>Capitalización</span>}</div>
    <div className="scrollBars" key={title}>
      <div className="mobileBars">{rows.map(r=><button key={r.id} onClick={()=>pick(r.id)} aria-label={label(r)+details(r)}>
        <span>{r.name}{r.lag?' *':''}</span>
        <span><i style={{left:relative(0)}}/>{mobile(r.value,blue,dual?'calc(50% - 7px)':'calc(50% - 4px)')}{dual&&mobile(r.ref,neutral,'calc(50% + 1px)')}</span>
        <b>{percent(r.value)}{dual&&<small>{percent(r.ref)}</small>}</b>
      </button>)}</div>
      <svg ref={ref} width="740" height={h} viewBox={'0 0 740 '+h} xmlns="http://www.w3.org/2000/svg" fontFamily="Calibri,Arial,sans-serif" fontSize="18" fill="#485b76" role="group" aria-label={title}>
        <rect x="0" y="-36" width="740" height={h+72} fill="white"/>
        <g className="printOnly" display="none"><text x="18" y="-10" fontWeight="bold" fill="#163865">{title}</text>
        <text x="18" y={h+20} fontSize="13">SIGAL · Rendimientos referenciales{dual?'   |   Azul = igual peso, gris = capitalización':''}</text><text x="722" y={h+20} fontSize="13" textAnchor="end">{asOf(rows)}</text></g>
        <path d={'M'+pos(0)+' 3V'+(h-42)} stroke="#bdc9d9" strokeWidth="1.5"/>
        {ticks.map((v,i)=><text key={i} x={pos(v)} y={h-10} textAnchor="middle" fill="#64728b" fontSize="16">{number(v,digits)}%</text>)}
        {rows.map((r,i)=><g key={r.id} transform={'translate(0 '+(i*36+18)+')'} style={{cursor:'pointer'}} role="button" tabIndex={0} aria-label={label(r)+details(r)} onFocus={()=>hover(r.id)} onMouseEnter={()=>hover(r.id)} onClick={()=>pick(r.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' ')pick(r.id)}}>
          <title>{label(r)+details(r)}</title>
          <rect className="screenOnly" width="740" height="35" y="-17" rx="4" fill={highlight===r.id?'#155ec80a':'transparent'}/>
          <text x="220" y="6" textAnchor="end" fontSize={r.name.length>22?17:18}>{r.name}{r.lag?' *':''}</text>
          {bar(r.value,dual?-10:-6,blue)}{dual&&bar(r.ref,1,neutral)}
          <text textAnchor="end" x="733" y={dual?-1:6} fontSize={dual?15:17} fontWeight="bold" fill="#233d63">{percent(r.value)}</text>
          {dual&&<text textAnchor="end" x="733" y="14" fontSize="14" fill="#607188">{percent(r.ref)}</text>}
        </g>)}
      </svg>
    </div>
    <div className="readLine">{active&&<><b>{active.name}</b><span>{active.symbol} · {active.first?date(active.first[0],true)+' – '+date(active.last?.[0],true):'Sin datos comparables'}{details(active)}{active.lag?' · Con rezago':''}</span><strong className={tone(active.value)}>{percent(active.value)}</strong></>}</div>
    {error&&<small role="alert">No se pudo generar el PNG.</small>}
  </section>
}
function World({rows,period,cur,filename,mode,inspect}:{inspect:(id:string)=>void,mode:string,rows:Ranked[],period:Period,cur:Currency,filename:string}){
  const [selected,select]=useState('CL')
  const [hover,setHover]=useState('')
  const [error,setError]=useState(false)
  const ref=useRef<SVGSVGElement>(null)
  const byIso=new Map(rows.map(r=>[r.iso!,r]))
  const active=byIso.get(hover)||byIso.get(selected)!
  const limit=period==='ytd'?20:period==='day'?3:6
  const plus=rows.filter(r=>r.value!==null&&r.value>0).length
  const minus=rows.filter(r=>r.value!==null&&r.value<0).length
  const title='Mapa bursátil · '+periods[period]+' · '+cur+' · '+mode
  const action=(iso:string)=>({onMouseEnter:()=>setHover(iso),onMouseLeave:()=>setHover(''),onClick:()=>{select(iso);setHover('')}})
  async function image(){
    if(!ref.current)return
    const svg=ref.current.cloneNode(true) as SVGSVGElement
    svg.querySelectorAll('.printOnly').forEach(el=>el.removeAttribute('display'))
    svg.querySelectorAll('[data-active]').forEach(el=>{el.setAttribute('stroke','white');el.setAttribute('stroke-width','0.8')})
    svg.setAttribute('viewBox','0 -50 1080 590');svg.setAttribute('height','590')
    try{await saveImage(svg,filename)}catch{setError(true)}
  }
  return <section className="panel atlas">
    <div className="boxTitle"><h2>Mapa bursátil</h2><div className="exports"><button onClick={image} aria-label="Descargar mapa en PNG"><ImageDown size={16}/>PNG</button></div></div>
    <div className="subline">{periods[period]} · {cur} · {rows.filter(r=>r.value!==null).length} mercados<span className="counts"><b className="up">↑ {plus}</b><b className="down">↓ {minus}</b></span></div>
    <svg ref={ref} role="img" aria-label={title} width="1080" height="460" viewBox="0 0 1080 460" xmlns="http://www.w3.org/2000/svg" fontFamily="Arial,sans-serif">
      <rect x="0" y="-50" width="1080" height="590" fill="white"/>
      <g className="printOnly" display="none" fill="#213f68">
        <text x="30" y="-9" fontWeight="bold" fontSize="27">{title}</text><text x="1040" y="-9" textAnchor="end" fontSize="20">{asOf(rows)}</text>
        {colors.map((c,i)=><rect key={i} x={335+i*45} y="470" width="45" height="15" fill={c}/>)}
        <text x="320" y="484" textAnchor="end" fontSize="20">≤ −{limit}%</text><text x="756" y="484" fontSize="20">≥ +{limit}%</text>
        <text x="540" y="521" fontSize="17" textAnchor="middle">Mercados de renta variable · Gris sin cobertura o sin variación · SIGAL · Fuentes en el monitor</text>
      </g>
      {world.map(({iso,d,name})=>{
        const r=byIso.get(iso),on=active.iso===iso
        return <path key={iso} d={d} fillRule="evenodd" fill={color(r?.value??null,limit)} stroke={on?'#10294b':'white'} strokeWidth={on?2.3:.9} data-active={on||undefined} {...(r?action(iso):{})} style={{cursor:r?'pointer':'default'}}><title>{r?label(r):name+' · Sin cobertura'}</title></path>
      })}
      {[['SG',851,268],['HK',876,201]].map(([iso,x,y])=><circle key={iso} cx={x} cy={y} r="5.3" stroke="#ffffff" strokeWidth="1.5" fill={color(byIso.get(String(iso))?.value??null,limit)} {...action(String(iso))}><title>{label(byIso.get(String(iso))!)}</title></circle>)}
    </svg>
    <div className="scale"><span>−{limit}%</span><div>{colors.map(c=><i key={c} style={{background:c}}/>)}</div><span>+{limit}%</span><span className="missing">Sin datos</span></div>
    <div className="countrySelect"><label><select aria-label="Mercado del mapa" value={active.iso} onChange={e=>{setHover('');select(e.target.value)}}>{[...rows].sort((a,b)=>a.name.localeCompare(b.name,'es')).map(r=><option key={r.id} value={r.iso}>{r.name}</option>)}</select><ChevronDown size={15}/></label>
    <span>{active.symbol}{active.lag?' · Con rezago':''}<small>{active.first?date(active.first[0])+' – '+date(active.last?.[0]):'Sin datos comparables'}</small></span>
    <strong className={tone(active.value)}>{percent(active.value)}</strong></div>
    <button className="mapCalc" onClick={()=>inspect(active.id)}>{active.method==='ETF'?'Precio '+percent(active.price)+'  ·  Con repartos '+percent(active.total):active.method} · Ver cálculo ↗</button>
    <div className="leaders">{[true,false].map(up=><div key={String(up)}>
      <b>{up?<ArrowUpRight size={17} color="#0a916f"/>:<ArrowDownRight size={17} color="#ca4050"/>}{up?'Mayores alzas':'Mayores caídas'}</b>
      {(up?plus:minus)===0&&<small>Sin {up?'alzas':'caídas'}</small>}
      {(up?rows:[...rows].reverse()).filter(r=>r.value!==null&&(up?r.value>0:r.value<0)).slice(0,3).map(r=><button key={r.id} onClick={()=>select(r.iso!)}>{r.name}<strong className={tone(r.value)}>{percent(r.value)}</strong></button>)}
    </div>)}</div>
    {error&&<small role="alert">No se pudo generar el PNG.</small>}
  </section>
}
export function Pulse({raw,setIncome,data,cur,loading,update}:{raw:Snapshot,setIncome:(b:boolean)=>void,data:Snapshot,cur:Currency,loading:boolean,update:()=>void}){
  const [period,change]=useState<Period>(raw.paused?'week':'ytd'),[view,switchTo]=useState<View>('assets'),[zone,filter]=useState('')
  const [focus,pick]=useState(''),[opened,reveal]=useState(0)
  const day=santiago(new Date(data.checked)),{start}=limits(period,day)
  const rows=ranking(data,cur,period,view,zone),geo=ranking(data,cur,period,'countries')
  const mode=etfLabel(data)
  const filename='SIGAL-'+period+'-'+cur+'-'+day+(data.reinvest?'-reinv':'-precio')
  const local=location.protocol==='file:'
  const largeMoves=rows.filter(r=>period==='day'&&r.total!==null&&Math.abs(r.total)>=10)
  const info=period==='ytd'?'Desde el último cierre de '+(data.year-1):period==='day'?'Últimas dos observaciones por mercado':'Base '+date(rows.find(r=>r.first)?.first?.[0])+' · '+asOf(rows)
  return <>
    <div className="pulseControls">
      <div className="periods" role="group" aria-label="Horizonte">{(Object.keys(periods) as Period[]).map(k=><button key={k} aria-pressed={k===period} onClick={()=>change(k)}>{periods[k]}</button>)}</div>
      <span>{info}</span>
      {raw.income&&<div className="incomeSwitch"><span>ETF</span><div className="periods" role="group" aria-label="Retorno de ETF en EE.UU."><button aria-pressed={!!data.reinvest} onClick={()=>setIncome(true)}>Con repartos</button><button aria-pressed={!data.reinvest} onClick={()=>setIncome(false)}>Solo precio</button></div></div>}
      {raw.paused?<small className="paused">Actualización en pausa</small>:local?<small>Archivo sin conexión · datos guardados</small>:<button className="sync" onClick={update} disabled={loading}><RefreshCw size={15} className={loading?'spin':''}/>{loading?'Consultando…':'Cada 15 min'}</button>}
    </div>
    <div className="sections" role="group" aria-label="Contenido del ranking">{(Object.keys(views) as View[]).map(k=><button key={k} aria-pressed={view===k} onClick={()=>{switchTo(k);pick('')}}>{views[k]}</button>)}
      {view==='countries'&&<select aria-label="Filtrar ranking por región" value={zone} onChange={e=>filter(e.target.value)}><option value="">Todas las regiones</option>{zones.map(r=><option key={r}>{r}</option>)}</select>}
    </div>
    <Breakdown rows={rows} id={focus} cur={cur} adjusted={!!data.reinvest} pick={pick} filename={filename+'-'+view} opened={opened}/>
    <div className="pulseGrid">
      <Bars onPick={id=>{pick(id);reveal(n=>n+1)}} file={fileFor(data,rankingName(view,period,cur,zone))} currency={cur} rows={rows} dual={view==='equal'} title={views[view]+' · '+periods[period]+' · '+cur+(view==='countries'&&zone?' · '+zone:view==='sectors'||view==='equal'?' · EE.UU.':'')+' · '+mode} filename={filename+'-'+view}/>
      <World inspect={id=>{filter('');switchTo('countries');pick(id);reveal(n=>n+1)}} mode={mode} rows={geo} cur={cur} period={period} filename={filename+'-Mapa'}/>
    </div>
    {!!raw.income?.issues.length&&<div className="quality">Ajuste pendiente para {raw.income.issues.map(id=>id==='asia'?'EEMA':id.toUpperCase()).join(', ')}. El retorno con repartos se omite hasta verificar los datos.</div>}
    {period!=='previous'&&largeMoves.length>0&&<div className="quality">Variación entre las dos últimas observaciones de al menos 10% en valor absoluto · {largeMoves.map(r=>r.symbol).join(', ')}. Conviene verificar el precio y posibles ajustes antes de usarlo en un informe.</div>}
    <div className="fineprint"><span>{view==='assets'?'Bonos Chile usa CFIETFCC, de deuda corporativa local. ':view==='equal'?'Igual peso frente a capitalización en el S&P 500 y sus sectores, usando las últimas fechas comunes. ':view==='sectors'?'ETF sectoriales del S&P 500. ':''}El ajuste por repartos cubre los ETF. El IPSA ya incorpora dividendos y los futuros pueden cambiar de contrato.</span><span>{data.closed?'Cierres de mercado':'Datos referenciales · El corte intradiario puede variar.'}</span></div>
    <Matrix switchView={v=>{switchTo(v);pick('');filter('')}} data={data} cur={cur} view={view} zone={zone} inspect={(id,p)=>{change(p);pick(id);reveal(n=>n+1)}}/>
  </>
}
