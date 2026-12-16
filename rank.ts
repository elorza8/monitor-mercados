import {santiago,type Snapshot,type Currency,type Point} from './model.ts'
import {assets,countries,regions,sectors,equalWeight,symbolFor} from './universe.ts'
export const periods={ytd:'YTD',day:'Última sesión',week:'Esta semana',previous:'Semana anterior'}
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
  function series(id:string){
    const q=data.quotes[id]
    if(!q)return []
    return period==='ytd'?q[key]:[...(q.prior?.[key]||[]),...q[key]]
  }
  const list=entries.filter(item=>!zone||view!=='countries'||item.region===zone).map(item=>{
    const id=view==='equal'?item.equal!:item.id
    let a=series(id),b=view==='equal'?series(item.id):[]
    // Align both legs to common observations when a less liquid ETF has not traded today.
    if(b.length&&a.length){
      const aDays=new Set(a.map(p=>p[0])),bDays=new Set(b.map(p=>p[0]))
      if(period!=='ytd'||a[0][0]===b[0][0]){
        a=a.filter(p=>bDays.has(p[0]))
        b=b.filter(p=>aDays.has(p[0]))
      }else b=[]
    }
    const v=range(a,period,today),comparable=range(b,period,today)
    return {...item,id,symbol:symbolFor(id),name:item.name,first:v?.first,last:v?.last,value:v?.value??null,
      ref:comparable?.value??null,refSymbol:view==='equal'?item.id:'',lag:data.errors.includes(id)||(view==='equal'&&data.errors.includes(item.id))}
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
