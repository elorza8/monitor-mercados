import type {Positioning} from './cot.ts'
export type Currency = 'USD' | 'CLP'
export type Point = [string, number]
export type Quote = { usd: Point[], clp: Point[], checked: string, warning?: string, prior?:{usd:Point[],clp:Point[]} }
export type Distribution={ex:string,amount:number,pay?:string,close?:number,currency?:Currency}
export type Income={checked:string,events:Record<string,Distribution[]>,issues:string[]}
export type Archive={checked:string,fx:Point,last:Record<string,[number,number]>}
export type Snapshot = {paused?:boolean,closed?:boolean,archive?:Archive,archived?:boolean,priceQuotes?:Record<string,Quote>,income?:Income,reinvest?:boolean,cot?:Positioning,year: number, checked: string, quotes: Record<string,Quote>, fx: Point[], errors:string[]}
export const basket = ['GOOGL','AMZN','AAPL','META','MSFT','NVDA','TSLA']
export const markets = [
  {id:'sp',region:'Estados Unidos',name:'S&P 500',ticker:'SPX Index',symbol:'^GSPC',type:'Acciones',unit:'USD'},
  {id:'eu',region:'Europa',name:'MSCI Europe',ticker:'MXEU Index',symbol:'^990500-EUR-STRD',type:'Acciones',unit:'EUR'},
  {id:'ac',region:'Global',name:'MSCI ACWI',ticker:'MXWD Index',symbol:'^892400-USD-STRD',type:'Acciones',unit:'USD'},
  {id:'cl',region:'Chile',name:'MSCI IPSA Gross',ticker:'MXIPSAGC Index',symbol:'IPSA',type:'Acciones',unit:'CLP'},
  {id:'la',region:'Latinoamérica',name:'MSCI EM Latin America',ticker:'MXLA Index',symbol:'^892000-USD-STRD',type:'Acciones',unit:'USD'},
  {id:'asia',region:'Asia emergente',name:'iShares MSCI EM Asia',ticker:'EEMA US Equity',symbol:'EEMA',type:'Acciones',unit:'USD'},
  {id:'mag',region:'Tecnología EE. UU.',name:'Magníficos 7',ticker:'BM7P Index',symbol:'BM7P',type:'Acciones',unit:'USD'},
  {id:'chb',region:'Bonos Chile',name:'Singular Chile Corporativo',ticker:'CFIETFCC CI Equity',symbol:'CFIETFCC.SN',type:'Renta fija',unit:'CLP'},
  {id:'iei',region:'Bonos EE. UU.',name:'iShares Treasury 3–7 años',ticker:'IEI US Equity',symbol:'IEI',type:'Renta fija',unit:'USD'},
  {id:'dxy',region:'Dólar',name:'US Dollar Index',ticker:'DXY Index',symbol:'DX-Y.NYB',type:'Divisas',unit:'USD'},
  {id:'gold',region:'Oro',name:'Futuros de oro',ticker:'GC1 Comdty',symbol:'GC=F',type:'Materias primas',unit:'USD'},
  {id:'oil',region:'Petróleo',name:'Futuros de crudo WTI',ticker:'CL1 Comdty',symbol:'CL=F',type:'Materias primas',unit:'USD'},
]
export type Market = (typeof markets)[number]
export function performance(points:Point[]) {
  return points.length>1 ? 100*(points[points.length-1][1]/points[0][1]-1) : null
}
export function santiago(now:Date) {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).format(now)
}

// One reporting window per day, even when the UTC offset changes.
export function reportDay(now:Date){
  const date=santiago(now)
  const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'America/Santiago',hour:'2-digit',hourCycle:'h23'}).format(now))
  return hour>=17?date:new Date(Date.parse(date)-86400000).toISOString().slice(0,10)
}
