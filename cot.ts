import {santiago} from './model.ts'
const financial:Record<string,string>={'13874A':'S&P 500 E-mini','209742':'Nasdaq 100 E-mini','239742':'Russell 2000 E-mini','244042':'MSCI emergentes','244041':'MSCI EAFE','098662':'Dólar (DXY)','044601':'Tesoro EE.UU. 5 años','043602':'Tesoro EE.UU. 10 años'}
const physical:Record<string,string>={'067651':'Petróleo WTI','088691':'Oro','085692':'Cobre'}
export type Side='long'|'short'|'net'
type Observation={date:string,long:number,short:number,oi:number}
export type Position=Observation&{previous?:Observation,name:string,code:string,group:string,n:number,percentiles:Record<Side,number>}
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
// Keep the benchmark fixed until the next report. The CFTC can publish more than once per week.
export function sample(records:Observation[],today:string){
  const points=new Map<string,Observation>()
  for(const p of records){
    if(p.date>today)continue
    if(!/^\d{4}-\d\d-\d\d$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||
      ![p.oi,p.short,p.long].every(Number.isSafeInteger)||p.oi<=0||p.short<0||p.long<0||p.long>p.oi||p.short>p.oi)return []
    const old=points.get(p.date)
    if(old&&(old.oi!==p.oi||old.long!==p.long||old.short!==p.short))return []
    points.set(p.date,p)
  }
  const sorted=[...points.values()].sort((a,b)=>b.date.localeCompare(a.date))
  if(!sorted.length)return []
  const cutoff=new Date(sorted[0].date)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear()-3)
  const start=cutoff.toISOString().slice(0,10)
  return sorted.filter(p=>p.date>=start)
}
async function fetchGroup(fin:boolean,today:string){
  const names=fin?financial:physical
  const source=fin?'gpe5-46if':'72hh-3qpy'
  const long=fin?'lev_money_positions_long':'m_money_positions_long_all'
  const short=fin?'lev_money_positions_short':'m_money_positions_short_all'
  const cutoff=new Date(today)
  cutoff.setUTCFullYear(cutoff.getUTCFullYear()-3)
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
    return [{...list[0],previous:list[1],name,code,group:fin?'Fondos apalancados':'Gestores de dinero',percentiles,n:list.length}]
  })
}
export async function positions(previous:Positioning|undefined,now:Date):Promise<Positioning>{
  if(previous&&!previous.partial&&previous.positions.every(p=>p.previous)&&+now>=Date.parse(previous.checked)&&+now-Date.parse(previous.checked)<3600000)return previous
  const result=await Promise.allSettled([true,false].map(k=>fetchGroup(k,santiago(now))))
  const fetched=result.flatMap(r=>r.status==='fulfilled'?r.value:[])
  const byCode=new Map(previous?.positions.map(p=>[p.code,p]))
  for(const p of fetched)if((byCode.get(p.code)?.date??'')<=p.date)byCode.set(p.code,p)
  const positions=[...byCode.values()]
  const partial=fetched.length!==Object.keys(financial).length+Object.keys(physical).length||
    new Set(positions.map(p=>p.date)).size!==1||new Set(positions.map(p=>p.previous?.date)).size!==1||
    fetched.some(p=>p.date!==byCode.get(p.code)?.date)
  return {positions,checked:now.toISOString(),partial}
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
