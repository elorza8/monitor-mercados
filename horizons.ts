import type {Position} from './cot.ts'

export const windows={'3M':3,'6M':6,'1A':12,'3A':36}
export type WindowKey=keyof typeof windows
export type TrendMode='both'|'net'
export const comparisons=['Informe anterior','1 semana','4 semanas','13 semanas','26 semanas','52 semanas'] as const
const weeks=[0,1,4,13,26,52]

export function inWindow(p:Position,key:WindowKey){
  const start=new Date(p.date)
  const day=start.getUTCDate()
  start.setUTCMonth(start.getUTCMonth()-windows[key],1)
  const last=new Date(start)
  last.setUTCMonth(last.getUTCMonth()+1,0)
  start.setUTCDate(Math.min(day,last.getUTCDate()))
  const from=start.toISOString().slice(0,10)
  return p.history?.filter(q=>q.date>=from&&q.date<=p.date)??[]
}

// Use elapsed time, since reporting intervals can change. Never look forward from the target.
export function rebase(p:Position,index:number):Position{
  if(!index)return p
  const end=Date.parse(p.date)-weeks[index]*7*86400000
  const previous=p.history?.findLast(q=>Date.parse(q.date)<=end)
  return {...p,previous}
}
export function cotFilename(p:Position,key:WindowKey,mode:TrendMode){
  return 'CFTC-'+p.code+'-'+(mode==='both'?'largos-cortos':'neto')+'-'+key+'-'+p.date
}
