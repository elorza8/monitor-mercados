import template from './template.json' with {type:'json'}
import {archive} from './zip.ts'
import {fraction,type Observation,type Position,type Side} from './cot.ts'

const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const serial=(date:string)=>Date.parse(date)/86400000+25569
const row=(i:number,cells:string)=>`<x:row r="${i}" ht="19" customHeight="1">${cells}</x:row>`
function cell(id:string,v:string|number,style=2,formula=''){
  const f=formula?`<x:f>${esc(formula)}</x:f>`:''
  return `<x:c r="${id}" s="${style}" t="${typeof v==='number'?'n':'str'}">${f}<x:v>${esc(String(v))}</x:v></x:c>`
}
const lines:Record<Side,{col:string,label:string,color:string}>={
  long:{col:'G',label:'Largos',color:'155DC5'},
  short:{col:'H',label:'Cortos',color:'C56120'},
  net:{col:'I',label:'Neto',color:'155DC5'}
}

function reference(col:string,values:number[],fmt:string){
  const points=values.map((v,i)=>`<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')
  const range='Crowding!$'+col+'$28:$'+col+'$'+(27+values.length)
  return `<c:numRef><c:f>${range}</c:f><c:numCache><c:formatCode>${fmt}</c:formatCode><c:ptCount val="${values.length}"/>${points}</c:numCache></c:numRef>`
}

function graph(p:Position,data:Observation[],mode:'both'|'net'){
  // Use a date axis because the gap between consecutive reports is not constant.
  const dates=data.map(q=>serial(q.date))
  const days=dates[dates.length-1]-dates[0]
  const monthly=days>95
  const step=monthly?Math.ceil(days/305):days>70?14:days>10?7:1
  const categories=reference('B',dates,'dd/mm/yyyy')
  const sides:Side[]=mode==='net'?['net']:['long','short']
  const series=sides.map((side,i)=>{
    const {col,label,color}=lines[side]
    const values=reference(col,data.map(q=>fraction(q,side)),'0.00%')
    return `<c:ser><c:idx val="${i}"/><c:order val="${i}"/><c:tx><c:v>${label}</c:v></c:tx>
      <c:spPr><a:ln w="28575"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></c:spPr>
      <c:marker><c:symbol val="${dates.length===1?'circle':'none'}"/></c:marker>
      <c:cat>${categories}</c:cat><c:val>${values}</c:val><c:smooth val="0"/></c:ser>`
  }).join('')
  const title=esc(p.name)+(mode==='net'?' · Posición neta':' · Largos y cortos')+' (% del interés abierto)'
  const ticks='<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/>'
  const scale='<c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>'
  return `<?xml version="1.0" encoding="UTF-8"?>
  <c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
    <c:lang val="es-CL"/><c:chart>
      <c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1300" b="1"><a:solidFill><a:srgbClr val="123864"/></a:solidFill></a:rPr><a:t>${title}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>
      <c:plotArea>
        <c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${series}<c:axId val="1"/><c:axId val="2"/></c:lineChart>
        <c:dateAx><c:axId val="1"/>${scale}<c:axPos val="b"/>
          <c:numFmt formatCode="${monthly?'mmm-yy':'dd-mmm'}" sourceLinked="0"/>${ticks}
          <c:crossAx val="2"/><c:crosses val="autoZero"/><c:auto val="0"/><c:baseTimeUnit val="days"/>
          <c:majorUnit val="${step}"/><c:majorTimeUnit val="${monthly?'months':'days'}"/>
        </c:dateAx>
        <c:valAx><c:axId val="2"/>${scale}<c:axPos val="l"/>
          <c:majorGridlines><c:spPr><a:ln w="8000"><a:solidFill><a:srgbClr val="E0E7F0"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>
          <c:numFmt formatCode="0.0%" sourceLinked="0"/>${ticks}<c:crossAx val="1"/><c:crosses val="min"/><c:crossBetween val="midCat"/>
        </c:valAx>
      </c:plotArea>
      <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/>
    </c:chart><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>
  </c:chartSpace>`
}

export function cotBook(p:Position,series:Observation[],mode:'both'|'net'):Uint8Array{
  if(!series.length)throw new Error('Sin observaciones para exportar')
  const files:Record<string,string>={...template}
  const ws='xl/worksheets/sheet1.xml',links='xl/worksheets/_rels/sheet1.xml.rels'
  const source=p.group==='Fondos apalancados'?'TFF-Futures-Only/gpe5-46if':'Disaggregated-Futures-Only/72hh-3qpy'
  const href='https://publicreporting.cftc.gov/Commitments-of-Traders/'+source
  const end=27+series.length
  const labels=['Fecha','Interés abierto','Largos','Cortos','Neto','Largos / IA','Cortos / IA','Neto / IA']
  let body=row(3,cell('B3',p.group+' · CFTC '+p.code)+cell('E3','Desde',7)+cell('F3',serial(series[0].date),16,'B28')+
    cell('G3','Hasta',7)+cell('H3',serial(series[series.length-1].date),16,'B'+end)+cell('I3',series.length===1?'1 informe':series.length+' informes'))
  body+=row(26,cell('B26','Fuente CFTC',8)+cell('C26','Solo futuros · Largos y cortos excluyen spreads · IA = interés abierto total · Neto = largos menos cortos'))
  body+=row(27,labels.map((v,i)=>cell('BCDEFGHI'[i]+27,v,11)).join(''))
  series.forEach((q,i)=>{
    const j=28+i
    body+=row(j,cell('B'+j,serial(q.date),16)+cell('C'+j,q.oi,19)+cell('D'+j,q.long,19)+cell('E'+j,q.short,19)+
      cell('F'+j,q.long-q.short,19,`D${j}-E${j}`)+cell('G'+j,fraction(q,'long'),18,`D${j}/C${j}`)+
      cell('H'+j,fraction(q,'short'),18,`E${j}/C${j}`)+cell('I'+j,fraction(q,'net'),18,`F${j}/C${j}`))
  })
  const merge='<x:mergeCells count="3"><x:mergeCell ref="B2:I2"/><x:mergeCell ref="B3:D3"/><x:mergeCell ref="C26:I26"/></x:mergeCells>'
  const link=`<x:hyperlinks xmlns:r="${rel}"><x:hyperlink ref="B26" r:id="cftc"/></x:hyperlinks>`
  files[ws]=files[ws].replaceAll('width="15.5"','width="18"')
    .replace('{{heading}}',esc('Posicionamiento en futuros · '+p.name)).replace('{{rows}}',body).replace('{{links}}',merge+link)
  files[links]=files[links].replace('</Relationships>',`<Relationship Id="cftc" Type="${rel}/hyperlink" Target="${href}" TargetMode="External"/></Relationships>`)
  files['xl/workbook.xml']=files['xl/workbook.xml'].replace('name="SPX"','name="Crowding"')
  // Style 19 uses custom format 203. Display whole contracts with thousands separators.
  files['xl/styles.xml']=files['xl/styles.xml'].replace('numFmtId="203" formatCode="0.00"','numFmtId="203" formatCode="#,##0"')
  files['xl/drawings/charts/chart1.xml']=graph(p,series,mode)
  return archive(files)
}
