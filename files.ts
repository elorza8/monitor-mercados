import {markets,santiago,type Currency,type Snapshot} from './model.ts'
import {ranking,views,periods,type View,type Period} from './rank.ts'
import {countries} from './universe.ts'
import {report} from './data.ts'
import {workbook,rankingBook} from './workbook.ts'

const zones=['',...new Set(countries.map(c=>c.region))]
export function rankingName(view:View,period:Period,cur:Currency,zone:string){
  return [view,period,cur,view==='countries'?zones.indexOf(zone):0].join('-')+'.xlsx'
}
export function individualName(items:{id:string,cur:Currency}[],compare:string){
  if(!items.length||compare||items.some(item=>item.cur!==items[0].cur))return ''
  if(items.length===1)return items[0].id+'-'+items[0].cur+'.xlsx'
  return markets.every(m=>items.some(i=>i.id===m.id))?'reportes-'+items[0].cur+'.xlsx':''
}
export function excelFiles(data:Snapshot){
  const books=new Map<string,()=>Uint8Array>()
  for(const cur of ['USD','CLP'] as Currency[]){
    for(const view of Object.keys(views) as View[]){
      for(const period of Object.keys(periods) as Period[]){
        for(const zone of view==='countries'?zones:['']){
          const rows=ranking(data,cur,period,view,zone)
          if(!rows.some(r=>r.value!==null))continue
          const title=[views[view],periods[period],cur,zone,santiago(new Date(data.checked))].filter(Boolean).join(' · ')
          books.set(rankingName(view,period,cur,zone),()=>rankingBook(rows,title,cur))
        }
      }
    }
    const reports=markets.map(m=>report(data,{id:m.id,cur})).filter(r=>r!==null)
    for(const r of reports)books.set(r.instrument.id+'-'+cur+'.xlsx',()=>workbook([r]))
    if(reports.length)books.set('reportes-'+cur+'.xlsx',()=>workbook(reports))
  }
  return books
}
