import {cotBook} from './cotbook.ts'
import {cotFilename,inWindow,windows,type WindowKey} from './horizons.ts'
import {archiveOf,returns,etfLabel,fileFor} from './returns.ts'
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
export function excelFiles(raw:Snapshot){
  const books=new Map<string,()=>Uint8Array>()
  for(const data of raw.income?[raw,returns(raw,true)]:[raw]){
  for(const cur of ['USD','CLP'] as Currency[]){
    for(const view of Object.keys(views) as View[]){
      for(const period of Object.keys(periods) as Period[]){
        for(const zone of view==='countries'?zones:['']){
          const rows=ranking(data,cur,period,view,zone)
          if(!rows.some(r=>r.value!==null))continue
          const title=[views[view],periods[period],cur,zone,etfLabel(data),santiago(new Date(data.checked))].filter(Boolean).join(' · ')
          books.set(fileFor(data,rankingName(view,period,cur,zone)),()=>rankingBook(rows,title,cur))
        }
      }
    }
    const reports=markets.map(m=>report(data,{id:m.id,cur})).filter(r=>r!==null)
    for(const r of reports)books.set(fileFor(data,r.instrument.id+'-'+cur+'.xlsx'),()=>workbook([r]))
    if(reports.length)books.set(fileFor(data,'reportes-'+cur+'.xlsx'),()=>workbook(reports))
  }
  }
  if(!raw.archived)for(const p of raw.cot?.positions??[]){
    for(const key of Object.keys(windows) as WindowKey[]){
      const series=inWindow(p,key)
      if(series.length<2)continue
      for(const mode of ['both','net'] as const)books.set(cotFilename(p,key,mode)+'.xlsx',()=>cotBook(p,series,mode))
    }
  }
  const archived=archiveOf(raw)
  if(archived)for(const [name,make] of excelFiles(archived))books.set(name,make)
  return books
}
