import template from './template.json' with {type:'json'}
import {archive} from './zip.ts'
import {scaleFor, type Report} from './data.ts'

const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const cell=(id:string,v:string|number,style=2,f='')=>'<x:c r="'+id+'" s="'+style+'" t="'+(typeof v==='string'?'str':'n')+'">'+(f?'<x:f>'+esc(f)+'</x:f>':'')+'<x:v>'+esc(String(v))+'</x:v></x:c>'
const row=(i:number,cells:string)=>'<x:row r="'+i+'" ht="14" customHeight="1">'+cells+'</x:row>'
const date=(s:string)=>Date.parse(s)/86400000+25569
const span=(col:string,n:number)=>'$'+col+'$28:$'+col+'$'+(27+n)
const rep=(s:string,i:number)=>s.replace(/(drawing|sheet|chart)1\.xml/g,(_,kind)=>kind+i+'.xml')
const drawing='xl/drawings/drawing1.xml',chart='xl/drawings/charts/chart1.xml',ws='xl/worksheets/sheet1.xml',wsRel='xl/worksheets/_rels/sheet1.xml.rels',drawRel='xl/drawings/_rels/drawing1.xml.rels'
function worksheet(r:Report){
  const n=27+r.rows.length
  const head=r.label+' en '+r.cur+' ('+r.year+')'
  let body=row(3,cell('B3',r.tab)+cell('C3',r.instrument.ticker)+cell('F3','YTD',7)+cell('G3',r.latest.ytd,6,'E'+n)+cell('H3',date(r.latest.date),16,'C'+n)+(r.lag?cell('I3','Con rezago'):''))
  body+=row(26,cell('B26','Fuente')+cell('C26',r.instrument.id==='mag'?'Metodología':'Historial',8)+(r.other?cell('G26','Referencia')+cell('H26',r.other.ticker.split(' ')[0],8):''))
  const labels=['Mes','Fecha','Nivel '+r.cur,'YTD','Base 100',...(r.other?['Fecha ref.','Ref. '+r.cur,'Base 100 ref.']:[])]
  body+=row(27,labels.map((label,i)=>cell('BCDEFGHI'[i]+'27',label,11)).join(''))
  r.rows.forEach((p,i)=>{
    const j=i+28
    let cells=cell('B'+j,p.label)+cell('C'+j,date(p.date),16)+cell('D'+j,p.value,17)
    cells+=cell('E'+j,p.ytd,18,'IFERROR(D'+j+'/D$28-1,"n.a.")')
    cells+=cell('F'+j,(p.ytd+1)*100,19,'IFERROR((1+E'+j+')*100,"n.a.")')
    if(p.refDate&&p.refLevel!==undefined&&p.refValue!==undefined)
      cells+=cell('G'+j,date(p.refDate),16)+cell('H'+j,p.refValue,17)+cell('I'+j,p.refLevel,19,'IFERROR(H'+j+'/H$28*100,"n.a.")')
    body+=row(j,cells)
  })
  const links='<x:hyperlinks xmlns:r="'+rel+'">'+r.sources.map((_,i)=>'<x:hyperlink ref="'+(i?'H26':'C26')+'" r:id="src'+i+'"/>').join('')+'</x:hyperlinks>'
  return template[ws].replace('{{heading}}',esc(head)).replace('{{rows}}',body).replace('{{links}}',links)
}
function cache(values:(string|number|undefined)[]){
  return '<c:ptCount val="'+values.length+'"/>'+values.map((v,i)=>v===undefined?'':'<c:pt idx="'+i+'"><c:v>'+esc(String(v))+'</c:v></c:pt>').join('')
}
function graph(r:Report){
  const data=r.rows
  const {digits,start,ticks}=scaleFor(r)
  const minimum=Math.max(0,start-(ticks[1]-ticks[0]))
  const fmt='#,##0'+(digits?'.'+'0'.repeat(digits):'')
  let index=0
  const ns='xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
  const title='<c:spPr '+ns+'><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="164BA6"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>'
  return template[chart]
    .replace('en-US','es-CL')
    .replace(/<c:title>.*?<\/c:title>/,s=>s
      .replace('S&amp;P 500 en USD','&#160;&#160;&#160;'+esc(r.title)+'&#160;&#160;&#160;')
      .replaceAll('sz="1350">','sz="1300"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>')
      .replace('<c:txPr>',title+'<c:txPr>'))
    .replace(/<c:ser>.*?<\/c:ser>/g,s=>{
      const secondary=!!index++
      if(secondary&&!r.other)return ''
      const col=secondary?'I':r.other?'F':'D'
      return s.replace(/<c:tx>.*?<\/c:tx>/,'<c:tx><c:v>'+esc(secondary?r.reference:r.label)+'</c:v></c:tx>')
        .replace(/<c:cat>.*?<\/c:cat>/,()=>'<c:cat><c:strRef><c:f>\''+r.tab+'\'!'+span('B',data.length)+'</c:f><c:strCache>'+cache(data.map(p=>p.label))+'</c:strCache></c:strRef></c:cat>')
        .replace(/<c:val>.*?<\/c:val>/,()=>'<c:val><c:numRef><c:f>\''+r.tab+'\'!'+span(col,data.length)+'</c:f><c:numCache><c:formatCode>#,##0.00</c:formatCode>'+cache(data.map(p=>secondary?p.refLevel:p.level))+'</c:numCache></c:numRef></c:val>')
        .replace('15658A',r.other?'173E68':'15658A')
    })
    .replace(/<c:majorGridlines>.*?<\/c:majorGridlines>/,'')
    .replace('CCCCCC','E3E8ED').replace('val="dash"','val="solid"')
    .replace('<c:tickLblPos val="nextTo" />','<c:tickLblPos val="low" />')
    .replace(/<c:catAx>.*?<\/c:catAx>/,s=>s.replace('<a:bodyPr ','<a:bodyPr rot="-2700000" '))
    .replace('formatCode="#,##0.00"','formatCode="'+fmt+'"')
    .replace(/<c:valAx>.*?<\/c:scaling>/,s=>s.replace('</c:scaling>','<c:min val="'+minimum+'"/></c:scaling>'))
    .replace(/<c:legend>.*?<\/c:legend>/,s=>r.other?s:'')
    .replace(/<c:(catAx|valAx)>.*?<\/c:\1>/g,s=>s.replace('<c:txPr>','<c:spPr '+ns+'><a:ln><a:noFill/></a:ln></c:spPr><c:txPr>'))
    .replace('D9D9D9','FFFFFF')
}
export function workbook(reports:Report[]){
  if(!reports.length)throw Error('Sin datos')
  const files:Record<string,string>={}
  for(const name of ['xl/styles.xml','xl/theme/theme1.xml','xl/sharedStrings.xml','_rels/.rels'] as const)files[name]=template[name]
  const repeat=(fn:(r:Report,i:number)=>string)=>reports.map((r,i)=>fn(r,i+1)).join('')
  files['xl/workbook.xml']=template['xl/workbook.xml'].replace(/<x:sheet .*?\/>/,()=>repeat((r,i)=>'<x:sheet xmlns:r="'+rel+'" name="'+r.tab+'" sheetId="'+i+'" r:id="sheet'+i+'"/>'))
  files['xl/_rels/workbook.xml.rels']=template['xl/_rels/workbook.xml.rels'].replace(/<Relationship Type="[^"]+\/worksheet"[^>]+\/>/,()=>repeat((_,i)=>'<Relationship Type="'+rel+'/worksheet" Target="/xl/worksheets/sheet'+i+'.xml" Id="sheet'+i+'"/>'))
  files['[Content_Types].xml']=template['[Content_Types].xml'].replace(/<Override PartName="[^"]+1\.xml"[^>]*\/>/g,match=>match.includes('theme')?match:repeat((_,i)=>rep(match,i)))
  reports.forEach((r,j)=>{
    const i=j+1
    files[rep(ws,i)]=worksheet(r)
    files[rep(chart,i)]=graph(r)
    files[rep(drawing,i)]=template[drawing]
    files[rep(drawRel,i)]=rep(template[drawRel],i)
    files[rep(wsRel,i)]=rep(template[wsRel],i).replace('</Relationships>',r.sources.map((url,k)=>'<Relationship Id="src'+k+'" Type="'+rel+'/hyperlink" Target="'+esc(url)+'" TargetMode="External"/>').join('')+'</Relationships>')
  })
  return archive(files)
}

import type {Ranked} from './rank.ts'

// Horizontal native Excel chart, linked directly to the editable cells below it.
export function rankingBook(input:Ranked[],title:string,cur:string){
  const list=input.filter(r=>r.first&&r.last&&r.value!==null)
  if(!list.length)throw Error('Sin precios comparables')
  const dual=!!list[0].refSymbol,anchor=Math.max(24,4+Math.ceil(list.length*(dual?2.4:2.1)))
  const first=anchor+4,last=first+list.length-1
  const files:Record<string,string>={...template}
  files['xl/workbook.xml']=files['xl/workbook.xml'].replace('name="SPX"','name="Ranking"')
  files[drawing]=files[drawing].replace('<xdr:row>24','<xdr:row>'+anchor)
  const header=['Mercado','Referencia','Inicio',(title.includes('con repartos')?'Base ajust. ':'Nivel ')+cur,'Última fecha','Nivel '+cur,'Retorno',dual?'ETF ref.':'Estado',...(dual?['Retorno ref.','Dif. (pp)']:[])]
  let body=row(3,cell('B3',title.includes('con repartos')?'ETF con reinversión bruta en fecha ex. Ver conciliación y pagos bajo el ranking.':'SIGAL · Rendimientos referenciales · Fuentes en Metodología'+(list.some(r=>r.lag)?' · Series con rezago':'')))
  body+=row(first-1,header.map((h,i)=>cell('BCDEFGHIJK'[i]+(first-1),h,11)).join(''))
  for(const [i,r] of list.entries()){
    const j=first+i
    let cells=cell('B'+j,r.name)+cell('C'+j,r.symbol)+cell('D'+j,date(r.first![0]),16)+cell('E'+j,r.first![1],17)
      +cell('F'+j,date(r.last![0]),16)+cell('G'+j,r.last![1],17)+cell('H'+j,r.value!/100,18,'G'+j+'/E'+j+'-1')
    if(dual){
      cells+=cell('I'+j,r.refSymbol)
      if(r.ref!==null)cells+=cell('J'+j,r.ref/100,18)+cell('K'+j,r.value!-r.ref,19,'(H'+j+'-J'+j+')*100')
    }else cells+=cell('I'+j,r.note)
    body+=row(j,cells)
  }
  const audit=last+4
  body+=row(audit-1,cell('B'+(audit-1),'Conciliación · '+cur+' · Los índices y futuros se mantienen según su serie de origen.',7))
  const cols=['Mercado','Método','Inicio real','Final real','Serie original','Reinversión','Efecto (pp)','Repartos']
  body+=row(audit,cols.map((h,i)=>cell('BCDEFGHI'[i]+audit,h,11)).join(''))
  for(const [i,r] of list.entries()){
    const j=audit+1+i
    let cells=cell('B'+j,r.name)+cell('C'+j,r.method)+cell('D'+j,r.rawStart![1],17)+cell('E'+j,r.rawEnd![1],17,'G'+(first+i))
      +cell('F'+j,r.price!/100,18,'E'+j+'/D'+j+'-1')
    if(r.method==='ETF'){
      if(r.total!==null)cells+=cell('G'+j,r.total/100,18,title.includes('con repartos')?'H'+(first+i):'')+cell('H'+j,r.impact!,19,'(G'+j+'-F'+j+')*100')
      cells+=cell('I'+j,r.payouts.length)
    }
    body+=row(j,cells)
  }
  let at=audit+list.length+3
  const cash=list.flatMap(r=>r.payouts.map(event=>({r,event})))
  if(cash.length){
    body+=row(at,['Referencia','Fecha ex','Pago','Moneda','Monto por cuota','Precio ex','Factor'].map((h,i)=>cell('BCDEFGH'[i]+at,h,11)).join(''))
    for(const {r,event:p} of cash){
      const j=++at
      body+=row(j,cell('B'+j,r.symbol)+cell('C'+j,date(p.ex),16)+(p.pay?cell('D'+j,date(p.pay),16):'')+
        cell('E'+j,p.currency??'USD')+cell('F'+j,p.amount)+
        (p.close?cell('G'+j,p.close,17)+cell('H'+j,1+p.amount/p.close,2,'1+F'+j+'/G'+j):''))
    }
  }
  for(const r of input.filter(x=>x.value===null)){
    const j=++at
    body+=row(j,cell('B'+j,r.name)+cell('C'+j,r.symbol)+cell('D'+j,r.note||'Sin datos comparables'))
  }
  files[ws]=files[ws].replace('{{heading}}',esc(title)).replace('{{rows}}',body).replace('{{links}}','')
    .replace('width="15.5"','width="31"').replace('width="15.5"','width="23"')
    .replace('</x:cols>','<x:col min="10" max="11" width="17" customWidth="1"/></x:cols>')
  function link(col:string){return 'Ranking!$'+col+'$'+first+':$'+col+'$'+last}
  function bars(i:number,name:string,color:string){
    const values=list.map(r=>i?(r.ref===null?undefined:r.ref/100):r.value!/100)
    return '<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx><c:v>'+esc(name)+'</c:v></c:tx>'
      +'<c:spPr><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr>'
      +'<c:invertIfNegative val="0"/><c:cat><c:strRef><c:f>'+link('B')+'</c:f><c:strCache>'+cache(list.map(r=>r.name))+'</c:strCache></c:strRef></c:cat>'
      +'<c:val><c:numRef><c:f>'+link(i?'J':'H')+'</c:f><c:numCache><c:formatCode>0.00%</c:formatCode>'+cache(values)+'</c:numCache></c:numRef></c:val></c:ser>'
  }
  const font='<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1100"><a:solidFill><a:srgbClr val="56667D"/></a:solidFill><a:latin typeface="Calibri"/></a:defRPr></a:pPr><a:endParaRPr lang="es-CL"/></a:p></c:txPr>'
  const ticks='<c:majorTickMark val="none"/><c:minorTickMark val="none"/>'
  files[chart]='<?xml version="1.0" encoding="UTF-8"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><c:lang val="es-CL"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>'
    +'<c:barChart><c:barDir val="bar"/><c:grouping val="clustered"/><c:varyColors val="0"/>'
    +bars(0,dual?'Equiponderado':'Retorno','233CF5')+(dual?bars(1,'Capitalización','A3B5CD'):'')
    +'<c:gapWidth val="'+(dual?75:185)+'"/><c:overlap val="0"/><c:axId val="1"/><c:axId val="2"/></c:barChart>'
    +'<c:catAx><c:axId val="1"/><c:scaling><c:orientation val="maxMin"/></c:scaling><c:delete val="0"/><c:axPos val="l"/>'+ticks+'<c:tickLblPos val="low"/><c:spPr><a:ln w="9500"><a:solidFill><a:srgbClr val="C4CDDC"/></a:solidFill></a:ln></c:spPr>'+font+'<c:crossAx val="2"/><c:crosses val="autoZero"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:tickLblSkip val="1"/></c:catAx>'
    +'<c:valAx><c:axId val="2"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="0.0%" sourceLinked="0"/>'+ticks+'<c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>'+font+'<c:crossAx val="1"/><c:crosses val="max"/><c:crossBetween val="between"/></c:valAx></c:plotArea>'
    +(dual?'<c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>':'')+'<c:plotVisOnly val="1"/></c:chart><c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></c:spPr></c:chartSpace>'
  return archive(files)
}
