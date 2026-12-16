import {positions} from './cot.ts'
import { instruments, extraSymbols } from './universe.ts'
import { basket, santiago, type Point, type Quote, type Snapshot } from './model.ts'

const day=86400000
const iso=(ms:number)=>new Date(ms).toISOString().slice(0,10)
const rounded=(x:number)=>Number(x.toPrecision(9))
const ordered=(x:Map<string,number>):Point[]=>Array.from(x.entries()).sort(([a],[b])=>a.localeCompare(b))
async function request(url:string) {
  const r=await fetch(url,{headers:{Accept:'application/json,text/html','User-Agent':'Mozilla/5.0 (compatible; SIGAL Market Monitor/1.0)'},signal:AbortSignal.timeout(8500)})
  if(!r.ok)throw Error(String(r.status))
  return r
}

async function history(symbol:string,year:number,today:string) {
  const query='?interval=1d&period1='+Date.UTC(year-1,11,1)/1000+'&period2='+(Date.parse(today)+day)/1000
  const r=await request('https://query1.finance.yahoo.com/v8/finance/chart/'+encodeURIComponent(symbol)+query)
  const json=await r.json() as {chart:{result:{meta:{symbol:string,exchangeTimezoneName:string},timestamp:number[],indicators:{quote:{close:(number|null)[]}[]}}[]}}
  const data=json.chart.result[0]
  if(data.meta.symbol.toUpperCase()!==symbol.toUpperCase()) throw Error('Símbolo inesperado')
  const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:data.meta.exchangeTimezoneName,year:'numeric',month:'2-digit',day:'2-digit'})
  const values=new Map<string,number>()
  data.timestamp.forEach((t,i)=>{
    const p=data.indicators.quote[0].close[i],d=fmt.format(t*1000)
    if(p && Number.isFinite(p) && p>0 && d<=today)values.set(d,rounded(p))
  })
  if(!values.size) throw Error('Sin cotizaciones')
  return ordered(values)
}

// Los cierres históricos se conservan. Solo hay que consultar el mes en curso al actualizar.
async function chile(year:number,today:string,previous:Point[]) {
  const values=new Map(previous.filter(([d])=>d>=String(year-1)+'-12-01'&&d<today))
  const latest=ordered(values).at(-6)?.[0]??(year-1)+'-12-01'
  const months=[]
  for(let m=new Date(latest);iso(+m)<today;m.setUTCMonth(m.getUTCMonth()+1,1)) {
    months.push(iso(+m).slice(0,7))
  }
  for(let i=0;i<months.length;i+=3) {
    await Promise.all(months.slice(i,i+3).map(async month=>{
      const html=await (await request('https://datosmacro.expansion.com/bolsa/chile?dr='+month)).text()
      let count=0
      for(const row of html.matchAll(/class="fecha" data-value="(\d{4}-\d\d-\d\d)">[^<]*<\/td><td class="numero" data-value="([\d.]+)"/g)){
        const [,d,p]=row
        if(d.startsWith(month)&&d<=today&&Number(p)>0) { values.set(d,Number(p));count++ }
      }
      if(!count && Date.parse(month+'-01')+6*day<Date.parse(today))throw Error('Faltan datos de Chile '+month)
    }))
  }
  // Yahoo publishes the current IPSA level separately from the historical archive.
  try {
    for(const [d,p] of await history('^767564-CLP-GRTR',year,today))if(!values.has(d)||d===today)values.set(d,p)
  } catch { /* Historical source may still be current. */ }
  return ordered(values)
}

export function magnificent(stocks:Point[][]) {
  const members=stocks.map(s=>new Map(s))
  const days=stocks[0].map(([d])=>d).filter(d=>members.every(s=>s.has(d)))
  let units:number[]=[]

  const result:Point[]=[]
  for(const d of days) {
    const prices=members.map(s=>s.get(d)!)
    const v=units.length?prices.reduce((sum,p,i)=>sum+p*units[i],0):100
    const date=new Date(d)
    if(!units.length || (date.getUTCMonth()%3===2&&date.getUTCDay()===3&&date.getUTCDate()>=8&&date.getUTCDate()<=14)) {
      units=prices.map(p=>v/prices.length/p)

    }
    result.push([d,v])
  }
  return result
}

export function asOf(series:Point[],d:string) {
  const point=series.findLast(([date])=>date<=d)
  if(!point || Date.parse(d)-Date.parse(point[0])>5*day) return null
  return point[1]
}

const todayNeedsDecember=(year:number,checked:string)=>checked.startsWith(year+'-01')
export function convert(values:Point[],year:number,unit:string,fx:Point[],eur:Point[],checked:string,rebased=false):Quote {
  const base=values.findLast(([d])=>d<String(year))
  if(!base||base[0]<(year-1)+'-12-20')throw Error('Sin cierre anual')
  const usd:Point[]=[],clp:Point[]=[]
  const prior:{usd:Point[],clp:Point[]}={usd:[],clp:[]}
  for(const [d,v] of values) {
    const peso=asOf(fx,d),euro=unit==='EUR'?asOf(eur,d):1
    if(!peso||!euro) {
      if(d===base[0]||d===values.at(-1)?.[0])throw Error('Conversión no disponible')
      continue
    }
    const dollar=unit==='CLP'?v/peso:rebased?100*v/base[1]:v*euro
    if(d<base[0]){prior.usd.push([d,rounded(dollar)]);prior.clp.push([d,rounded(unit==='CLP'?v:dollar*peso)]);continue}
    usd.push([d,rounded(dollar)])
    clp.push([d,rounded(unit==='CLP'?v:dollar*peso)])
  }
  return {usd,clp,checked,...(todayNeedsDecember(year,checked)?{prior}:{})}
}

export async function refresh(previous?:Snapshot,now=new Date()):Promise<Snapshot> {
  const today=santiago(now),year=Number(today.slice(0,4)),checked=now.toISOString()
  const cot=positions(previous?.cot,now)
  const series=new Map<string,Point[]>()
  const symbols=['CLP=X','EURUSD=X',...instruments.filter(m=>!['mag','cl'].includes(m.id)).map(m=>m.symbol),...basket]
  // Limit concurrent connections and preserve the most recent validated series.
  const queue=['IPSA',...symbols]
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length) {
      const symbol=queue.shift()!
      try {
        const points=symbol==='IPSA'?await chile(year,today,previous?.quotes.cl?.clp??[]):await history(symbol,year,today)
        series.set(symbol,points)
      } catch(e) { console.warn(symbol,e instanceof Error?e.message:'error') }
    }
  }))
  const get=(sym:string)=>{
    const data=series.get(sym)
    if(!data)throw Error('Serie no disponible')
    return data
  }
  const quotes:Record<string,Quote>={},errors:string[]=[]
  const sameYear=previous?.year===year?previous:undefined
  for(const m of instruments) {
    const prior=sameYear?.quotes[m.id]
    try{
      const prices=m.id==='mag'?magnificent(basket.map(get)):get(m.symbol)
      const q=convert(prices,year,m.unit,get('CLP=X'),m.unit==='EUR'?get('EURUSD=X'):[],checked,m.id==='mag')
      if(prior && prior.usd.at(-1)![0]>q.usd.at(-1)![0])throw Error('Serie atrasada')
      if(Date.parse(today)-Date.parse(q.usd.at(-1)![0])>5*day)throw Error('Cierre atrasado')
      if(extraSymbols.includes(m.id) && q.usd.length>31){
        q.usd=[q.usd[0],...q.usd.slice(-30)]
        q.clp=[q.clp[0],...q.clp.slice(-30)]
      }
      quotes[m.id]=q
    }catch(e){
      console.warn(m.id,e instanceof Error?e.message:'error')
      errors.push(m.id)
      if(prior)quotes[m.id]={...prior,warning:'Último dato guardado'}
    }
  }
  return {year,checked,cot:await cot,quotes,fx:series.get('CLP=X')??sameYear?.fx??[],errors}
}
