import {guard} from './returns.ts'
import {distributions} from './distributions.ts'
import {cloud} from './cloud.ts'
import {refresh} from './provider.ts'
import {performance} from './model.ts'
import {writeFile,readFile} from 'node:fs/promises'
const file='seed.json'
let last=await readFile(file,'utf8').then(JSON.parse).catch(()=>undefined)
// Use the last successful public build as the fallback, including for monthly IPSA history.
if(process.env.PREVIOUS_SITE){
  try{
    const base=new URL(process.env.PREVIOUS_SITE)
    if(base.protocol!=='https:')throw Error('Se requiere https')
    const response=await fetch(base.href.replace(/\/$/,'')+'/data.json',{signal:AbortSignal.timeout(10000),redirect:'error'})
    if(response.ok){
      const candidate=await response.json()
      if(candidate?.quotes?.cl?.clp?.length&&candidate.checked>last.checked&&Date.parse(candidate.checked)<=Date.now())last={...candidate,income:candidate.income??last.income}
    }
  }catch{console.log('Se usa el corte incluido en el proyecto.')}
}
const data=process.env.GITHUB_ACTIONS==='true'?await cloud(last):await refresh(last)
data.income=await distributions(data,last?.income)
guard(data,last)
console.log('Repartos pendientes',data.income.issues)
console.log('Consultadas',Object.keys(data.quotes).length,'Con rezago',data.errors)
for(const [id,v] of Object.entries(data.quotes).slice(0,12))console.log(id,v.usd[0],v.usd.at(-1),performance(v.usd)?.toFixed(2))
if(Object.keys(data.quotes).length>=12&&data.errors.length<15)await writeFile(file,JSON.stringify(data)+'\n')
else if(process.env.GITHUB_ACTIONS==='true'&&last?.checked){
  console.warn('::warning::Los proveedores no respondieron en este corte. Se mantiene la fecha del último corte validado.')
  await writeFile(file,JSON.stringify({...last,errors:[...new Set([...last.errors,...data.errors])]})+'\n')
}else process.exitCode=1
