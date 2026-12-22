import {santiago} from './model.ts'
const financial:Record<string,string>={'13874A':'S&P 500 E-mini','209742':'Nasdaq 100 E-mini','239742':'Russell 2000 E-mini','244042':'MSCI emergentes','244041':'MSCI EAFE','098662':'Dólar (DXY)','044601':'Tesoro EE.UU. 5 años','043602':'Tesoro EE.UU. 10 años'}
const physical:Record<string,string>={'067651':'Petróleo WTI','088691':'Oro','085692':'Cobre'}
export type Side='long'|'short'|'net'
export type Observation={date:string,long:number,short:number,oi:number}
// history is chronological and includes the observation used for the headline percentile.
export type Position=Observation&{previous?:Observation,history?:Observation[],name:string,code:string,group:string,n:number,percentiles:Record<Side,number>}
export type Positioning={positions:Position[],checked:string,partial:boolean}
export function fraction(p:Observation,side:Side){
  return (side==='net'?p.long-p.short:p[side])/p.oi
}
export function quantile(points:Observation[],side:Side){
  const current=fraction(points[0],side)
  const counts=points.slice(1).reduce((s,q)=>s+(fraction(q,side)<current?1:fraction(q,side)===current?.5:0),0)
  return Math.round(counts*100/(points.length-1))
}
export function delta(p:Position,side:Side){
  return p.previous?100*(fraction(p,side)-fraction(p.previous,side)):null
}
function windowStart(date:string){
  const cutoff=new Date(date)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear()-3)
  return cutoff.toISOString().slice(0,10)
}
// Keep the benchmark fixed until the next report. The CFTC can publish more than once per week.
export function sample(records:Observation[],today:string){
  const points=new Map<string,Observation>()
  for(const p of records){
    if(!/^\d{4}-\d\d-\d\d$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||
      new Date(p.date).toISOString().slice(0,10)!==p.date||
      ![p.oi,p.short,p.long].every(Number.isSafeInteger)||p.oi<=0||p.short<0||p.long<0||p.long>p.oi||p.short>p.oi)return []
    if(p.date>today)continue
    const old=points.get(p.date)
    if(old&&(old.oi!==p.oi||old.long!==p.long||old.short!==p.short))return []
    points.set(p.date,p)
  }
  const sorted=[...points.values()].sort((a,b)=>b.date.localeCompare(a.date))
  if(!sorted.length)return []
  const start=windowStart(sorted[0].date)
  return sorted.filter(p=>p.date>=start)
}
async function fetchGroup(fin:boolean,today:string){
  const names=fin?financial:physical
  const source=fin?'gpe5-46if':'72hh-3qpy'
  const long=fin?'lev_money_positions_long':'m_money_positions_long_all'
  const short=fin?'lev_money_positions_short':'m_money_positions_short_all'
  const cutoff=new Date(windowStart(today))
  // Include time for reporting delays before trimming each sample to its actual as-of date.
  cutoff.setUTCDate(cutoff.getUTCDate()-35)
  const query=new URLSearchParams({
    '$select':['report_date_as_yyyy_mm_dd','cftc_contract_market_code','open_interest_all',long,short].join(','),
    '$where':"report_date_as_yyyy_mm_dd >= '"+cutoff.toISOString().slice(0,10)+"' AND cftc_contract_market_code in ('"+Object.keys(names).join("','")+"')",
    '$order':'report_date_as_yyyy_mm_dd DESC','$limit':'5000'
  })
  const response=await fetch('https://publicreporting.cftc.gov/resource/'+source+'.json?'+query,{signal:AbortSignal.timeout(16000)})
  if(!response.ok)throw Error('CFTC '+response.status)
  const records=await response.json() as Record<string,string>[]
  return Object.entries(names).flatMap(([code,name])=>{
    const list=sample(records.filter(r=>r.cftc_contract_market_code===code).map(r=>({
      date:r.report_date_as_yyyy_mm_dd.slice(0,10),long:Number(r[long]||NaN),short:Number(r[short]||NaN),oi:Number(r.open_interest_all||NaN)
    })),today)
    if(list.length<100)return []
    const percentiles={long:quantile(list,'long'),short:quantile(list,'short'),net:quantile(list,'net')}
    return [{...list[0],previous:list[1],name,code,group:fin?'Fondos apalancados':'Gestores de dinero',percentiles,n:list.length,history:list.slice().reverse()}]
  })
}
const codes=[...Object.keys(financial),...Object.keys(physical)]
const same=(p:Observation,q?:Observation)=>!!q&&p.date===q.date&&p.long===q.long&&p.short===q.short&&p.oi===q.oi
// Do not compare a truncated history with a complete one, or mix different reporting dates.
export function completeHistory(list:Position[],previous?:Positioning){
  const dates=list[0]?.history?.map(p=>p.date)
  if(!dates||dates.length<100||list.length!==codes.length||!codes.every(code=>list.some(p=>p.code===code)))return false
  const valid=list.every(p=>{
    const h=p.history
    if(!h||h.length!==p.n||h.length!==dates.length||!same(p,h.at(-1))||!p.previous||!same(p.previous,h.at(-2)))return false
    if(!h.every((point,i)=>point.date===dates[i]&&(!i||point.date>dates[i-1])))return false
    const window=sample(h,p.date)
    return window.length===p.n&&(['long','short','net'] as const).every(side=>p.percentiles[side]===quantile(window,side))
  })
  if(!valid||!previous)return valid
  // All 11 markets can be missing the same report. Keep known dates inside the rolling window.
  const start=windowStart(list[0].date)
  const available=new Set(dates)
  return previous.positions.every(p=>(p.history??[p]).every(q=>q.date<start||available.has(q.date)))
}
export async function positions(previous:Positioning|undefined,now:Date):Promise<Positioning>{
  const cached=previous&&completeHistory(previous.positions)
  if(previous&&!previous.partial&&cached&&+now>=Date.parse(previous.checked)&&+now-Date.parse(previous.checked)<3600000)return previous
  const result=await Promise.allSettled([true,false].map(k=>fetchGroup(k,santiago(now))))
  const fetched=result.flatMap(r=>r.status==='fulfilled'?r.value:[])
  const byCode=new Map(previous?.positions.map(p=>[p.code,p]))
  for(const p of fetched)if((byCode.get(p.code)?.date??'')<=p.date)byCode.set(p.code,p)
  const positions=[...byCode.values()]
  const partial=fetched.length!==codes.length||!completeHistory(positions,previous)||fetched.some(p=>p.date!==byCode.get(p.code)?.date)
  return {positions:partial&&cached?previous.positions:positions,checked:now.toISOString(),partial}
}

export function positionCSV(list:Position[]){
  const dec=(n:number|null)=>n===null?'':n.toFixed(5).replace('.',',')
  const rows=[['Mercado','Código CFTC','Grupo','Fecha','Fecha anterior','Interés abierto','Largos','Cortos','Neto','Largos / IA (%)','Cortos / IA (%)','Neto / IA (%)','Percentil largos','Percentil cortos','Percentil neto','Δ largos / IA (pp)','Δ cortos / IA (pp)','Δ neto / IA (pp)','IA anterior','Largos anteriores','Cortos anteriores','Neto anterior','Informes de referencia'],
    ...list.map(p=>[p.name,p.code,p.group,p.date,p.previous?.date,p.oi,p.long,p.short,p.long-p.short,
      dec(100*fraction(p,'long')),dec(100*fraction(p,'short')),dec(100*fraction(p,'net')),
      p.percentiles.long,p.percentiles.short,p.percentiles.net,dec(delta(p,'long')),dec(delta(p,'short')),dec(delta(p,'net')),
      p.previous?.oi,p.previous?.long,p.previous?.short,p.previous?p.previous.long-p.previous.short:'',p.n-1])]
  return '\ufeff'+rows.map(r=>r.join(';')).join('\r\n')
}
