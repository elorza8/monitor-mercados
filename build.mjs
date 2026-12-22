import {excelFiles} from './files.ts'
import {build} from 'esbuild'
import {mkdir,writeFile,readFile,copyFile} from 'node:fs/promises'
const {outputFiles}=await build({entryPoints:['entry.tsx'],minify:true,write:false,bundle:true,charset:'utf8',platform:'browser',target:'es2022',jsx:'automatic',legalComments:'inline'})
const js=outputFiles[0].text.replaceAll('</script','<\\/script')
const font=(await readFile('inter.woff2')).toString('base64')
const favicon=(await readFile('favicon.svg')).toString('base64')
const css=(await readFile('globals.css','utf8')).replace('/inter.woff2','data:font/woff2;base64,'+font).replace('url(/world.svg)','none')+'\n'+(await Promise.all(['pulse.css','matrix.css','trends.css'].map(f=>readFile(f,'utf8')))).join('\n')
const html='<!DOCTYPE html><html lang="es-CL"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SIGAL · Monitor geográfico</title><link rel="icon" href="data:image/svg+xml;base64,'+favicon+'"><style>'+css+'</style></head><body><div id="root"></div><script>'+js+'</script></body></html>'
await mkdir('dist',{recursive:true})
await writeFile('dist/index.html',html)
await copyFile('inter-license.txt','dist/inter-license.txt')
await copyFile('seed.json','dist/data.json')
const books=excelFiles(JSON.parse(await readFile('dist/data.json','utf8')))
await mkdir('dist/excel',{recursive:true})
for(const [name,get] of books)await writeFile('dist/excel/'+name,get())
console.log(books.size,'libros preparados para Excel')
console.log('Monitor generado en dist/index.html')
