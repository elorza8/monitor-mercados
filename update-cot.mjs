// One manual update of CFTC positions. Price snapshots and their schedule stay untouched.
import {readFile,writeFile,rename} from 'node:fs/promises'
import {positions,completeHistory} from './cot.ts'
const file=new URL('./seed.json',import.meta.url)
const original=await readFile(file,'utf8')
const data=JSON.parse(original)
const result=await positions(data.cot,new Date())
if(result.partial||!completeHistory(result.positions)){
  throw Error('Faltan informes comparables de la CFTC. Se conserva el corte anterior.')
}
if(await readFile(file,'utf8')!==original)throw Error('El archivo cambió durante la consulta.')
const temp=new URL('./seed-cot.tmp',import.meta.url)
await writeFile(temp,JSON.stringify({...data,cot:result})+'\n',{flag:'wx'})
await rename(temp,file)
const first=result.positions[0]
console.log('CFTC',first.date,'frente a',first.previous.date,'·',result.positions.length,'futuros ·',first.n,'informes por futuro')
