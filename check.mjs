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
import {quantile,fraction} from './cot.ts'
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
for(const q of data.cot?.positions||[])assert(q.n>=100&&q.date<=santiago(new Date(data.checked))&&Object.values(q.percentiles).every(x=>x>=0&&x<=100))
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