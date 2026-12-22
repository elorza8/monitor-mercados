import {useMemo,useRef,useState} from 'react'
import {ArrowDown,ArrowUp,ArrowUpDown,Download,Search,X} from 'lucide-react'
import {santiago,type Snapshot,type Currency} from './model'
import {ranking,periods,views,type Period,type View,type Ranked} from './rank'
import {etfLabel} from './returns'
import {date,percent} from './visuals'

const columns:Period[]=['day','week','previous','ytd']
type Row=Record<Period,Ranked>
type SortKey='name'|Period
const normalize=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
const spread=(r:Ranked)=>r.value===null||r.ref===null?null:r.value-r.ref
const metric=(r:Ranked,diff:boolean)=>diff?spread(r):r.value
const label=(v:number|null,diff:boolean)=>diff?percent(v).replace('%',' pp'):percent(v)

// Each period ranks the same universe independently. Join by identifier, never by position.
function comparePeriods(data:Snapshot,cur:Currency,view:View,zone:string):Row[]{
  const byId=(p:Period)=>new Map(ranking(data,cur,p,view,zone).map(r=>[r.id,r]))
  const day=byId('day'),previous=byId('previous'),ytd=byId('ytd')
  return ranking(data,cur,'week',view,zone).map(week=>({
    day:day.get(week.id)!,week,previous:previous.get(week.id)!,ytd:ytd.get(week.id)!
  }))
}
function order(key:SortKey,ascending:boolean,diff:boolean){
  const sign=ascending?1:-1
  return (a:Row,b:Row)=>{
    const names=a.week.name.localeCompare(b.week.name,'es')
    if(key==='name')return sign*names
    const x=metric(a[key],diff),y=metric(b[key],diff)
    if(x===y)return names
    if(x===null)return 1
    if(y===null)return -1
    return sign*(x-y)
  }
}
function matrixCSV(rows:Row[],data:Snapshot,cur:Currency,view:View,diff:boolean){
  const num=(v?:number|null)=>v==null?'':v.toFixed(8).replace('.',',')
  const cut=santiago(new Date(data.checked))
  const lines=[
    ['Vista','Región','Mercado','Ticker','Moneda','Método','Modo ETF','Corte Chile','Período','Fecha inicial','Fecha final',
     diff?'Diferencia (pp)':'Rendimiento (%)','Estado',...(view==='equal'?
      ['Referencia','Rendimiento referencia (%)',diff?'Rendimiento igual peso (%)':'Diferencia (pp)']:[])],
    ...rows.flatMap(row=>columns.map(p=>{
      const r=row[p]
      return [views[view],r.region,r.name,r.symbol,cur,r.method,etfLabel(data),cut,periods[p],r.first?.[0],r.last?.[0],
        num(metric(r,diff)),r.note,...(view==='equal'?[r.refSymbol,num(r.ref),num(diff?r.value:spread(r))]:[])]
    }))
  ]
  const content=lines.map(row=>row.map(v=>'"'+(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:'text/csv;charset=utf-8'}))
  a.download=['SIGAL','comparador',view,diff?'diferencia':'rendimiento',cur,data.reinvest?'reinv':'precio',cut].join('-')+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}

export function Matrix({data,cur,view,zone,inspect,switchView}:{data:Snapshot,cur:Currency,view:View,zone:string,inspect:(id:string,p:Period)=>void,switchView:(v:View)=>void}){
  const scope=view==='countries'?zone:''
  const [search,setSearch]=useState({view,scope,text:''})
  const [sort,setSort]=useState<{key:SortKey,ascending:boolean}>({key:'week',ascending:false})
  const [difference,toggle]=useState(false)
  const input=useRef<HTMLInputElement>(null)
  const scroll=useRef<HTMLDivElement>(null)
  const diff=view==='equal'&&difference
  const query=search.view===view&&search.scope===scope?search.text:''
  const all=useMemo(()=>comparePeriods(data,cur,view,scope),[data,cur,view,scope])
  const rows=all.filter(({week:r})=>normalize([r.name,r.symbol,r.refSymbol,r.region].join(' ')).includes(normalize(query)))
    .sort(order(sort.key,sort.ascending,diff))
  // Keep intensities stable while searching, even if the largest move is filtered out.
  const maxima=new Map(columns.map(p=>[p,Math.max(0,...all.map(r=>Math.abs(metric(r[p],diff)??0)))]))
  const late=rows.some(r=>columns.some(p=>r[p].lag&&metric(r[p],diff)!==null))
  const context=[cur,etfLabel(data),date(santiago(new Date(data.checked)),true)].join(' · ')
  const title=[views[view],scope,context].filter(Boolean).join(' · ')
  function resetTop(){if(scroll.current)scroll.current.scrollTop=0}
  function find(text:string){setSearch({view,scope,text});resetTop()}
  function header(k:SortKey){
    const active=sort.key===k
    const Icon=active?sort.ascending?ArrowUp:ArrowDown:ArrowUpDown
    const ascending=active?!sort.ascending:k==='name'
    const name=k==='name'?'Mercado':periods[k]
    return <th key={k} scope="col" aria-sort={active?sort.ascending?'ascending':'descending':undefined}>
      <button onClick={()=>{setSort({key:k,ascending});resetTop()}} title={'Ordenar '+name+' en orden '+(ascending?'ascendente':'descendente')}>
        {name}<Icon size={14} aria-hidden="true"/>
      </button>
    </th>
  }
  function cell(r:Ranked,p:Period){
    const v=metric(r,diff),display=label(v,diff)
    const alpha=v?0.07+0.28*Math.sqrt(Math.abs(v)/maxima.get(p)!):0
    const background=v===null?'#eef2f7':v===0?'#f8fafc':(v>0?'rgba(9,169,120,':'rgba(232,75,93,')+alpha+')'
    const tip=[r.name,periods[p],display,r.first&&date(r.first[0],true)+' – '+date(r.last?.[0],true),
      r.refSymbol&&r.symbol+' '+percent(r.value)+' · '+r.refSymbol+' '+percent(r.ref),r.note].filter(Boolean).join(' · ')
    return <td key={p} style={{background}}>
      <button className={v===null?'mxMissing':v===0?'':v>0?'mxUp':'mxDown'} title={tip} aria-label={tip+' · Ver cálculo'} onClick={()=>inspect(r.id,p)}>
        {display}{r.lag&&v!==null&&<sup>*</sup>}
      </button>
    </td>
  }
  return <section id="comparador" className="panel matrix" aria-labelledby="mxTitle">
    <div className="mxTools">
      <div className="mxHeading"><h2 id="mxTitle">Comparador de rendimientos</h2><p>{context}</p></div>
      <div className="mxView">
        <select aria-label="Vista del comparador" value={view} onChange={e=>{find('');switchView(e.target.value as View)}}>
          {(Object.keys(views) as View[]).map(v=><option value={v} key={v}>{views[v]}</option>)}
        </select>
        {scope&&<button onClick={()=>{find('');switchView('countries')}} aria-label={'Quitar filtro de '+scope} title="Mostrar todos los países">{scope}<X size={14}/></button>}
      </div>
      {view==='equal'&&<div className="mxMode" role="group" aria-label="Medida de los equiponderados">
        <button aria-pressed={!diff} onClick={()=>{toggle(false);resetTop()}}>Igual peso</button>
        <button aria-pressed={diff} onClick={()=>{toggle(true);resetTop()}}>Diferencia (pp)</button>
      </div>}
      <div className="mxSearch"><Search size={16} aria-hidden="true"/>
        <input ref={input} aria-label="Buscar en el comparador" placeholder="Nombre o ticker" value={query} onChange={e=>find(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')find('')}}/>
        {query&&<button aria-label="Limpiar búsqueda" onClick={()=>{find('');input.current?.focus()}}><X size={16}/></button>}
      </div>
      <button className="mxCSV" disabled={!rows.length} title="Descargar los resultados y sus fechas para Excel" onClick={()=>matrixCSV(rows,data,cur,view,diff)}><Download size={16}/>CSV</button>
    </div>
    <div className="mxScroll" ref={scroll} key={view+scope} role="region" aria-label="Tabla de rendimientos por período" tabIndex={0}>
      <table aria-label={title+(diff?' · Diferencia en puntos porcentuales':' · Rendimiento porcentual')}>
        <thead><tr>{header('name')}{columns.map(header)}</tr></thead>
        <tbody>
          {rows.map(row=><tr key={row.week.id}>
            <th scope="row"><div>{row.week.name}<small>{row.week.symbol}{row.week.refSymbol&&' / '+row.week.refSymbol}</small></div></th>
            {columns.map(p=>cell(row[p],p))}
          </tr>)}
        </tbody>
      </table>
      {!rows.length&&<p className="mxEmpty">Sin coincidencias. Prueba con otro nombre o ticker.</p>}
    </div>
    <div className="mxFoot">
      <span aria-live="polite">{rows.length} de {all.length} mercados</span>
      <span>Selecciona una celda para ver el cálculo.</span>
      {view==='equal'&&<span>{diff?'Igual peso menos referencia, en puntos porcentuales.':'El segundo ticker es la referencia por capitalización.'}</span>}
      <span>La intensidad indica la magnitud dentro de cada columna.</span>
      {late&&<b>* Con rezago</b>}
      <span>— Sin dato comparable</span>
    </div>
  </section>
}
