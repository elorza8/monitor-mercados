import assert from 'node:assert/strict'
import {asOf,convert,magnificent} from './provider.ts'
import {markets,performance,santiago,reportDay} from './model.ts'
import {excelPath,readOptions,report} from './data.ts'
import {workbook} from './workbook.ts'
import {readFile} from 'node:fs/promises'
const data=JSON.parse(await readFile('seed.json','utf8'))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,[a,b].join(' ≠ '))
assert.equal(markets.length,12)
assert(markets.some(m=>m.symbol==='IEI'))
for(const m of markets){
  const q=data.quotes[m.id]
  if(!q&&data.errors.includes(m.id))continue
  assert.equal(q.usd.length,q.clp.length)
  assert.equal(q.usd[0][0].slice(0,4),String(data.year-1))
  q.usd.forEach(([d,v],i)=>{
    assert.equal(d,q.clp[i][0])
    if(i>0)assert.ok(d>q.usd[i-1][0]&&d.startsWith(String(data.year)))
    if(!data.errors.includes(m.id))close(q.clp[i][1]/(asOf(data.fx,d)*v),1)
  })
}
const values=[['2025-12-30',100],['2026-01-02',110]],fx=[['2025-12-29',900],['2026-01-02',990]]
const calc=(unit)=>convert(values,2026,unit,fx,[],new Date().toISOString())
close(performance(calc('USD').usd),10)
close(performance(calc('USD').clp),21)
close(performance(calc('CLP').usd),0)
assert.equal(asOf(fx,'2025-12-28'),null)
assert.equal(asOf(fx,'2026-01-09'),null)
assert.equal(santiago(new Date('2027-01-01T01:00Z')),'2026-12-31')
assert.equal(performance([]),null)
assert.throws(()=>convert(values,2027,'USD',fx,[],''))
const dates=['2026-03-09','2026-03-10','2026-03-11','2026-03-12']
const result=magnificent([dates.map((d,i)=>[d,2**i]),dates.map(d=>[d,1])])
close(result.at(-1)[1],375)
console.log('12 series correctas. Conversión, fechas y rebalanceo verificados.')
for(const [date,hour] of [['2026-12-15',20],['2026-06-15',21]]){
  const cutoff=new Date(date+'T'+hour+':00:00Z')
  assert.equal(reportDay(cutoff),date)
  assert.notEqual(reportDay(new Date(+cutoff-1)),date)
}
const items=markets.map(m=>({id:m.id,cur:m.id==='cl'?'CLP':'USD'}))
const opts=readOptions(excelPath(items,'sp').split('/').at(-1))
assert.deepEqual(opts,{items,compare:'sp'})
for(const file of ['SIGAL-spU-spC.xlsx','SIGAL-fooU.xlsx','SIGAL-spU_vs_bad.xlsx'])assert.equal(readOptions(file),null)
const sheets=items.map(item=>report(data,item,'sp')).filter(Boolean)
for(const s of sheets){
  const quote=data.quotes[s.instrument.id][s.cur.toLowerCase()]
  close(s.latest.ytd*100,performance(quote))
  assert.equal(s.latest.date,quote.at(-1)[0])
  if(s.other){close(s.rows[0].level,100);close(s.rows[0].refLevel,100)}
}
if(sheets.length)assert.equal(new TextDecoder().decode(workbook(sheets).slice(0,2)),'PK')

import {ranking,periods,views,range,monday,scale} from './rank.ts'
import {countries,sectors,instruments} from './universe.ts'
import {rankingBook} from './workbook.ts'
import {inWindow,rebase,cotFilename,windows,comparisons as cotComparisons} from './horizons.ts'
import {cotBook} from './cotbook.ts'
import {completeHistory,quantile,fraction,delta,sample,positionCSV} from './cot.ts'
const world=JSON.parse(await readFile('world.json','utf8'))
assert.equal(countries.length,45)
assert.equal(sectors.length,11)
for(const c of countries)assert(['HK','SG'].includes(c.iso)||world.some(p=>p.iso===c.iso&&p.d.startsWith('M')))
for(const m of instruments)assert(data.quotes[m.id]||data.errors.includes(m.id))
assert.equal(new Set(instruments.map(m=>m.id)).size,instruments.length)
assert.equal(monday('2026-12-20'),'2026-12-14')
assert.equal(monday('2027-01-01'),'2026-12-28')
const pts=[['2026-12-04',120],['2026-12-09',113],['2026-12-11',108],['2026-12-14',114],['2026-12-16',118.8]]
close(range(pts,'week','2026-12-16').value,10)
close(range(pts,'previous','2026-12-16').value,-10)
assert.equal(range(pts.slice(0,3),'week','2026-12-16'),null)
close(range(pts,'day','2026-12-16').value,100*(118.8/114-1))
assert.equal(range(pts,'week','2026-12-21'),null)
for(const cur of ['USD','CLP'])for(const p of Object.keys(periods))for(const v of Object.keys(views)){
  const r=ranking(data,cur,p,v)
  const {start,end}=scale(r)
  const valid=r.filter(x=>x.value!==null)
  for(const [i,x] of valid.entries()){
    assert.ok(!i||valid[i-1].value>=x.value)
    assert.ok(x.value>=start-1e-8&&x.value<=end+1e-8)
    close(100*(x.last[1]/x.first[1]-1),x.value)
    if(v==='assets'&&p==='ytd')close(x.value,performance(data.quotes[x.id][cur.toLowerCase()]))
  }
  if(valid.length){
    const xml=new TextDecoder().decode(rankingBook(r,v,cur))
    assert.ok(xml.includes('barDir val="bar"')&&xml.includes('invertIfNegative val="0"'))
    assert.equal(xml.split('<c:ser>').length,v==='equal'?3:2)
  }
}
const hist=[{long:9,short:8,oi:10},{long:4,short:3,oi:10},{long:3,short:1,oi:10}]
assert.equal(quantile(hist,'net'),25)
assert.equal(quantile(hist,'short'),100)
assert.equal(fraction(hist[0],'net'),.1)
for(const q of data.cot?.positions||[])assert(q.n>=100&&q.date<=santiago(new Date(data.cot.checked))&&Object.values(q.percentiles).every(x=>x>=0&&x<=100))
console.log('45 mercados, 11 sectores, 40 combinaciones, períodos semanales, CFTC y gráfico de Excel verificados.')

const pairData={year:2026,checked:'2026-12-16T18:00:00Z',quotes:{RSP:{usd:pts.slice(0,4)},SPY:{usd:pts}},errors:[]}
const matched=ranking(pairData,'USD','week','equal').find(x=>x.id==='RSP')
assert.equal(matched.last[0],'2026-12-14')
close(matched.value,matched.ref)
import {reinvested,returns} from './returns.ts'
const evt=[{ex:'2026-06-15',amount:0.338841},{ex:'2026-12-15',amount:15.601662,pay:'2026-12-18'}]
const prices=[['2025-12-31',94.02],['2026-06-15',119.78],['2026-12-11',99.95],['2026-12-14',98.41],['2026-12-15',81.36],['2026-12-16',82.2]]
const example={usd:prices,clp:prices.map(([d,x],i)=>[d,x*(900+i)]),checked:'2026-12-16T16:00:00Z'}
const tr=reinvested(example,evt)
close(performance(tr.usd.slice(3,5)),100*((81.36+15.601662)/98.41-1))
close(performance(tr.usd.slice(4)),100*(82.2/81.36-1))
close(performance(tr.usd),100*(82.2/94.02*(1+.338841/119.78)*(1+15.601662/81.36)-1))
close(performance(tr.clp),100*((1+performance(tr.usd)/100)*905/900-1))
close(performance(tr.usd.slice(2)),100*(82.2/99.95*(1+15.601662/81.36)-1))
assert.equal(tr.usd.at(-1)[1],82.2)
assert.equal(example.usd[0][1],94.02)
const total=returns(data,true)
assert.equal(returns(total,true),total)
assert.equal(returns(data,false),data)
if(data.income){
  assert.equal(data.income.events.asia?.length>0||data.income.issues.includes('asia'),true)
  for(const [id,q] of Object.entries(total.quotes)){
    if(!data.income.events[id])assert.deepEqual(q,data.quotes[id])
    else if(q.usd.length>=2){
      assert.equal(q.usd.at(-1)[1],data.quotes[id].usd.at(-1)[1])
      assert.ok(performance(q.usd)+1e-8>=performance(data.quotes[id].usd))
    }
  }
}
console.log('EEMA: precio, pago en fecha ex, YTD, semana y conversión a CLP correctos.')

// Every view is independently reconciled to unadjusted endpoints and cash flows.
import {archiveOf,guard} from './returns.ts'
import {backfill,mergePayouts} from './distributions.ts'
let comparisons=0
for(const cut of [data,archiveOf(data)].filter(Boolean)){
  const tr=returns(cut,true)
  for(const cur of ['USD','CLP'])for(const period of Object.keys(periods))for(const view of Object.keys(views)){
    const raw=ranking(cut,cur,period,view),adjusted=ranking(tr,cur,period,view)
    for(const r of adjusted){
      const a=raw.find(v=>v.id===r.id)
      if(r.value===null)continue
      assert(a.rawStart&&a.rawEnd)
      const [from,x]=a.rawStart,[to,y]=a.rawEnd
      let factor=1
      for(const p of cut.income?.events[r.id]??[])if(p.ex>from&&p.ex<=to){
        const local=p.currency==='CLP'?'clp':'usd'
        const quote=cut.quotes[r.id]
        const ex=quote[local].find(t=>t[0]===p.ex)?.[1]??p.close
        assert(ex>0)
        factor*=1+p.amount/ex
      }
      close(a.price,100*(y/x-1))
      close(r.value,100*(y/x*factor-1))
      close(a.total,r.total)
      if(view==='equal'){assert(r.ref!==null);close(r.ref,r.refTotal)}
      if(view==='assets'&&period==='ytd')close(r.value,100*report(tr,{id:r.id,cur}).latest.ytd)
      comparisons++
    }
  }
}
if(data.archive&&data.checked.startsWith('2026-12-18')){
  const a=archiveOf(data)
  const weekly=cut=>ranking(returns(cut,true),'USD','week','assets').find(r=>r.id==='asia')
  close(weekly(a).price,-17.72886188);close(weekly(a).value,-1.95247939)
  close(weekly(data).value,1.09995166)
  close(weekly(data).price,-15.1675838)
  assert.equal(weekly(data).rawStart[0],'2026-12-11')
  assert.equal(weekly(a).rawEnd[0],'2026-12-16')
  assert.equal(weekly(data).rawEnd[0],'2026-12-18')
  assert.equal(a.quotes.cl.usd.at(-2)[0],'2026-12-15')
  assert.equal(data.income.events.EWZ.at(-1).amount,.968988)
  assert.equal(data.income.events.chb[0].currency,'CLP')
  assert.equal(comparisons,2*2*4*(12+9+45+11+12))
}
const clone=()=>({year:2026,checked:example.checked,quotes:{asia:structuredClone(example)},errors:[],income:{events:{asia:evt},issues:[],checked:example.checked}})
for(const change of [t=>delete t.income,t=>delete t.income.events.asia,t=>t.income.issues.push('asia'),t=>t.income.checked='2026-12-14T16:00:00Z']){
  const t=clone();change(t);assert(!returns(t,true).quotes.asia);assert(returns(t,false).quotes.asia)
}
assert.equal(reinvested(example,[evt[1],evt[1]]),null)
assert.equal(reinvested(example,[{ex:'2026-12-10',amount:1}]),null)
assert.deepEqual(reinvested(example,[{ex:'2025-12-31',amount:7},{ex:'2026-12-17',amount:3}]).usd,prices)
const problem=clone()
problem.income.events.asia=[]
guard(problem,{...clone(),quotes:{asia:{...example,usd:prices.slice(0,4)}}})
assert(problem.income.issues.includes('asia'))
const corrected=mergePayouts([{ex:'2026-12-15',amount:.968988}],[{ex:'2026-12-15',amount:1.14217}],'2025-12-01','2026-12-16')
assert.equal(corrected[0].amount,.968988)
assert.throws(()=>mergePayouts([],evt,'2026-01-01','2026-12-17'))
const patch=clone()
patch.fx=[['2026-12-11',910]]
patch.quotes.asia.usd[2][1]=99
backfill(patch,'asia',[['2026-12-11',99.95],['2026-12-16',80]],'2026-12-16')
close(patch.quotes.asia.clp[2][1],99.95*910)
close(patch.quotes.asia.usd.at(-1)[1],82.2)
const gap=clone()
gap.quotes.sp=example
gap.quotes.asia.usd=prices.filter(p=>p[0]!=='2026-12-11')
gap.quotes.asia.usd.splice(2,0,['2026-12-10',100])
assert.equal(ranking(gap,'USD','week','assets').find(x=>x.id==='asia').value,null)
const constant=dates.map(d=>[d,100])
assert.deepEqual(magnificent([constant,constant]),constant)
assert.equal(range([['2026-12-10',1],['2026-12-14',1.1]],'week','2026-12-16').first[0],'2026-12-10')
assert.equal(range([['2025-12-31',1],['2026-12-14',1.1]],'day','2026-12-16'),null)
console.log(comparisons,'retornos conciliados en ambas monedas. Controles de reparto, calendario y rebalanceo correctos.')
const cotRows=data.cot?.positions??[]
if(data.cot&&!data.cot.partial){
  assert.equal(new Set(cotRows.map(r=>r.code)).size,11)
  assert.equal(new Set(cotRows.map(r=>r.date)).size,1)
  assert.equal(new Set(cotRows.map(r=>r.previous.date)).size,1)
  for(const p of cotRows){
    assert(p.previous.date<p.date)
    for(const k of ['net','long','short'])assert(Number.isFinite(delta(p,k)))
    close(delta(p,'long')-delta(p,'short'),delta(p,'net'))
  }
  assert.equal(positionCSV(cotRows).split('\r\n').length,12)
}
const mock=(date,long)=>({date,long,short:10,oi:100})
const one=mock('2026-12-16',22),two=mock('2026-12-14',20)
assert.deepEqual(sample([two,one,one,mock('2023-12-15',9),mock('2023-12-16',7),mock('2026-12-30',9)],'2026-12-22'),[one,two,mock('2023-12-16',7)])
assert.deepEqual(sample([one,{...one,long:21}],'2026-12-16'),[])
assert.deepEqual(sample([{...one,oi:0}],'2026-12-16'),[])
close(delta({...one,previous:two},'long'),2)
assert.equal(quantile([one,two,{...one,date:'2026-12-08'}],'long'),75)
console.log('CFTC · Ventana de tres años, informes consecutivos, percentiles y variaciones verificados.')
if(cotRows.some(p=>p.history)&&!data.cot.partial){
  assert(completeHistory(cotRows))
  const files=new Set()
  for(const p of cotRows){
    const obs=p.history
    const sorted=sample(obs,p.date)
    assert.deepEqual(sorted,obs.slice().reverse())
    for(const k of ['long','short','net'])assert.equal(quantile(sorted,k),p.percentiles[k])
    for(const key of Object.keys(windows)){
      const history=inWindow(p,key)
      assert(history.length>1)
      assert.equal(history.at(-1).date,p.date)
      if(key==='3A')assert.deepEqual(history,obs)
      for(const mode of ['both','net']){
        const bytes=cotBook(p,history,mode)
        assert.equal(Buffer.from(bytes.slice(0,2)).toString(),'PK')
        files.add(cotFilename(p,key,mode))
      }
    }
    assert.equal(rebase(p,0),p)
    for(const [i,label] of cotComparisons.entries()){
      if(i===0)continue
      const day=Date.parse(p.date)-parseInt(label)*604800000
      const base=sorted.find(point=>Date.parse(point.date)<=day)
      const compared=rebase(p,i)
      assert.deepEqual(compared.previous,base)
      if(base)close(delta(compared,'net'),100*((p.long-p.short)/p.oi-(base.long-base.short)/base.oi))
    }
  }
  assert.equal(files.size,88)
  const broken=structuredClone(cotRows)
  broken[0].history.splice(3,1)
  assert.equal(completeHistory(broken),false)
  console.log('CFTC · Historial, bases por fecha y 88 gráficos verificados.')
}
const irregular={...one,previous:two,history:[mock('2026-12-08',12),two,one]}
assert.equal(rebase(irregular,1).previous.date,'2026-12-08')
assert.equal(delta(rebase(irregular,2),'net'),null)
assert.equal(inWindow({date:'2024-05-31',history:[{date:'2024-02-28'},{date:'2024-02-29'}]},'3M')[0].date,'2024-02-29')
