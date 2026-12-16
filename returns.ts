import type {Point,Snapshot,Quote,Distribution} from './model.ts'
export const etfLabel=(s:Snapshot)=>s.reinvest?'ETF EE.UU. con repartos':'ETF EE.UU. solo precio'
export const fileFor=(s:Snapshot,name:string)=>s.reinvest&&name?'reinv-'+name:name

// Adjust older observations to keep the last displayed price equal to the actual quote.
// Across an ex-date, the gross return is (last price + cash per share) / prior price - 1.
export function reinvested(q:Quote,payouts:Distribution[]):Quote|null{
  const reference=[...(q.prior?.usd||[]),...q.usd]
  if(!reference.length)return null
  const prices=new Map(reference)
  const events=payouts.filter(p=>p.ex>reference[0][0]&&p.ex<=reference.at(-1)![0])
  const factors=new Map<string,number>()
  for(const p of events){
    const close=prices.get(p.ex)??p.close
    if(!close||close<=0||!Number.isFinite(p.amount)||p.amount<=0)return null
    factors.set(p.ex,1+p.amount/close)
  }
  function adjust(values:Point[]):Point[]{
    return values.map(([d,raw])=>{
      let price=raw
      for(const [ex,multiplier] of factors)if(d<ex)price/=multiplier
      return [d,price]
    })
  }
  return {...q,usd:adjust(q.usd),clp:adjust(q.clp),prior:q.prior?{usd:adjust(q.prior.usd),clp:adjust(q.prior.clp)}:undefined}
}
export function returns(raw:Snapshot,reinvest:boolean):Snapshot{
  if(!reinvest||raw.reinvest||!raw.income)return raw
  const quotes={...raw.quotes}
  const errors=new Set([...raw.errors,...raw.income.issues])
  for(const [id,events] of Object.entries(raw.income.events)){
    if(!raw.quotes[id])continue
    const quote=reinvested(raw.quotes[id],events)
    if(quote)quotes[id]=quote
    else {delete quotes[id];errors.add(id)}
  }
  return {...raw,quotes,reinvest:true,errors:[...errors]}
}
