import {extraSymbols} from './universe.ts'
import {santiago,type Snapshot,type Distribution,type Income} from './model.ts'
const funds=[['asia','EEMA'],['iei','IEI'],...extraSymbols.map(s=>[s,s])]
const date=(s:string)=>new Date(s+' 12:00 UTC').toISOString().slice(0,10)
async function read(url:string){
  const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; SIGAL Market Monitor/1.0)'},signal:AbortSignal.timeout(8000)})
  if(!r.ok)throw Error(String(r.status))
  return r
}
async function issuer(){
  const html=(await(await read('https://www.ishares.com/us/products/239629/ishares-msci-emerging-markets-asia-etf')).text()).replaceAll('&quot;','"')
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
  if(symbol==='EEMA')try{return await issuer()}catch{console.warn('Se consulta la segunda fuente de EEMA')}
  const raw=await(await read('https://api.stockanalysis.com/api/symbol/e/'+symbol+'/dividend')).json() as {data:{history:{amt:string,dt:string,pay?:string}[]}}
  if(!Array.isArray(raw.data.history))throw Error('Sin eventos')
  return raw.data.history.map(e=>({ex:e.dt,amount:Number(e.amt.replace(/[$,]/g,'')),pay:e.pay}))
}
export async function distributions(data:Snapshot,old?:Income,force=false):Promise<Income>{
  const today=santiago(new Date(data.checked)),cutoff=(data.year-1)+'-12-01'
  const age=old?Date.parse(data.checked)-Date.parse(old.checked):Infinity
  if(old&&!force&&age<3600000*(old.issues.length?2:6)&&santiago(new Date(old.checked))===today)return old
  const events:Income['events']={},issues:string[]=[]
  const queue=funds.slice()
  await Promise.all(Array.from({length:3},async()=>{
    while(queue.length){
      const [id,symbol]=queue.shift()!
      const prev=old?.events[id]??[]
      try{
        const seen=new Map(prev.filter(p=>p.ex>=cutoff).map(p=>[p.ex,p]))
        const payments=await payouts(symbol)
        for(const p of payments){
          if(!/^\d{4}-\d{2}-\d{2}$/.test(p.ex)||p.ex<cutoff||p.ex>today||!(p.amount>0))continue
          const known=seen.get(p.ex)
          if(known?.close)p.close=known.close
          if(id==='asia'&&known&&Math.abs(known.amount-p.amount)<.000005&&String(known.amount).length>String(p.amount).length)p.amount=known.amount
          seen.set(p.ex,p)
        }
        const list=[...seen.values()].sort((a,b)=>a.ex.localeCompare(b.ex))
        const q=data.quotes[id]
        const prices=new Map([...(q?.prior?.usd||[]),...(q?.usd||[])])
        const missing=list.filter(e=>e.ex>=(q?.usd[0]?.[0]??today)&&!prices.has(e.ex)&&!e.close)
        if(missing.length){
          const history=await(await read('https://api.stockanalysis.com/api/symbol/e/'+symbol+'/history?range=1Y')).json() as {data:{t:string,c:number}[]}
          for(const p of history.data)if(p.c>0&&!prices.has(p.t))prices.set(p.t,p.c)
        }
        for(const p of list)if(prices.has(p.ex))p.close=prices.get(p.ex)
        events[id]=list
        if(missing.some(e=>!e.close))issues.push(id)
      }catch(e){
        console.warn('Repartos',symbol,e instanceof Error?e.message:'falló')
        issues.push(id)
        events[id]=prev
      }
    }
  }))
  return {checked:data.checked,events,issues}
}
