import {guard} from './returns.ts'
import {distributions} from './distributions.ts'
import {excelFiles} from './files.ts'
import http from 'node:http'
import {readFile,rename,writeFile} from 'node:fs/promises'
import {refresh} from './provider.ts'
import {reportDay} from './model.ts'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const source='dist/data.json'
let current=JSON.parse(await readFile(source,'utf8'))
let books=excelFiles(current)
let pending
let slot=0
async function update(){
  if(current.paused)return
  if(pending)return pending
  const now=new Date()
  const k=Math.floor(+now/900000)
  if(slot===k)return
  const previous=new Date(current.checked)
  slot=k
  if(Math.floor(+previous/900000)===k&&reportDay(previous)===reportDay(now))return
  pending=refresh(current,now).then(async next=>{
    if(Object.keys(next.quotes).length<12||next.errors.length>=15)throw Error('Faltan cotizaciones. Se conserva el último corte.')
    next.income=await distributions(next,current.income)
    guard(next,current)
    await writeFile(source+'.tmp',JSON.stringify(next))
    await rename(source+'.tmp',source)
    current=next
    books=excelFiles(current)
    console.log('Consulta',next.checked,'Series con rezago',next.errors)
  }).catch(e=>{console.warn(e.message);slot=0}).finally(()=>{pending=undefined})
  return pending
}
const server=http.createServer(async (req,res)=>{
  const path=req.url.split('?')[0]
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(path==='/data.json'){
    await update()
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify(current))
  }
  if(path.startsWith('/excel/')){
    const file=path.slice(7)
    const get=books.get(file)
    if(get){
      res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.setHeader('Content-Disposition','inline; filename="'+file+'"')
      return res.end(get())
    }
  }
  if(path==='/'||path==='/index.html'){
    res.setHeader('Content-Type','text/html; charset=utf-8')
    return res.end(await readFile('dist/index.html'))
  }
  res.writeHead(404);res.end()
})
server.listen(Number(process.env.PORT)||0,'127.0.0.1',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/'
  console.log('Monitor local',url)
  if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',[url],{windowsHide:true})
  void update()
  setInterval(()=>void update(),30000)
})
