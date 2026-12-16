import {basket,santiago,type Snapshot,type Point,type Quote} from './model.ts'
import {instruments,extraSymbols} from './universe.ts'
import {positions} from './cot.ts'
import {asOf,magnificent} from './provider.ts'
import initial from './stocks.json' with {type:'json'}
type Cloud=Snapshot & {members?:Record<string,Point[]>,source?:string}
const alias:Record<string,string>={sp:'.SPX',gold:'@GC.1',oil:'@CL.1',dxy:'.DXY',eu:'.MIEU00000PEU',ac:'.MIWD00000PUS',la:'.MILA00000PUS'}
const symbol=(id:string,ticker:string)=>alias[id]??ticker
const day=86400000
const headers={'User-Agent':'Mozilla/5.0 (compatible; SIGAL Market Monitor/1.0)',Accept:'application/json,text/plain,*/*'}
type Price={symbol:string,last_time:string,last:string,code:number,currencyCode?:string}
async function quotes(today:string){
  const list=['CLP=','EUR=',...instruments.filter(m=>!['cl','mag'].includes(m.id)).map(m=>symbol(m.id,m.symbol)),...basket]
  const map=new Map<string,Point>()
  // Snapshots arrive in small groups. Keep the exchange's trading date.
  for(let i=0;i<list.length;i+=20){
    const group=list.slice(i,i+20)
    const url='https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols='+encodeURIComponent(group.join('|'))+'&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=0&output=json'
    try{
      const res=await fetch(url,{headers,signal:AbortSignal.timeout(12500)})
      if(res.status===429)break
      if(!res.ok)throw Error(String(res.status))
      const obj=await res.json() as {FormattedQuoteResult:{FormattedQuote:Price[]}}
      for(const quote of obj.FormattedQuoteResult.FormattedQuote){
        const d=quote.last_time?.slice(0,10),level=Number(String(quote.last).replaceAll(',',''))
        if(!group.includes(quote.symbol)||quote.code!==0||!d||!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>today||Date.parse(today)-Date.parse(d)>5*day||!Number.isFinite(level)||level<=0)continue
        map.set(quote.symbol,[d,level])
      }
    }catch(e){console.warn('Cotizaciones CNBC',e instanceof Error?e.message:'sin conexión')}
  }
  return map
}
async function ipsa(today:string,previous:Point[]){
  // Prefer a new confirmed market close to an older observation, never a different index.
  const prices=new Map<string,number>()
  const localHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Santiago',hour:'2-digit',hourCycle:'h23'}).format(new Date()))
  if(localHour>=10&&![0,6].includes(new Date(today).getUTCDay())){
    try{
      const res=await fetch('https://www.elmercurio.com/inversiones/herramientas/indices.aspx',{headers,signal:AbortSignal.timeout(9000)})
      if(res.ok){
        const html=await res.text()
        const stamp=html.match(/var rts_date = '(\d\d)\/(\d\d)\/(\d{4})'/)
        const v=html.match(/rev="IPSA;1"[\s\S]{0,300}repBursatiles_spPrecio_0"[^>]*>([\d.,]+)</)
        const n=Number(v?.[1].replaceAll('.','').replace(',','.'))
        if(stamp&&stamp.slice(1,4).reverse().join('-')===today&&Number.isFinite(n)&&n>0&&(previous.at(-1)?.[0]===today||previous.at(-1)?.[1]!==n))return [today,n] as Point
      }
    }catch{console.warn('Lectura local del IPSA no disponible')}
  }
  try{
    const r=await fetch('https://datosmacro.expansion.com/bolsa/chile',{headers,signal:AbortSignal.timeout(10000)})
    if(r.ok)for(const m of (await r.text()).matchAll(/class="fecha" data-value="(\d{4}-\d\d-\d\d)">[^<]*<\/td><td class="numero" data-value="([\d.]+)"/g)){
      if(m[1]<=today&&Number(m[2])>0)prices.set(m[1],Number(m[2]))
    }
  }catch{console.warn('Archivo del IPSA no disponible')}
  const point=[...prices].sort(([a],[b])=>a.localeCompare(b)).at(-1)
  return point&&point[0]>=(previous.at(-1)?.[0]??"")&&Date.parse(today)-Date.parse(point[0])<=4*day?point:undefined
}
function append(points:Point[],point:Point):Point[]{
  if(points.at(-1)?.[0]&&points.at(-1)![0]>point[0])throw Error('Observación atrasada')
  return [...points.filter(([d])=>d<point[0]),point]
}
function roll(old:Quote,year:number):Quote{
  const dec=(year-1)+'-12'
  const usd=old.usd.filter(p=>p[0].startsWith(dec)),clp=old.clp.filter(p=>p[0].startsWith(dec))
  return {...old,usd:usd.slice(-1),clp:clp.slice(-1),prior:{usd:usd.slice(0,-1),clp:clp.slice(0,-1)}}
}
export async function cloud(previous:Cloud,now=new Date()):Promise<Cloud>{
  const today=santiago(now),year=Number(today.slice(0,4)),checked=now.toISOString()
  const [market,cot,chile]=await Promise.all([quotes(today),positions(previous.cot,now),ipsa(today,previous.quotes.cl?.clp||[])])
  if(chile)market.set('IPSA',chile)
  console.log('Observaciones recibidas',market.size)
  const fx=market.has('CLP=')?append(previous.fx,market.get('CLP=')!):previous.fx
  const members={...((previous.members??initial) as Record<string,Point[]>)}
  for(const k of basket)if(market.has(k))members[k]=append(members[k],market.get(k)!).filter(p=>p[0]>=(year-1)+'-12-01')
  const next:Cloud={year,checked,source:'CNBC',fx:fx.filter(p=>p[0]>=(year-1)+'-12-01'),quotes:{},members,cot,errors:[]}
  for(const m of instruments){
    let prior=previous.quotes[m.id]
    if(prior&&year!==previous.year)prior=roll(prior,year)
    try{
      if(!prior?.usd.length)throw Error('Sin base')
      let point=market.get(symbol(m.id,m.symbol))
      if(m.id==='mag'&&basket.every(s=>market.has(s))){
        const combined=magnificent(basket.map(k=>members[k]))
        const base=combined.findLast(([d])=>d<String(year)),end=combined.at(-1)
        if(end&&base&&end[0]===market.get('AAPL')?.[0])point=[end[0],end[1]/base[1]*100]
      }
      if(!point||!market.has('CLP=')||point[0]<String(year))throw Error('Sin observación')
      const [d,v]=point,peso=asOf(fx,d)
      const euro=m.unit==='EUR'&&market.has('EUR=')?asOf([market.get('EUR=')!],d):1
      if(!peso||!euro||(m.unit==='EUR'&&!market.has('EUR=')))throw Error('Divisa')
      const dollar=m.unit==='CLP'?v/peso:v*euro
      const cut=(list:Point[])=>extraSymbols.includes(m.id)&&list.length>31?[list[0],...list.slice(-30)]:list
      const usd=cut(append(prior.usd,[d,dollar])),clp=cut(append(prior.clp,[d,m.unit==='CLP'?v:dollar*peso]))
      next.quotes[m.id]={usd,clp,checked,...(today.slice(5,7)==='01'?{prior:prior.prior}:{})}
    }catch{
      next.errors.push(m.id)
      if(prior?.usd.length)next.quotes[m.id]={...prior,warning:'Último dato guardado'}
    }
  }
  return next
}
