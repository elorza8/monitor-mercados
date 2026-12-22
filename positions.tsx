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
  const list=[...(cot?.positions||[])].sort((a,b)=>b.percentiles[side]-a.percentiles[side]||a.name.localeCompare(b.name,'es'))
  const cuts=list.map(r=>r.date).sort()
  const prior=list[0]?.previous?.date
  const aligned=!!prior&&list.every(p=>p.previous?.date===prior&&p.date===cuts[0])
  function csv(){
    const url=URL.createObjectURL(new Blob([positionCSV(list)],{type:'text/csv;charset=utf-8'}))
    const a=document.createElement('a');a.href=url;a.download='Crowding-CFTC-'+cuts.at(-1)+'.csv';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  return <details ref={box} id="crowding" className="panel positions">
    <summary><span>Posiciones largas y cortas <em>Crowding · Futuros CFTC</em></span><small>{list.length?list.length+' contratos · '+(cuts[0]!==cuts.at(-1)?date(cuts[0])+' – ':'')+date(cuts.at(-1),true):'Sin observaciones'}</small><ChevronDown size={19}/></summary>
    <div className="cotBody">
      {cot?.partial&&<div className="alert">Consulta parcial de la CFTC. Revisa la fecha de cada fila.</div>}
      {!!list.length&&<>
        <p><b>{aligned?'Del '+date(prior)+' al '+date(cuts[0],true):'Último informe disponible por contrato'}</b> · Las fechas corresponden a las posiciones reportadas. El período y la moneda del monitor no cambian estos datos.</p>
        {aligned&&!cot?.partial&&<div className="cotTop">{(['long','short'] as Side[]).map(k=>{
          const high=Math.max(...list.map(p=>p.percentiles[k]))
          const leaders=list.filter(p=>p.percentiles[k]===high)
          return <div key={k} className={k}><div><small>Mayor percentil de {labels[k].toLowerCase()}</small><strong>{leaders.map(p=>p.name).join(' · ')}</strong></div><b>P{high}</b></div>
        })}</div>}
        <div className="cotActions"><span>Ordenar por</span><div className="periods" role="group" aria-label="Posición para ordenar por percentil">{sides.map(k=><button key={k} aria-pressed={side===k} onClick={()=>setSide(k)}>{labels[k]}</button>)}</div>
          <button className="sync" onClick={csv} aria-label="Descargar crowding en CSV"><Download size={15}/>CSV</button></div>
        <div className="cotTable" tabIndex={0} role="region" aria-label="Percentiles de posiciones de futuros"><table><thead><tr>
          <th>Futuro</th>{sides.map(k=><th key={k} aria-sort={side===k?'descending':'none'}>{labels[k]}{side===k?' ↓':''}</th>)}
          <th>Δ {labels[side].toLowerCase()} / IA</th><th>Contratos largos</th><th>Contratos cortos</th><th>Interés abierto</th>
        </tr></thead>
        <tbody>{list.map(p=>{
          const change=delta(p,side)
          return <tr key={p.code}>
            <td>{p.name}<small>{p.group}{!aligned?' · '+date(p.date):''}</small></td>
            {sides.map(k=><Score key={k} p={p} k={k}/>)}
            <td>{change===null?'—':signed(change,2)+' pp'}<small>{p.previous?'vs. '+date(p.previous.date):'Sin base'}</small></td>
            <td>{number(p.long,0)}{p.previous&&<small>Δ {signed(p.long-p.previous.long)}</small>}</td>
            <td>{number(p.short,0)}{p.previous&&<small>Δ {signed(p.short-p.previous.short)}</small>}</td>
            <td>{number(p.oi,0)}<small className={tone(p.long-p.short)}>Neto {signed(p.long-p.short)}</small></td>
          </tr>
        })}</tbody></table></div>
        <p className="cotNote"><b>Cómo leerlo</b> · P95 indica que la proporción sobre el interés abierto (IA) supera aproximadamente el 95% de sus registros previos en tres años. Un percentil neto alto puede coexistir con un saldo negativo. Δ muestra el cambio desde el informe anterior, en contratos o puntos porcentuales (pp).</p>
      </>}
      <p>Se usan futuros sin opciones y se excluyen las posiciones de spread. Esta aproximación al <i>crowding</i> incluye posibles coberturas. Fuentes de la CFTC · <a href="https://publicreporting.cftc.gov/Commitments-of-Traders/TFF-Futures-Only/gpe5-46if" target="_blank" rel="noreferrer">Financieros</a> · <a href="https://publicreporting.cftc.gov/Commitments-of-Traders/Disaggregated-Futures-Only/72hh-3qpy" target="_blank" rel="noreferrer">Materias primas</a> · <a href="https://www.cftc.gov/MarketReports/CommitmentsofTraders/ReleaseSchedule/index.htm" target="_blank" rel="noreferrer">Calendario</a>.</p>
    </div>
  </details>
}
