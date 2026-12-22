import {Trends} from './trends'
import {comparisons,rebase} from './horizons'
import {useState,useEffect,useRef} from 'react'
import {ChevronDown,Download} from 'lucide-react'
import {delta,fraction,positionCSV,type Positioning,type Side,type Position} from './cot'
import {date,number,percent,tone} from './visuals'

const labels={long:'Largos',short:'Cortos',net:'Neto'}
const sides:Side[]=['long','short','net']
const signed=(x:number,digits=0)=>(x>0?'+':x<0?'−':'')+number(Math.abs(x),digits)
const ratio=(value:number)=>number(value*100,2)+'%'
function Score({p,k}:{p:Position,k:Side}){
  const v=p.percentiles[k],share=fraction(p,k)
  return <td className={'cotScore '+k}>
    <div className="meter" title={'Percentil '+v+' · '+(p.n-1)+' observaciones anteriores'}>
      <span><i style={{width:v+'%'}}/></span><b>P{v}</b>
    </div>
    <small>{k==='net'?percent(100*share):ratio(share)} del IA</small>
  </td>
}

export function Positions({cot}:{cot?:Positioning}){
  const [side,setSide]=useState<Side>('long')
  const [baseline,setBaseline]=useState(0),[selected,choose]=useState('13874A')
  const [order,sortBy]=useState('score')
  const box=useRef<HTMLDetailsElement>(null)
  useEffect(()=>{
    function target(){
      if(location.hash==='#crowding'&&box.current){
        box.current.open=true
        box.current.scrollIntoView({block:'start'})
      }
    }
    target()
    window.addEventListener('hashchange',target)
    return ()=>window.removeEventListener('hashchange',target)
  },[])
  const markets=cot?.positions??[]
  const active=markets.find(p=>p.code===selected)??markets[0]
  function inspect(code:string){
    choose(code)
    box.current?.querySelector('#evolucion')?.scrollIntoView({block:'start'})
  }
  const list=markets.map(p=>rebase(p,baseline)).sort((a,b)=>{
    if(order!=='score'){
      const x=delta(a,side),y=delta(b,side)
      if(x===null||y===null)return x===y?0:x===null?1:-1
      if(x!==y)return order==='gain'?y-x:x-y
    }
    return b.percentiles[side]-a.percentiles[side]||a.name.localeCompare(b.name,'es')
  })
  const cuts=list.map(r=>r.date).sort()
  const prior=list[0]?.previous?.date
  const aligned=!!prior&&list.every(p=>p.previous?.date===prior&&p.date===cuts[0])
  function csv(){
    const url=URL.createObjectURL(new Blob([positionCSV(list)],{type:'text/csv;charset=utf-8'}))
    const a=document.createElement('a');a.href=url;a.download='Crowding-CFTC-'+cuts.at(-1)+'-vs-'+(prior||'varios')+'.csv';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  return <details ref={box} id="crowding" className="panel positions">
    <summary><span>Posiciones largas y cortas <em>Crowding · Futuros CFTC</em></span><small>{list.length?list.length+' contratos · '+(cuts[0]!==cuts.at(-1)?date(cuts[0])+' – ':'')+date(cuts.at(-1),true):'Sin observaciones'}</small><ChevronDown size={19}/></summary>
    <div className="cotBody">
      {cot?.partial&&<div className="alert">Consulta parcial de la CFTC. Revisa la fecha de cada fila.</div>}
      {!!list.length&&<>
        <p><b>{aligned?'Corte del '+date(cuts[0],true):'Último informe disponible por contrato'}</b> · Los percentiles usan tres años de datos. La moneda y el período de rendimientos no afectan las posiciones.</p>
        {aligned&&!cot?.partial&&<div className="cotTop">{(['long','short'] as Side[]).map(k=>{
          const high=Math.max(...list.map(p=>p.percentiles[k]))
          const leaders=list.filter(p=>p.percentiles[k]===high)
          return <div key={k} className={k}><div><small>Mayor percentil de {labels[k].toLowerCase()}</small><strong>{leaders.map(p=><button key={p.code} onClick={()=>inspect(p.code)}>{p.name}</button>)}</strong></div><b>P{high}</b></div>
        })}</div>}
        <Trends p={active} markets={markets} choose={choose}/>
        <div className="cotActions"><h3>Posiciones por mercado</h3><div className="periods" role="group" aria-label="Posición para ordenar por percentil">{sides.map(k=><button key={k} aria-pressed={side===k} onClick={()=>setSide(k)}>{labels[k]}</button>)}</div>
          <label>Ordenar por <select value={order} onChange={e=>sortBy(e.target.value)}>
            <option value="score">Mayor percentil</option><option value="gain">Mayor alza</option><option value="loss">Mayor caída</option></select></label>
          <label>Comparar con <select value={baseline} onChange={e=>setBaseline(Number(e.target.value))}>
            {comparisons.map((v,i)=><option key={v} value={i}>{v}</option>)}</select></label>
          <button className="sync" onClick={csv} aria-label="Descargar crowding en CSV"><Download size={15}/>CSV</button></div>
        <p className="cotFrom">{aligned?'Cambio del '+date(prior,true)+' al '+date(cuts[0],true):'Cambio según disponibilidad por mercado'} · Selecciona un mercado para ver su historia.</p>
        <div className="cotTable" tabIndex={0} role="region" aria-label="Percentiles de posiciones de futuros"><table><thead><tr>
          <th>Futuro</th>{sides.map(k=><th key={k} aria-sort={side===k&&order==='score'?'descending':'none'}>{labels[k]}{side===k&&order==='score'?' ↓':''}</th>)}
          <th aria-sort={order==='score'?'none':order==='gain'?'descending':'ascending'}>Δ {labels[side].toLowerCase()} / IA{order==='score'?'':order==='gain'?' ↓':' ↑'}</th><th>Contratos largos</th><th>Contratos cortos</th><th>Interés abierto</th>
        </tr></thead>
        <tbody>{list.map(p=>{
          const change=delta(p,side)
          return <tr key={p.code} className={p.code===active.code?'selectedFuture':''}>
            <td><button onClick={()=>inspect(p.code)} aria-label={'Ver evolución de '+p.name}>{p.name}</button><small>{p.group}{!aligned?' · '+date(p.date):''}</small></td>
            {sides.map(k=><Score key={k} p={p} k={k}/>)}
            <td>{change===null?'—':signed(change,2)+' pp'}<small>{p.previous?'vs. '+date(p.previous.date):'Sin base'}</small></td>
            <td>{number(p.long,0)}{p.previous&&<small>Δ {signed(p.long-p.previous.long)}</small>}</td>
            <td>{number(p.short,0)}{p.previous&&<small>Δ {signed(p.short-p.previous.short)}</small>}</td>
            <td>{number(p.oi,0)}<small className={tone(p.long-p.short)}>Neto {signed(p.long-p.short)}</small></td>
          </tr>
        })}</tbody></table></div>
        <p className="cotNote"><b>Cómo leerlo</b> · P95 indica que la proporción sobre el interés abierto (IA) supera aproximadamente el 95% de sus registros previos en tres años. Un percentil neto alto puede coexistir con un saldo negativo. Δ muestra el cambio desde la base seleccionada, en contratos o puntos porcentuales (pp). Para una o más semanas se usa el último informe disponible en la fecha objetivo o antes.</p>
      </>}
      <p>Se usan futuros sin opciones y se excluyen las posiciones de spread. Esta aproximación al <i>crowding</i> incluye posibles coberturas. Fuentes de la CFTC · <a href="https://publicreporting.cftc.gov/Commitments-of-Traders/TFF-Futures-Only/gpe5-46if" target="_blank" rel="noreferrer">Financieros</a> · <a href="https://publicreporting.cftc.gov/Commitments-of-Traders/Disaggregated-Futures-Only/72hh-3qpy" target="_blank" rel="noreferrer">Materias primas</a> · <a href="https://www.cftc.gov/MarketReports/CommitmentsofTraders/ReleaseSchedule/index.htm" target="_blank" rel="noreferrer">Calendario</a>.</p>
    </div>
  </details>
}
