import {santiago,type Snapshot,type Currency,type Point,type Quote} from './model.ts'
import {returns,funds,method} from './returns.ts'
import {assets,countries,regions,sectors,equalWeight,symbolFor} from './universe.ts'
export const periods={ytd:'YTD',day:'Última sesión',week:'Semana del corte',previous:'Semana anterior'}
export type Period=keyof typeof periods
export const views={assets:'Activos',regions:'Regiones',countries:'Países',sectors:'Sectores',equal:'Equiponderados'}
export type View=keyof typeof views
export type Entry={id:string,name:string,iso?:string,region?:string,equal?:string}
const day=86400000
export function monday(today:string){
  const d=new Date(today)
  return new Date(+d-((d.getUTCDay()+6)%7)*day).toISOString().slice(0,10)
}
export function limits(period:Period,today:string){
  const start=monday(today)
  const previous=new Date(Date.parse(start)-7*day).toISOString().slice(0,10)
  return period==='previous'?{start:previous,end:start}:{start,end:''}
}
export function range(series:Point[],period:Period,today:string){
  const {start,end}=limits(period,today)
  const last=end?series.findLast(p=>p[0]<end):series.at(-1)
  const first=period==='ytd'?series[0]:period==='day'?series.at(-2):series.findLast(p=>p[0]<start)
  if(!first||!last||first[0]>=last[0]||first[1]<=0)return null
  if(last[0]>today||!Number.isFinite(first[1])||!Number.isFinite(last[1])||last[1]<=0)return null
  if(period==='day'&&Date.parse(last[0])-Date.parse(first[0])>5*day)return null
  if(period==='ytd'&&(!first[0].startsWith((Number(today.slice(0,4))-1)+'-12-')||first[0].slice(8)<'20'))return null
  if(period==='week'||period==='previous'){
    if(last[0]<start||Date.parse(start)-Date.parse(first[0])>7*day)return null
    if(end&&Date.parse(end)-Date.parse(last[0])>6*day)return null
  }
  return {first,last,value:(last[1]/first[1]-1)*100}
}
export function ranking(data:Snapshot,cur:Currency,period:Period,view:View,zone=''){
  const key=cur==='CLP'?'clp':'usd'
  const entries:Entry[]=({assets,regions,countries,sectors,equal:equalWeight})[view]
  const today=santiago(new Date(data.checked))
  const raw=data.priceQuotes??data.quotes
  const withIncome=data.reinvest?data:returns(data,true)
  function series(q?:Quote):Point[]{
    if(!q)return []
    return period==='ytd'?q[key]:[...(q.prior?.[key]||[]),...q[key]]
  }
  // A missing Friday in one US ETF is a data gap, whereas a market holiday
  // affects the exchange calendar as well. Do not silently move that base.
  const calendar=series(raw.sp)
  const us=range(calendar,period,today)
  function result(id:string,points:Point[]){
    const value=range(points,period,today)
    if(!value)return null
    if(funds.has(id)&&id!=='chb'&&calendar.length){
      if(period==='day'){
        const prev=calendar.findLast(p=>p[0]<value.last[0])
        if(prev&&prev[0]!==value.first[0])return null
      }else if(us&&(us.first[0]!==value.first[0]||period==='previous'&&us.last[0]!==value.last[0]))return null
    }
    return value
  }
  const list=entries.filter(item=>!zone||view!=='countries'||item.region===zone).map(item=>{
    const dual=view==='equal',id=dual?item.equal!:item.id
    let a=series(raw[id]),b=dual?series(raw[item.id]):[]
    const latest=a.at(-1)?.[0],otherLatest=b.at(-1)?.[0]
    if(dual){
      const aDays=new Set(a.map(p=>p[0])),bDays=new Set(b.map(p=>p[0]))
      a=a.filter(p=>bDays.has(p[0]))
      b=b.filter(p=>aDays.has(p[0]))
    }
    const price=result(id,a),comp=result(item.id,b)
    const start=price?.first[0],end=price?.last[0]
    function forDates(q?:Quote){
      const s=series(q),first=s.find(p=>p[0]===start),last=s.find(p=>p[0]===end)
      if(!first||!last||first[1]<=0)return null
      return {first,last,value:100*(last[1]/first[1]-1)}
    }
    const total=forDates(withIncome.quotes[id])
    const otherTotal=dual?forDates(withIncome.quotes[item.id]):null
    const comparable=data.reinvest?otherTotal:comp
    const v=dual&&!comparable?null:data.reinvest?total:price
    const payouts=(data.income?.events[id]??[]).filter(p=>start&&end&&p.ex>start&&p.ex<=end)
    const impact=price&&total?total.value-price.value:null
    const pending=funds.has(id)&&(!withIncome.quotes[id]||dual&&!withIncome.quotes[item.id])
    const lag=data.errors.includes(id)||(dual&&data.errors.includes(item.id))||!!(period!=='previous'&&
      (dual&&latest!==otherLatest||funds.has(id)&&id!=='chb'&&end&&end<(calendar.at(-1)?.[0]??'')))
    const fx=(d?:string)=>d?data.fx?.findLast(([t])=>t<=d)?.[1]:undefined
    const note=!price?'Faltan cierres comparables':pending?'Repartos por verificar':lag?'Con rezago':
      !data.closed&&end===today?'Intradiario':''
    return {...item,id,symbol:symbolFor(id),name:item.name,first:v?.first,last:v?.last,value:v?.value??null,
      ref:v?comparable?.value??null:null,refSymbol:dual?item.id:'',lag:lag||!v,price:price?.value??null,
      rawStart:price?.first,rawEnd:price?.last,total:total?.value??null,payouts,impact,method:method(id),note,
      startFX:fx(start),endFX:fx(end),refPrice:comp?.value??null,refTotal:otherTotal?.value??null}
  })
  return list.sort((a,b)=>(b.value??-Infinity)-(a.value??-Infinity))
}
export type Ranked=ReturnType<typeof ranking>[number]
export function scale(rows:Ranked[]){
  const values=rows.flatMap(r=>[r.value??0,r.ref??0])
  const lo=Math.min(0,...values),hi=Math.max(0,...values)
  const rough=(hi-lo||1)/5
  const power=10**Math.floor(Math.log10(rough))
  const step=([1,2,2.5,5,10].find(x=>x*power>=rough)??10)*power
  const min=Math.floor(lo/step),max=Math.max(min+1,Math.ceil(hi/step))
  return {ticks:Array.from({length:max-min+1},(_,i)=>(min+i)*step),start:min*step,end:max*step,
    digits:step>=1&&Number.isInteger(step)?0:Math.max(1,-Math.floor(Math.log10(step))+(step/power===2.5?1:0))}
}
