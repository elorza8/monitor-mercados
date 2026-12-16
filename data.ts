import {markets,type Currency,type Point,type Market,type Snapshot} from './model.ts'

type RequestRow = {id:string,cur:Currency}
const months='ene feb mar abr may jun jul ago sept oct nov dic'.split(' ')
export function monthly(points:Point[]){
  // The last available observation is used, including the partial current month.
  return new Map(points.map(p=>[p[0].slice(0,7),p]))
}
export function report(data:Snapshot,row:RequestRow,compare=''){
  const instrument=markets.find(m=>m.id===row.id)
  if(!instrument)return null
  const key=row.cur==='CLP'?'clp':'usd'
  const main=monthly(data.quotes[row.id]?.[key]??[])
  const other=markets.find(m=>m.id===compare&&m.id!==row.id)
  const ref=monthly(other?data.quotes[other.id]?.[key]??[]:[])
  const base=main.values().next().value
  const refBase=ref.values().next().value
  if(!base||main.size<2||!base[0].startsWith(String(data.year-1)))return null
  if(other&&(!refBase||!refBase[0].startsWith(String(data.year-1))||ref.size<2))return null
  const rows=Array.from(main,([month,[date,value]])=>{
    const p=ref.get(month)
    return {label:months[Number(month.slice(5))-1]+'-'+month.slice(2,4),date,value,
      ytd:value/base[1]-1,level:other?100*value/base[1]:value,
      refDate:p?.[0],refValue:p?.[1],refLevel:p&&refBase?100*p[1]/refBase[1]:undefined}
  })
  const name=(m:Market)=>data.income?.events[m.id]?m.name+(data.reinvest?' (con repartos)':' (precio)'):m.id==='mag'?'Magníficos 7 (est.)':m.name
  const title=other?name(instrument)+' vs. '+name(other)+' ('+row.cur+', base 100)':name(instrument)+' en '+row.cur
  const source=(m:Market)=>m.id==='cl'?'https://datosmacro.expansion.com/bolsa/chile':m.id==='mag'?'https://assets.bbhub.io/professional/sites/10/Bloomberg-Magnificent-7-Index-Methodology.pdf':'https://finance.yahoo.com/quote/'+encodeURIComponent(m.symbol)+'/history/'
  const latest=rows.at(-1)!
  return {rows,latest,cur:row.cur,instrument,other,title,year:data.year,
    label:name(instrument),reference:other?name(other):'',sources:[source(instrument),...(other?[source(other)]:[])],
    tab:instrument.ticker.split(' ')[0],lag:[row.id,other?.id].some(id=>id&&data.errors.includes(id))}
}
export type Report=NonNullable<ReturnType<typeof report>>
export function excelPath(items:RequestRow[],compare=''){
  return '/api/reports/SIGAL-'+items.map(m=>m.id+(m.cur==='CLP'?'C':'U')).join('-')+(compare?'_vs_'+compare:'')+'.xlsx'
}
export function readOptions(file:string) {
  if(file.length>200||!/^SIGAL-[a-z]+[UC](-[a-z]+[UC])*(_vs_[a-z]+)?\.xlsx$/.test(file))return null
  const [ids,compare='']=file.slice(6,-5).split('_vs_')
  const items=ids.split('-').map<RequestRow>(s=>({id:s.slice(0,-1),cur:s.endsWith('C')?'CLP':'USD'}))
  if(new Set(items.map(m=>m.id)).size!==items.length||items.some(x=>!markets.some(m=>m.id===x.id))||compare&&!markets.some(m=>m.id===compare))return null
  return {items,compare}
}
export function scaleFor(r:Report){
  const values=r.rows.flatMap(p=>p.refLevel===undefined?[p.level]:[p.level,p.refLevel])
  const min=Math.min(...values),max=Math.max(...values)
  const rough=(max-min||max*.04||1)/5
  const magnitude=10**Math.floor(Math.log10(rough))
  const step=([1,2,2.5,5,10].find(n=>n*magnitude>=rough)??10)*magnitude
  const low=Math.floor(min/step)*step,high=Math.ceil(max/step)*step
  const start=high===low?low-step:low,end=high===low?high+step:high
  return {start,end,ticks:Array.from({length:Math.round((end-start)/step)+1},(_,i)=>start+i*step),digits:Math.min(6,Math.max(0,-Math.floor(Math.log10(step)))+(step/magnitude===2.5&&step<10?1:0))}
}
