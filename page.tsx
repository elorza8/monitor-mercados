'use client'
import {useMemo,useCallback,useEffect,useRef,useState} from 'react'
import {ArrowDownUp,BookOpen,ChevronRight,Clock3,Download,RefreshCw,Search,X,Info,Check,ChevronDown,ChevronUp} from 'lucide-react'
import {markets,performance,santiago,reportDay, type Snapshot,type Currency,type Market,type Point} from './model'
import {report} from './data'
import {archiveOf,cashSource,returns,etfLabel} from './returns'
import {Positions} from './positions'
import {Pulse} from './pulse'
import {SnapshotContext,ViewSwitch,ExcelLinks,Compare,ReportCard} from './reports'
import seed from './seed.json'
import {Chart,Emblem,date,number,percent,tone} from './visuals'

const groups=['Todos',...new Set(markets.map(m=>m.type))]
const plain=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const localTime=(iso:string)=>new Date(iso).toLocaleTimeString('es-CL',{timeZone:'America/Santiago',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
type Prefs={main:Currency,individual:Record<string,Currency>}
const defaults:Prefs={main:'USD',individual:{}}
function Toggle({name,active,change}:{name:string,active?:Currency,change:(v:Currency)=>void}){
  return <div role="group" className="toggle" aria-label={name}>{(['USD','CLP'] as Currency[]).map(c=><button key={c} aria-label={name+' en '+c} aria-pressed={active===c} onClick={e=>{e.stopPropagation();change(c)}}>{c}</button>)}</div>
}
function Method(){
  return <div className="method">
    <h2 id="dialogTitle">Metodología</h2>
    <h3>Rendimiento acumulado (YTD)</h3>
    <p>Comparamos la última observación disponible, que puede ser provisional durante la sesión, con el último cierre del año pasado. Calculamos (cierre final ÷ cierre inicial − 1) × 100. Cada mercado puede tener fechas distintas.</p>
    <h3>Distribuciones de ETF</h3>
    <p>«Con repartos» incluye dividendos y ganancias de capital distribuidas por los ETF que cotizan en EE.UU. En la fecha ex se asume reinversión bruta al cierre, sin impuestos ni comisiones. El retorno diario es (precio final + reparto por cuota) ÷ precio anterior − 1. Para conservar el precio más reciente, se ajustan los niveles históricos. Durante el día ex, el precio de reinversión es provisional.</p>
    <p>«Solo precio» excluye estos pagos. El precio ex y el monto se expresan en la moneda del fondo. Se aplica el mismo factor en ambas vistas. Los índices, las materias primas y la canasta de siete acciones mantienen sus series de origen. El IPSA ya incorpora dividendos. Los datos de distribuciones se consultan en <a href="https://www.ishares.com/us/products/239629/" target="_blank" rel="noreferrer">iShares para EEMA</a> y <a href="https://stockanalysis.com/etf/eema/dividend/" target="_blank" rel="noreferrer">Stock Analysis</a> y pueden tener rezago.</p>
    <h3>Conversión de moneda</h3>
    <p>Para expresar una serie en pesos multiplicamos cada nivel en USD por el tipo de cambio USD/CLP de esa fecha. Dividimos el IPSA y el ETF de bonos chilenos en pesos por ese mismo tipo de cambio para verlo en dólares. MSCI Europe se convierte de euros a dólares con EUR/USD. Si falta una cotización cambiaria usamos la anterior, con un máximo de cinco días.</p>
    <p>La opción general cambia todas las filas. El ranking y el mapa mantienen una sola moneda para que los retornos sean comparables. Puedes cambiar la moneda de cada fila de la tabla y de los reportes individuales. Las preferencias se guardan en este navegador.</p>
    <h3>Series y fuentes</h3>
    <p>En la web las actualizaciones provienen de <a href="https://www.cnbc.com/markets/" target="_blank" rel="noreferrer">CNBC</a> y <a href="https://www.elmercurio.com/inversiones/herramientas/indices.aspx" target="_blank" rel="noreferrer">El Mercurio Inversiones</a>. La canasta de los siete usa también datos históricos de Stock Analysis. El historial inicial y la versión local usan precios de <a href="https://finance.yahoo.com/" target="_blank" rel="noreferrer">Yahoo Finance</a> y del <a href="https://datosmacro.expansion.com/bolsa/chile" target="_blank" rel="noreferrer">IPSA en Datosmacro</a>. El selector de repartos cubre los ETF de EE.UU. y el de bonos chilenos. Las demás referencias conservan su metodología. El IPSA es una serie de retorno bruto. Se complementa con la última lectura de MSCI IPSA GRTR. Para bonos chilenos se utiliza el ETF <a href="https://singularam.cl/etf/chile-corporativo/" target="_blank" rel="noreferrer">Singular Chile Corporativo</a>, de deuda corporativa en UF. No representa toda la renta fija chilena. El DXY se trata como una exposición en USD. Oro y WTI usan series continuas de futuros, que pueden diferir de los contratos genéricos de Bloomberg.</p>
    <p>Los Magníficos 7 son una estimación con base 100 en USD. Se ponderan por igual GOOGL, AMZN, AAPL, META, MSFT, NVDA y TSLA al cierre del segundo miércoles de marzo, junio, septiembre y diciembre, según la <a href="https://assets.bbhub.io/professional/sites/10/Bloomberg-Magnificent-7-Index-Methodology.pdf" target="_blank" rel="noreferrer">metodología de referencia de Bloomberg</a>. Puede diferir de BM7P.</p>
    <h3>Gráficos de reporte</h3><p>Cada punto muestra el último valor disponible del mes. La comparación parte en 100 al cierre del año anterior y utiliza la moneda del instrumento principal para ambas líneas. Las fechas exactas de las dos series aparecen en Excel. Cada descarga contiene los datos de ese momento.</p>
    <h3>Mapa, ranking y sectores</h3><p>La semana del corte compara la última observación de la semana con el último cierre de la semana previa, normalmente el viernes. Los festivos siguen el calendario de cada mercado. Semana anterior usa los dos cortes previos al lunes. Última sesión compara las dos observaciones más recientes. Si faltan datos comparables se muestra un guion. Las fechas y referencias exactas están en el ranking y en Excel.</p>
    <p>El mapa muestra mercados bursátiles, con el S&amp;P 500 para EE.UU., IPSA para Chile y ETF en dólares para los demás. Pueden diferir de los índices locales. Las regiones usan referencias propias. Los <a href="https://www.ssga.com/us/en/individual/capabilities/equities/sector-investing/select-sector-etfs" target="_blank" rel="noreferrer">sectores del S&amp;P 500</a> se aproximan con ETF de State Street. Comparamos ETF equiponderados de Invesco con SPY y los ETF sectoriales para las mismas fechas. La diferencia se expresa en puntos porcentuales.</p>
    <h3>Controles de calidad</h3><p>Solo se usan repartos cuya fecha ex sea posterior a la base y no posterior al corte. Se excluye el retorno ajustado si faltan datos del pago o del cierre ex. Los precios históricos de los ETF ya reflejan los desdoblamientos. Los rebalanceos internos del fondo quedan en su cotización. En un corte nuevo, un salto diario de al menos 10% después de ajustar los repartos de un ETF se marca para revisión.</p>
    <p>En el corte histórico de diciembre de 2026 los cierres del IPSA del 14 al 18 se completaron con <a href="https://www.df.cl/mercados/bolsa-monedas/bolsas-hoy-8rbxr" target="_blank" rel="noreferrer">Diario Financiero</a>. La comparación intradiaria conserva las últimas cotizaciones disponibles al mediodía del 16. El informe de posiciones tiene su propia fecha de referencia.</p>
    <h3>Posiciones en futuros</h3>
    <p>Usamos los informes de la CFTC de fondos apalancados en futuros financieros y gestores de dinero en materias primas. El neto equivale a los contratos largos menos los cortos. Para comparar mercados dividimos cada saldo por el interés abierto del contrato. Una caída del interés abierto puede elevar esta proporción aunque las posiciones se mantengan.</p>
    <p>El percentil compara el último corte con las observaciones anteriores de tres años y cuenta la mitad de los empates. El gráfico permite acortar la ventana sin cambiar ese percentil. Para los cambios a una o más semanas buscamos el último informe en la fecha objetivo o antes. Los días exactos aparecen en la tabla.</p>
    <h3>Frecuencia</h3><p>Durante la pausa se muestran cortes históricos sin consultas automáticas. Con la actualización habilitada, la página consulta los datos cada 15 minutos. El servicio local se actualiza mientras está encendido. La tarea para GitHub Pages solicita datos cada 15 minutos de 08 a 19 h de lunes a viernes y todos los días a las 17:00 de Santiago. La frecuencia efectiva depende del servidor y de cada proveedor. Puede haber retrasos. Si una fuente falla se mantiene la última serie disponible, identificada con rezago. El archivo HTML sin conexión solo muestra la instantánea incluida.</p>
    <p>Monitor independiente de carácter informativo. Los códigos identifican las referencias y no implican una conexión a Bloomberg ni el respaldo de una institución financiera. Mapa de Natural Earth.</p>
  </div>
}
export default function Page(){
  useEffect(()=>{
    if(['#comparador','#detalle','#mercados'].includes(location.hash))document.getElementById(location.hash.slice(1))?.scrollIntoView()
  },[])
  const [current,setData]=useState(seed as unknown as Snapshot)
  const [intraday,chooseCut]=useState(false)
  const raw=useMemo(()=>intraday?archiveOf(current)??current:current,[current,intraday])
  const [includeIncome,setIncome]=useState(true)
  const data=useMemo(()=>returns(raw,includeIncome),[raw,includeIncome])
  const [prefs,setPrefs]=useState<Prefs>(defaults)
  const [search,setSearch]=useState('')
  const [filter,setFilter]=useState('Todos')
  const [sort,setSort]=useState(0)
  const [gallery,setGallery]=useState(false)
  const [compare,setCompare]=useState('')
  const [detailRef,setDetailRef]=useState('')
  const [monthly,setMonthly]=useState(false)
  const [selected,select]=useState<string|null>(null)
  const [loading,setLoading]=useState(false)
  const [failed,setFailed]=useState(false)
  const [note,setNote]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  const busy=useRef(false)
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const update=useCallback(async(manual=false)=>{
    if(busy.current)return
    if(location.protocol==='file:'){
      if(manual){
        setNote('Abre el monitor con el iniciador para consultar datos nuevos.')
        if(timer.current)clearTimeout(timer.current)
        timer.current=setTimeout(()=>setNote(''),4000)
      }
      return
    }
    setLoading(true);busy.current=true
    let message=''
    try{
      const r=await fetch('./data.json?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(60000)})
      if(!r.ok)throw Error()
      const next:Snapshot=await r.json()
      if(!next?.quotes||!next.year||!Number.isFinite(Date.parse(next.checked)))throw Error()
      setData(old=>old.checked<=next.checked?next:old);setFailed(false)
      message=next.errors.length?'Hay series con rezago':'Última consulta revisada'
    }catch{setFailed(true);message='Sin conexión. Se mantienen los datos guardados.'}
    finally{busy.current=false;setLoading(false)}
    if(manual){
      setNote(message)
      if(timer.current)clearTimeout(timer.current)
      timer.current=setTimeout(()=>setNote(''),3500)
    }
  },[])
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem('sigal.prefs')||'null')
      if(saved?.individual&&['USD','CLP'].includes(saved.main))setPrefs(saved)
    }catch{}
    if(current.paused)return
    void update()
    let day=reportDay(new Date()),last=Math.floor(Date.now()/900000)
    function checkTime(){
      const next=reportDay(new Date())
      if(next!==day||Math.floor(Date.now()/900000)!==last){day=next;last=Math.floor(Date.now()/900000);void update()}
    }
    const interval=setInterval(checkTime,30000)
    document.addEventListener('visibilitychange',checkTime)
    return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',checkTime);if(timer.current)clearTimeout(timer.current)}
  },[update,current.paused])
  useEffect(()=>{if(selected)dialog.current?.showModal()},[selected])
  function save(next:Prefs){
    setPrefs(next)
    try{localStorage.setItem('sigal.prefs',JSON.stringify(next))}catch{}
  }
  function choose(m:Market,c:Currency){
    save({...prefs,individual:{...prefs.individual,[m.id]:c}})
  }
  const all=markets.map(m=>{
    const cur=prefs.individual[m.id]||prefs.main
    const quote=data.quotes[m.id]
    const points:Point[]=(cur==='USD'?quote?.usd:quote?.clp)??[]
    return {...m,points,cur,ytd:performance(points),base:points[0],last:points.at(-1),warning:data.errors.includes(m.id)}
  })
  const rows=all.filter(m=>(filter==='Todos'||m.type===filter)&&plain([m.name,m.ticker,m.region,m.symbol,m.type,m.id==='mag'?'Bloomberg Magnificent 7':''].join(' ')).includes(plain(search.trim())))
  if(sort)rows.sort((a,b)=>a.ytd==null?1:b.ytd==null?-1:sort*(a.ytd-b.ytd))
  const detail=all.find(m=>m.id===selected)
  const benchmark=gallery?compare:''
  const charts=rows.map(m=>({m,r:report(data,m,benchmark)}))
  const available=charts.filter(item=>item.r).map(item=>item.m)
  const single=detail?report(data,detail,detailRef):null
  const payouts=detail?raw.income?.events[detail.id]?.filter(p=>p.ex>(detail.base?.[0]??'')&&p.ex<=(detail.last?.[0]??'')):null
  const fx=data.fx.at(-1)
  const now=new Date()
  const stamp=santiago(now),hour=Number(localTime(now.toISOString()).slice(0,2))
  const marketHours=![0,6].includes(new Date(stamp).getUTCDay())&&hour>=9&&hour<20
  const old=Date.now()-Date.parse(data.checked)>(marketHours?3600000:86400000)
  const stale=failed||(!raw.paused&&old)||data.errors.length>0
  function exportCSV(){
    const output=[['Tratamiento ETF','Región o activo','Instrumento','Referencia','Moneda','Fecha inicial',data.reinvest?'Inicio ajustado para ETF':'Inicio','Fecha final','Último','YTD (%)','Estado'],...rows.map(m=>[etfLabel(data),m.region,m.name,m.ticker,m.cur,m.base?.[0],m.base?number(m.base[1],5).replaceAll('.',''):'',m.last?.[0],m.last?number(m.last[1],5).replaceAll('.',''):'',m.ytd==null?'':number(m.ytd),[m.id==='mag'?'Estimación':'',m.warning?'Con rezago':''].filter(Boolean).join(' ')])]
    const blob=new Blob(['\ufeff'+output.map(a=>a.map(v=>'"'+(v||'').replaceAll('"','""')+'"').join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='SIGAL-YTD-'+santiago(new Date(data.checked))+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
  }
  return <SnapshotContext.Provider value={data}>
    <header id="mercados">
      <nav><div className="wrap bar">
        <div className="brand"><svg width="37" height="34" viewBox="3 7 36 26" aria-hidden><path d="M5 31l6-14h7l-6 14z" fill="#b7f5ff"/><path d="M14 31l9-21h7l-9 21z" fill="#42d0fb"/><path d="M23 31l7-16h7l-7 16z" fill="#538dff"/></svg>SIGAL<span>Mercados</span></div>
        <div className="jump">
          <a href="#mercados">Mercados</a><a href="#comparador">Comparador</a>
          <a href="#crowding" onClick={()=>{const panel=document.querySelector<HTMLDetailsElement>('#crowding');if(panel)panel.open=true}}>Crowding</a>
          <a href="#detalle">Detalle YTD</a>
        </div>
        <div className="actions"><button onClick={()=>select('method')} aria-label="Metodología"><BookOpen size={17}/><span>Metodología</span></button><button onClick={exportCSV} disabled={!rows.length} aria-label="Exportar CSV"><Download size={17}/><span>Exportar CSV</span></button></div>
      </div></nav>
      <div className="wrap mast">
        <div><h1>Monitor geográfico</h1><div className="time"><Clock3 size={15}/>{raw.closed?'Cierre del ':raw.paused?'Corte intradiario del ':'Consulta del '}{date(santiago(new Date(data.checked)),true)}{!raw.closed&&' · '+localTime(data.checked)+' h Santiago'}</div></div>
        <div className="cutControls">{current.archive&&<label className="cutSelect"><span>Corte histórico</span><select aria-label="Corte histórico" value={intraday?'partial':'close'} onChange={e=>chooseCut(e.target.value==='partial')}><option value="close">{date(santiago(new Date(current.checked)))} · Cierre semanal</option><option value="partial">{date(santiago(new Date(current.archive.checked)))} · {localTime(current.archive.checked)} h</option></select></label>}<div className="master"><span>Moneda general</span><Toggle active={prefs.main} name="Todos los instrumentos" change={c=>save({main:c,individual:{}})}/></div></div>
      </div>
    </header>
    <main className="wrap">
      {stale&&<div className="alert" role="status"><Info size={17}/>{failed?'Sin conexión al servidor.':data.errors.length?'No se actualizaron todas las series.':'La consulta tiene más de '+(marketHours?'una hora.':'un día.')} Revisa las fechas de los datos guardados.</div>}
      <Pulse raw={raw} setIncome={setIncome} data={data} cur={prefs.main} loading={loading} update={()=>void update(true)}/>
      <Positions cot={data.cot}/>
      <div className="reportsBar" id="detalle">
        <h2>Detalle YTD</h2>
        <ViewSwitch gallery={gallery} setGallery={setGallery}/>
        <ExcelLinks items={available} compare={benchmark}/>
      </div>
      <div className={'panel'+(gallery?' gallery':'')}>
        <div className="tools">
          <div className="tabs">{groups.map(g=><button aria-pressed={filter===g} key={g} onClick={()=>setFilter(g)}>{g}{g==='Todos'&&<span>{all.length}</span>}</button>)}</div>
          <div className="find">
            <label><Search size={17}/><input type="search" aria-label="Buscar instrumento" placeholder="Buscar instrumento" value={search} onChange={e=>setSearch(e.target.value)}/></label>
            {!raw.paused&&<button disabled={loading} aria-label="Consultar últimos datos" title="Consultar últimos datos" onClick={()=>void update(true)}><RefreshCw size={17} className={loading?'spin':''}/></button>}
          </div>
        </div>
        {gallery&&!!rows.length&&<>
          <div className="galleryOptions"><span>{compare?'Base 100 en la moneda de cada instrumento':'Último valor disponible de cada mes'}</span><Compare value={compare} onChange={setCompare}/></div>
          <div className="cardList">
            {charts.map(({m,r})=>r?<ReportCard key={m.id} r={r} controls={<Toggle active={m.cur} name={m.region} change={c=>choose(m,c)}/>}/>:<div className="empty" key={m.id}>{m.region} aún no tiene suficientes datos.</div>)}
          </div>
        </>}
        {!gallery&&<><div className="grid headings">
          <span>Región o activo</span><span>Instrumento</span><span>{data.reinvest?'Inicio ajustado¹':'Cierre inicial'}</span><span>Último valor</span><span>Evolución YTD</span><span>Moneda</span>
          <button onClick={()=>setSort(sort===-1?1:sort===1?0:-1)} title="Ordenar por rendimiento">YTD {sort===0?<ArrowDownUp size={14}/>:sort===1?<ChevronUp size={15}/>:<ChevronDown size={15}/>}</button>
        </div>
        {rows.map(m=><div className="grid row" key={m.id} onClick={()=>select(m.id)}>
          <button className="region" aria-label={'Ver detalle de '+m.region}><Emblem id={m.id}/><span>{m.region}{m.warning&&<small className="warn">Con rezago</small>}</span></button>
          <div className="name">{m.name}{m.id==='mag'&&<em>Est.</em>}<small>{m.ticker}</small><small className="compactDate">{date(m.last?.[0])}</small></div>
          <div className="price">{m.base?number(m.base[1]):'—'}<small>{date(m.base?.[0],true)}</small></div>
          <div className="price last">{m.last?number(m.last[1]):'—'}<small>{date(m.last?.[0],true)}</small></div>
          <Chart data={m.points} id={m.id}/>
          <Toggle name={m.region} active={m.cur} change={c=>choose(m,c)}/>
          <div className={'result '+tone(m.ytd)}><strong>{percent(m.ytd)}</strong></div>
          <ChevronRight className="more" size={16}/>
        </div>)}</>}
        {!!rows.length&&available.length<rows.length&&<p className="alert">Solo se exportan los instrumentos con suficientes datos para el gráfico.</p>}
        {!rows.length&&<div className="empty">No se encontraron instrumentos.<button onClick={()=>{setSearch('');setFilter('Todos')}}>Limpiar filtros</button></div>}
      </div>
      {data.reinvest&&<div className="etfFoot">¹ El nivel inicial de los ETF refleja los repartos reinvertidos. El último valor corresponde a la cotización.</div>}
      <footer><span>{fx&&<>USD/CLP <b>{number(fx[1])}</b> · {date(fx[0],true)}</>}</span><span>Datos referenciales · Ver fuentes en Metodología</span></footer>
    </main>
    {note&&<div className="toast" role="status">{!stale&&<Check size={18}/>}{note}</div>}
    <dialog ref={dialog} aria-labelledby="dialogTitle" onClose={()=>{select(null);setMonthly(false);setDetailRef('')}} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <article>
        <button className="close" aria-label="Cerrar" onClick={()=>dialog.current?.close()}><X size={20}/></button>
        {selected==='method'?<Method/>:detail&&<>
          <div className="detailhead"><Emblem id={detail.id}/><h2 id="dialogTitle">{detail.region}</h2></div>
          <p>{detail.name} · {detail.ticker}</p>
          <div className="detailtop"><div className={tone(detail.ytd)}><strong>{percent(detail.ytd)}</strong> YTD</div>
            <Toggle name={'Detalle de '+detail.region} active={detail.cur} change={c=>choose(detail,c)}/>
          </div>
          <div className="detailSwitch"><button aria-pressed={!monthly} onClick={()=>setMonthly(false)}>Diario</button><button aria-pressed={monthly} onClick={()=>setMonthly(true)}>Gráfico de reporte</button></div>
          {monthly&&<Compare value={detailRef} onChange={setDetailRef} exclude={detail.id}/>}
          {monthly&&single?<ReportCard r={single} detail/>:!monthly&&detail.points.length>1?<><Chart data={detail.points} id={detail.id} big/><div className="detailExcel"><ExcelLinks items={[detail]}/></div></>:<p>Sin suficientes cierres para el gráfico.</p>}
          <div className="detailbottom"><span>Inicio {payouts?.length&&data.reinvest?'ajustado ':''}en {detail.cur}<b>{detail.base?number(detail.base[1],detail.id==='cl'?5:2):'—'}</b></span><span>Último valor en {detail.cur}<b>{detail.last?number(detail.last[1],detail.id==='cl'?5:2):'—'}</b></span></div>
          {detail.id==='mag'&&<p>Estimación de BM7P con base 100 en USD y ponderaciones iguales al rebalanceo trimestral.</p>}
          {payouts&&<div className="incomeList">
            <h3>Distribuciones por cuota</h3>
            <p>{data.reinvest?'Reinversión bruta desde la fecha ex.':'Los repartos están excluidos del retorno.'} En {detail.cur}, el YTD solo por precio es <b>{percent(performance(raw.quotes[detail.id][detail.cur==='USD'?'usd':'clp']))}</b>.</p>
            {[...payouts].reverse().map(p=><div key={p.ex}><span>Ex {date(p.ex,true)}</span><b>{p.currency??'USD'} {number(p.amount,6)}</b>{p.pay&&<span>Pago {date(p.pay,true)}</span>}</div>)}
            <a target="_blank" rel="noreferrer" href={cashSource(detail.id)}>Historial de distribuciones de {detail.symbol}</a>
          </div>}
          {detail.warning&&<p className="warn">La última consulta de esta serie falló. Se muestran los datos guardados disponibles.</p>}
          <a className="source" target="_blank" rel="noreferrer" href={detail.id==='cl'?'https://datosmacro.expansion.com/bolsa/chile':detail.id==='mag'?'https://assets.bbhub.io/professional/sites/10/Bloomberg-Magnificent-7-Index-Methodology.pdf':'https://finance.yahoo.com/quote/'+encodeURIComponent(detail.symbol)+'/history/'}>{detail.id==='cl'?'Datosmacro · IPSA':detail.id==='mag'?'Metodología de Bloomberg':'Yahoo Finance · '+detail.symbol}</a>
        </>}
      </article>
    </dialog>
  </SnapshotContext.Provider>
}
