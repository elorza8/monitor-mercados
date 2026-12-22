import {santiago,type Point,type Snapshot,type Quote,type Distribution} from './model.ts'
import {extraSymbols} from './universe.ts'

export const etfLabel=(s:Snapshot)=>s.reinvest?'ETF con repartos':'ETF solo precio'
export const fileFor=(s:Snapshot,name:string)=>name?(s.archived?'corte-':'')+(s.reinvest?'reinv-':'')+name:''
export const funds=new Set(['asia','chb','iei',...extraSymbols])
export const method=(id:string)=>funds.has(id)?'ETF':id==='cl'?'Índice bruto':id==='mag'?'Canasta de precios':id==='oil'||id==='gold'?'Futuro continuo':'Índice de precios'
export const cashSource=(id:string)=>id==='asia'?'https://www.ishares.com/us/products/239629/ishares-msci-emerging-markets-asia-etf':id==='EWZ'?'https://www.ishares.com/us/products/239612/ishares-msci-brazil-capped-etf':id==='chb'?'https://stockanalysis.com/quote/snse/CFIETFCC/dividend/':'https://stockanalysis.com/etf/'+(id==='iei'?'iei':id.toLowerCase())+'/dividend/'

// A historical intraday cut must never use that day's final price or later distributions.
export function archiveOf(data:Snapshot):Snapshot|null{
  const a=data.archive
  if(!a)return null
  const day=santiago(new Date(a.checked))
  const trim=(points:Point[],last?:number):Point[]=>{
    const series=points.filter(([d])=>d<day)
    if(last!==undefined)series.push([day,last])
    return series
  }
  const quotes:Record<string,Quote>={}
  for(const [id,q] of Object.entries(data.quotes)){
    quotes[id]={usd:trim(q.usd,a.last[id]?.[0]),clp:trim(q.clp,a.last[id]?.[1]),checked:a.checked}
  }
  const events=Object.fromEntries(Object.entries(data.income?.events??{}).map(([id,list])=>[id,list.filter(p=>p.ex<=day)]))
  return {year:data.year,errors:[],checked:a.checked,quotes,fx:trim(data.fx,a.fx[1]),archived:true,paused:true,cot:data.cot,
    income:{checked:a.checked,events,issues:data.income?.issues??[]}}
}

// Input prices already reflect splits. Cash is quoted in the fund's local currency.
// Scale each historical point once, retaining the most recent market price.
export function reinvested(q:Quote,payouts:Distribution[]):Quote|null{
  const reference=[...(q.prior?.usd||[]),...q.usd]
  if(!reference.length)return null
  const local={USD:new Map(reference),CLP:new Map([...(q.prior?.clp||[]),...q.clp])}
  const factors=new Map<string,number>()
  for(const p of payouts){
    if(!/^\d{4}-\d\d-\d\d$/.test(p.ex)||!Number.isFinite(p.amount)||p.amount<=0)return null
    if(p.ex<=reference[0][0]||p.ex>reference.at(-1)![0])continue
    // Feeds must supply a single aggregate distribution per ex-date.
    if(factors.has(p.ex))return null
    const close=local[p.currency??'USD'].get(p.ex)??p.close
    if(!close||!Number.isFinite(close)||close<=0)return null
    factors.set(p.ex,1+p.amount/close)
  }
  const adjust=(values:Point[]):Point[]=>values.map(([d,raw])=>{
    let price=raw
    for(const [ex,multiplier] of factors)if(d<ex)price/=multiplier
    return [d,price]
  })
  return {...q,usd:adjust(q.usd),clp:adjust(q.clp),prior:q.prior?{usd:adjust(q.prior.usd),clp:adjust(q.prior.clp)}:undefined}
}
export function returns(raw:Snapshot,reinvest:boolean):Snapshot{
  if(!reinvest||raw.reinvest)return raw
  const quotes={...raw.quotes},errors=new Set(raw.errors)
  const checked=raw.income?.checked
  const through=checked&&Number.isFinite(Date.parse(checked))?santiago(new Date(checked)):''
  for(const id of funds){
    const q=quotes[id]
    if(!q)continue
    const events=raw.income?.events[id]
    const verified=events&&!raw.income?.issues.includes(id)&&through>=(q.usd.at(-1)?.[0]??'')
    const quote=verified?reinvested(q,events):null
    if(quote)quotes[id]=quote
    else {delete quotes[id];errors.add(id)}
  }
  return {...raw,priceQuotes:raw.quotes,quotes,reinvest:true,errors:[...errors]}
}
// A large unexplained move on a new observation needs a second source.
// Never guess a distribution, adjust a split twice or cap the reported return.
export function guard(data:Snapshot,old?:Snapshot){
  const income=data.income
  if(!income)return
  for(const id of funds){
    const q=data.quotes[id],events=income.events[id]
    if(!q||!events||income.issues.includes(id))continue
    const prev=old?.quotes[id],from=prev?.usd.at(-1)?.[0]??q.usd.at(-1)?.[0]??''
    const adjusted=reinvested(q,events)
    const series=adjusted?.[id==='chb'?'clp':'usd']
    const rebase=prev&&old?.year===data.year&&prev.usd[0][0]===q.usd[0][0]&&Math.abs(q.usd[0][1]/prev.usd[0][1]-1)>.2
    if(!series||rebase||series.some(([d,p],i)=>i>0&&d>=from&&Date.parse(d)-Date.parse(series[i-1][0])<=5*86400000&&Math.abs(p/series[i-1][1]-1)>=.10)){
      income.issues.push(id)
    }
  }
}
