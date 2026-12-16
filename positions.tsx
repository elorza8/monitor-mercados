import {useState} from 'react'
import {ChevronDown,Download} from 'lucide-react'
import {fraction,type Positioning,type Side} from './cot'
import {date,number,percent,tone} from './visuals'

export function Positions({cot}:{cot?:Positioning}){
  const [side,setSide]=useState<Side>('net')
  const list=[...(cot?.positions||[])].sort((a,b)=>b.percentiles[side]-a.percentiles[side])
  const cuts=list.map(r=>r.date).sort()
  function csv(){
    const rows=[['Mercado','Código CFTC','Fecha','Grupo','Interés abierto','Largos','Cortos','Neto','Percentil largos','Percentil cortos','Percentil neto','N° informes'],
      ...list.map(p=>[p.name,p.code,p.date,p.group,p.oi,p.long,p.short,p.long-p.short,p.percentiles.long,p.percentiles.short,p.percentiles.net,p.n])]
    const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    const a=document.createElement('a');a.href=url;a.download='SIGAL-CFTC-'+cuts.at(-1)+'.csv';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  return <details className="panel positions">
    <summary><span>Posiciones largas y cortas <em>Futuros · CFTC</em></span><small>{list.length?list.length+' contratos · '+(cuts[0]!==cuts.at(-1)?date(cuts[0])+' – ':'')+date(cuts.at(-1),true):'Sin observaciones'}</small><ChevronDown size={19}/></summary>
    <div className="cotBody">
      <p>El percentil compara la posición como porcentaje del interés abierto con los informes de los últimos tres años. Un percentil 95 en largos indica que la proporción de contratos largos supera aproximadamente al 95% de las lecturas históricas.</p>
      <p>Es una aproximación al <i>crowding</i> en futuros. Incluye fondos apalancados para los contratos financieros y gestores de dinero para las materias primas. Puede incluir coberturas. No mide concentración en acciones individuales.</p>
      {cot?.partial&&<div className="alert">La última consulta de la CFTC fue parcial. Revisa la fecha de cada fila.</div>}
      {!!list.length&&<>
        <div className="cotActions"><div className="periods" role="group" aria-label="Posición para ordenar por percentil">{(['long','short','net'] as Side[]).map(k=><button key={k} aria-pressed={side===k} onClick={()=>setSide(k)}>{{long:'Largos',short:'Cortos',net:'Neto'}[k]}</button>)}</div>
        <button className="sync" onClick={csv}><Download size={15}/>CSV</button></div>
        <div className="cotTable"><table><thead><tr><th>Futuro</th><th>Largos</th><th>Cortos</th><th>Neto / interés abierto</th><th>Percentil · {{long:'largos',short:'cortos',net:'neto'}[side]}</th><th>Fecha CFTC</th></tr></thead>
        <tbody>{list.map(p=>{
          const v=p.percentiles[side],net=fraction(p,'net')*100
          return <tr key={p.code}><td>{p.name}<small>{p.group}</small></td><td>{number(p.long,0)}</td><td>{number(p.short,0)}</td><td className={tone(net)}>{percent(net)}</td>
            <td title={p.n+' informes · '+number(p.oi,0)+' contratos abiertos'}><div className="meter"><span><i style={{width:v+'%'}}/></span><b>{v}</b></div></td><td>{date(p.date,true)}</td></tr>
        })}</tbody></table></div>
      </>}
      <p>Los contratos largos y cortos excluyen posiciones de spread. Los informes tienen su propio calendario y son independientes del período y la moneda del monitor. <a href="https://publicreporting.cftc.gov/stories/s/r4w3-av2u" target="_blank" rel="noreferrer">Fuente y metodología de la CFTC</a>.</p>
    </div>
  </details>
}
