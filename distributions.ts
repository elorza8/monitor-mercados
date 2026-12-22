import {extraSymbols} from './universe.ts'
import {santiago,type Snapshot,type Distribution,type Income,type Point} from './model.ts'
import {asOf} from './provider.ts'
import {reinvested} from './returns.ts'
const funds=[['asia','EEMA'],['iei','IEI'],['chb','CFIETFCC.SN'],...extraSymbols.map(s=>[s,s])]
const date=(s:string)=>new Date(s+' 12:00 UTC').toISOString().slice(0,10)
async function read(url:string){
  const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; SIGAL Market Monitor/1.0)'},signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error(String(r.status))
  return r
}
const issuerPath:Record<string,string>={EEMA:'239629/ishares-msci-emerging-markets-asia-etf',EWZ:'239612/ishares-msci-brazil-capped-etf'}
async function issuer(symbol:string){
  const html=(await(await read('https://www.ishares.com/us/products/'+issuerPath[symbol])).text()).replaceAll('&quot;','"')
  function column(name:string):string[]{
    const start=html.indexOf('"'+name+'":{"name":"'+name+'"')
    if(start<0)throw Error('Falta columna')
    const m=html.slice(start,start+12000).match(/"formattedValue":(\[[^\]]+\])/)
    if(!m)throw Error('Formato de iShares')
    return JSON.parse(m[1])
  }
  const amounts=column('totalDistribution'),pays=column('payableDate'),ex=column('exDate')
  if(!ex.length||ex.length!==amounts.length)throw Error('Fechas incompletas')
  return ex.map((d,i)=>({ex:date(d),amount:Number(amounts[i]),pay:date(pays[i])}))
}
async function payouts(symbol:string):Promise<Distribution[]>{
  if(symbol==='CFIETFCC.SN'){
    const html=await(await read('https://stockanalysis.com/quote/snse/CFIETFCC/dividend/')).text()
    const list:Distribution[]=[]
    for(const row of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const text=row[1].replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
      const days=text.match(/[A-Z][a-z]{2} \d{1,2}, 20\d{2}/g)
      const amt=text.match(/([\d.]+) CLP/i)
      if(days?.length&&amt)list.push({ex:date(days[0]),amount:Number(amt[1]),currency:'CLP',pay:days.length>=3?date(days[2]):undefined})
    }
    if(!list.length)throw Error('Falta historial CFIETFCC')
    return list
  }
  if(issuerPath[symbol])try{return await issuer(symbol)}catch{console.warn('Se consulta la segunda fuente de '+symbol)}
  const raw=await(await read('https://api.stockanalysis.com/api/symbol/e/'+symbol+'/dividend')).json() as {data:{history:{amt:string,dt:string,pay?:string}[]}}
  if(!Array.isArray(raw.data.history))throw Error('Sin eventos')
  return raw.data.history.map(e=>({ex:e.dt,amount:Number(e.amt.replace(/[$,]/g,'')),pay:e.pay}))
}
export function mergePayouts(payments:Distribution[],previous:Distribution[],cutoff:string,today:string){
  const seen=new Map<string,Distribution>()
  for(const p of payments){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(p.ex)||!Number.isFinite(p.amount)||p.amount<=0)throw Error('Evento inválido')
    if(p.ex<cutoff||p.ex>today)continue
    const prior=previous.find(e=>e.ex===p.ex)
    if(seen.has(p.ex)&&seen.get(p.ex)!.amount!==p.amount)throw Error('Montos contradictorios')
    const keep=prior&&Math.abs(prior.amount-p.amount)<.000005&&String(prior.amount).length>String(p.amount).length
    seen.set(p.ex,{...p,amount:keep?prior.amount:p.amount,close:prior?.close})
  }
  if(previous.some(p=>p.ex>=cutoff&&p.ex<=today&&!seen.has(p.ex)))throw Error('El historial perdió una distribución')
  return [...seen.values()].sort((a,b)=>a.ex.localeCompare(b.ex))
}
// Cross-check the last closed sessions, including the Friday and the previous ex-date.
// Stock Analysis and the input price history use split-normalized (not dividend-adjusted) closes.
export function backfill(data:Snapshot,id:string,history:Point[],today:string){
  const q=data.quotes[id]
  if(!q?.usd.length)return
  const usd=new Map(q.usd),clp=new Map(q.clp)
  const cutoff=new Date(Date.parse(today)-21*86400000).toISOString().slice(0,10)
  for(const [d,value] of history){
    if(d<cutoff||d>=today||d<q.usd[0][0]||!(value>0)||!Number.isFinite(value))continue
    const fx=asOf(data.fx,d),prev=usd.get(d)
    if(!fx)continue
    if(prev&&Math.abs(prev/value-1)>.2)throw Error('Cambio de escala o split por verificar')
    if(!prev||Math.abs(prev/value-1)>.0001){
      usd.set(d,value);clp.set(d,value*fx)
    }
  }
  const order=([a]:Point,[b]:Point)=>a.localeCompare(b)
  q.usd=[...usd].sort(order);q.clp=[...clp].sort(order)
}
export async function distributions(data:Snapshot,old?:Income,force=false):Promise<Income>{
  const today=santiago(new Date(data.checked)),cutoff=(data.year-1)+'-12-01'
  const age=old?Date.parse(data.checked)-Date.parse(old.checked):Infinity
  const sameDay=!!old&&santiago(new Date(old.checked))===today
  if(old&&!force&&sameDay&&age>=0&&age<3600000*(old.issues.length ? .5 : 3))return old
  const events:Income['events']={},issues:string[]=[]
  const queue=funds.slice()
  await Promise.all(Array.from({length:3},async()=>{
    while(queue.length){
      const [id,symbol]=queue.shift()!
      const prev=old?.events[id]??[]
      try{
        const list=mergePayouts(await payouts(symbol),prev,cutoff,today)
        const q=data.quotes[id]
        if(!q)throw Error('Sin precios')
        const key=id==='chb'?'clp':'usd'
        const prices=new Map([...(q.prior?.[key]||[]),...q[key]])
        const missing=list.some(e=>e.ex>=(q.usd[0]?.[0]??today)&&!prices.has(e.ex)&&!e.close)
        if(id!=='chb'&&(missing||!sameDay||old?.issues.includes(id))){
          const history=await(await read('https://api.stockanalysis.com/api/symbol/e/'+symbol+'/history?range=1Y')).json() as {data:{t:string,c:number}[]}
          const rows=history.data.filter(p=>p.c>0&&p.t<today).map<Point>(p=>[p.t,p.c])
          if(!rows.length)throw Error('Sin cierres')
          backfill(data,id,rows,today)
          for(const [d,v] of rows)prices.set(d,v)
        }
        for(const p of list)if(prices.has(p.ex))p.close=prices.get(p.ex)
        events[id]=list
        if(!reinvested(q,list))throw Error('No hay precio ex')
      }catch(e){
        console.warn('Repartos',symbol,e instanceof Error?e.message:'falló')
        issues.push(id)
        events[id]=prev
      }
    }
  }))
  return {checked:data.checked,events,issues}
}
