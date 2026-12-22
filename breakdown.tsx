import {useState,useEffect,useRef} from 'react'
import {ArrowRight,ChevronDown,Download,Calculator} from 'lucide-react'
import type {Ranked} from './rank'
import type {Currency} from './model'
import {date,number,percent,tone} from './visuals'
import {cashSource} from './returns'

const money=(n:number|undefined,digits=4)=>n===undefined?'—':number(n,digits)
const points=(n:number|null)=>n===null?'—':(n>0?'+':'')+number(n,2)+' pp'
const short=(r:Ranked)=>r.symbol.split(' ')[0]
const note:Record<string,string>={
  cl:'El IPSA ya incluye dividendos brutos. Se conserva el nivel del índice.',
  mag:'Estimación de precio. Se mantienen las unidades hasta el segundo miércoles de marzo, junio, septiembre y diciembre. Los nuevos pesos conservan el valor de la canasta.',
  gold:'El futuro continuo de oro puede cambiar de contrato. El nivel incluye diferencias entre vencimientos.',
  oil:'El futuro continuo de WTI puede cambiar de contrato. El nivel incluye diferencias entre vencimientos.',
  eu:'Se convierte el índice de precios de euros a dólares antes de calcular el retorno en pesos.',
  dxy:'Variación del índice del dólar. En pesos se considera también el movimiento de USD/CLP.'
}
export function Breakdown({rows,id,pick,cur,adjusted,filename,opened}:{opened:number,rows:Ranked[],id:string,pick:(id:string)=>void,cur:Currency,adjusted:boolean,filename:string}){
  const [open,expand]=useState(false)
  const ref=useRef<HTMLElement>(null)
  useEffect(()=>{if(opened){expand(true);ref.current?.scrollIntoView({block:'nearest'})}},[opened])
  const primary=rows.find(x=>x.id===id)??[...rows].sort((a,b)=>Math.abs(b.impact??0)-Math.abs(a.impact??0))[0]
  if(!primary)return null
  const r=primary,etf=r.method==='ETF',last=r.payouts.at(-1)
  const relevant=rows.filter(v=>v.payouts.length>0)
  const dollars=r.rawStart&&r.rawEnd&&r.startFX&&r.endFX?100*(r.endFX/r.startFX-1):null
  function csv(){
    const val=(n?:number|null)=>n==null?'':n.toFixed(8).replace('.',',')
    const lines=[['Mercado','Ticker','Método','Moneda','Base','Nivel original inicial','Hasta','Nivel original final','Variación serie (%)','Con repartos ETF (%)','Efecto (pp)','USD/CLP base','USD/CLP final','Fecha ex, monto, moneda y pago','Estado','Referencia','Precio ref. (%)','Con repartos ref. (%)'],...rows.map(x=>[
      x.name,x.symbol,x.method,cur,x.rawStart?.[0],val(x.rawStart?.[1]),x.rawEnd?.[0],val(x.rawEnd?.[1]),val(x.price),x.method==='ETF'?val(x.total):'',x.method==='ETF'?val(x.impact):'',val(x.startFX),val(x.endFX),
      x.payouts.map(p=>[p.ex,val(p.amount),p.currency??'USD',p.pay].join(' ')).join(' / '),x.note,x.refSymbol,val(x.refPrice),val(x.refTotal)
    ])]
    const blob=new Blob(['\ufeff'+lines.map(line=>line.map(value=>'"'+(value??'').replaceAll('"','""')+'"').join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename+'-calculos.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  }
  return <section ref={ref} className={'breakdown'+(open?' expanded':'')} aria-label="Desglose del rendimiento">
    <div className="reconcile">
      <div className="via"><Calculator size={19}/><div><b>{short(r)} · {r.name}</b>
      <small>{last?r.payouts.length>1?r.payouts.length+' repartos en el período':'Ex '+date(last.ex)+' · '+(last.currency??'USD')+' '+number(last.amount,6)+' por cuota':r.note||r.method+(etf?' · sin repartos en el período':'')}</small></div></div>
      {etf?<div className="numbers">
        <div className={!adjusted?'chosen':''}>Solo precio<b className={tone(r.price)}>{percent(r.price)}</b></div><ArrowRight size={16}/>
        <div className={adjusted?'chosen':''}>Con repartos<b className={tone(r.total)}>{percent(r.total)}</b></div>
        <div>Efecto<b>{points(r.impact)}</b></div>
      </div>:<div className="numbers"><div>Serie de origen<b>{r.method}</b></div><div>Variación en {cur}<b className={tone(r.value)}>{percent(r.value)}</b></div></div>}
      <button className="how" aria-expanded={open} onClick={()=>expand(!open)}>{open?'Ocultar cálculo':'Ver cálculo'}<ChevronDown size={16}/></button>
    </div>
    {open&&<div className="auditBody">
      <div className="auditMenu"><label>Instrumento <select value={r.id} onChange={e=>pick(e.target.value)}>{rows.map(x=><option key={x.id} value={x.id}>{x.name} · {short(x)}</option>)}</select></label>
        <button onClick={csv}><Download size={15}/> Cálculos del ranking · CSV</button></div>
      <div className="figures">
        <span>Base · {date(r.rawStart?.[0],true)}<b>{cur} {money(r.rawStart?.[1])}</b></span>
        <span>Último · {date(r.rawEnd?.[0],true)}<b>{cur} {money(r.rawEnd?.[1])}</b></span>
        <span>USD/CLP al inicio y al final<b>{money(r.startFX,2)} → {money(r.endFX,2)}</b></span>
        <span>Variación USD/CLP<b>{percent(dollars)}</b></span>
      </div>
      {r.note&&<p><b>{r.note}</b></p>}
      {etf?<><p>El retorno bruto supone reinversión de cada reparto al cierre ex, en la moneda del fondo. Se multiplica la razón entre los niveles final e inicial por cada factor de reinversión y se resta uno. El efecto se mide en puntos porcentuales. <a href={cashSource(r.id)} target="_blank" rel="noreferrer">Ver fuente ↗</a></p>
      {!!r.payouts.length&&<div className="exTable"><table><thead><tr><th>Fecha ex</th><th>Fecha de pago</th><th>Reparto por cuota</th><th>Precio ex</th><th>Factor</th></tr></thead>
      <tbody>{r.payouts.map(p=><tr key={p.ex}><td>{date(p.ex,true)}</td><td>{date(p.pay,true)}</td><td>{p.currency??'USD'} {number(p.amount,6)}</td><td>{p.currency??'USD'} {money(p.close)}</td><td>{p.close?number(1+p.amount/p.close,6):'Pendiente'}</td></tr>)}</tbody></table></div>}</>:<p>{note[r.id]??'Se usa la serie de precios del índice. El selector de repartos solo modifica los ETF.'}</p>}
      {r.refSymbol&&<p>Referencia {r.refSymbol} · Solo precio {percent(r.refPrice)} · Con repartos {percent(r.refTotal)} · Diferencia seleccionada {points(r.value!=null&&r.ref!=null?r.value-r.ref:null)}.</p>}
      {!!relevant.length&&<div className="payoutTags"><span>ETF con repartos</span>{relevant.map(x=><button key={x.id} aria-pressed={r.id===x.id} onClick={()=>pick(x.id)}>{short(x)} · {points(x.impact)}</button>)}</div>}
    </div>}
  </section>
}
