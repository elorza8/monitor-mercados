# SIGAL · Monitor geográfico

Monitor público de precios y posiciones en mercados internacionales. Se actualiza con GitHub Actions y se publica en GitHub Pages.

## Usar el monitor

- Selecciona USD o CLP y un período. **Esta semana** usa la última observación disponible antes del lunes de Santiago como base. **Semana anterior** compara los dos cortes semanales previos. **Última sesión** compara las dos últimas observaciones disponibles. Los feriados y los retrasos pueden separar esas observaciones varios días.
- Elige **Activos**, **Regiones**, **Países**, **Sectores** o **Equiponderados**. En **Países** puedes limitar el ranking a una región. El mapa sigue mostrando todos los mercados. Toca un país o selecciónalo por nombre. El gris indica falta de cobertura o una variación nula.
- Para ver la referencia y las fechas de una barra, selecciónala. La moneda general rige el mapa y el ranking. La tabla de detalle y los reportes mensuales permiten ajustes por instrumento.
- **PNG** entrega una imagen del ranking o del mapa. **Excel** descarga el ranking con barras nativas y una tabla con sus precios y fechas. El botón de flecha externa, cuando aparece, intenta abrir el último libro publicado con Excel de escritorio. Si el navegador o la política del equipo lo bloquea, descarga el archivo. Las preferencias mixtas y las comparaciones personalizadas usan la descarga.
- Abre **Posiciones largas y cortas** para ordenar los futuros por el percentil de posiciones largas, cortas o netas sobre el interés abierto. Descarga el CSV para ver el número de contratos y de informes. Se compara la última lectura con las anteriores de una ventana de tres años. Los empates cuentan la mitad. Se exige un mínimo de 100 observaciones. La medida describe posicionamiento agregado en futuros. Puede incluir coberturas y no permite conocer las posiciones individuales de un fondo.
- El monitor muestra la hora de consulta en Santiago. Cada cotización tiene su propia fecha, puede estar retrasada y puede cambiar durante la sesión. Cuando una fuente falla se conserva la última serie válida disponible del año y se señala el rezago. Si fallan 15 series o más, se conserva el corte anterior. No se generan valores de mercado simulados.

El flujo solicita un corte cada 15 minutos de lunes a viernes, entre las 08:10 y las 19:55, y otro todos los días a las 17:00 en `America/Santiago`. El navegador comprueba si hay cambios cada 15 minutos. GitHub puede demorar u omitir ejecuciones y suspender los horarios de repositorios públicos inactivos. Comprueba **Actions** y la hora del último corte. El servidor local actualiza cada 15 minutos mientras esté encendido, también fuera de ese horario. Los datos de posiciones se consultan como máximo una vez por hora si la última consulta fue completa, con la fecha de referencia publicada por la CFTC.

Guías de GitHub para [publicar con Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [programar ejecuciones](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) y [configurar un dominio propio](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site).

## Datos y criterios

Los retornos comparan precios en la misma moneda en ambas fechas. Para cada fecha se aplica el tipo de cambio correspondiente o el más reciente de hasta cinco días atrás. Los ETF usan precio sin reinversión. El IPSA se mide con una serie de retorno bruto. El DXY se trata como exposición en USD. Las series de futuros continuos pueden diferir de las de otros proveedores.

- La versión de GitHub usa cotizaciones de [CNBC](https://www.cnbc.com/markets/) para actualizar las series y tipos de cambio. El IPSA usa el tablero de [El Mercurio Inversiones](https://www.elmercurio.com/inversiones/herramientas/indices.aspx) y Datosmacro. El historial de la canasta se completa con [Stock Analysis](https://stockanalysis.com/). Se conserva la última lectura de cada fecha, sujeta a retrasos. En caso de un corte de servicio puede faltar alguna sesión.
- [Yahoo Finance](https://finance.yahoo.com/) aporta precios, índices, futuros y tipos de cambio. [Datosmacro](https://datosmacro.expansion.com/bolsa/chile) aporta el historial del IPSA, complementado con la última observación MSCI IPSA GRTR. Los precios son referenciales. Antes de publicar informes verifica precios extremos, distribuciones y cambios de serie con la fuente autorizada.
- Para bonos de Chile se utiliza [Singular Chile Corporativo, CFIETFCC](https://singularam.cl/etf/chile-corporativo/). Es una aproximación a deuda corporativa local en UF. Para los bonos de EE.UU. se utiliza IEI. Los siete magníficos son una estimación equiponderada con rebalanceo trimestral.
- Mercado de EE.UU. mediante S&P 500, Chile mediante IPSA y otros mercados mediante ETF cotizados en dólares. Las regiones usan referencias propias. Los códigos están en `universe.ts`. Los [ETF sectoriales](https://www.ssga.com/us/en/individual/capabilities/equities/sector-investing/select-sector-etfs) se comparan con las [versiones equiponderadas de Invesco](https://www.invesco.com/content/dam/invesco/apac/en/pdf/insights/2024/december/invesco-etf-snapshot-december-2024.pdf). Las parejas usan las últimas fechas comunes. Se omite la referencia cuando faltan datos comparables.
- [CFTC](https://publicreporting.cftc.gov/stories/s/r4w3-av2u) proporciona los reportes de futuros sin opciones. Se usa Leveraged Money de TFF para financieros y Managed Money del informe desagregado para materias primas. Se excluyen spreads. Consulta el [calendario de publicación](https://www.cftc.gov/MarketReports/CommitmentsofTraders/ReleaseSchedule/index.htm).
- Mapa de [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/), dominio público. Se incluyen puntos para Hong Kong y Singapur.

## Mantenimiento técnico

Con Node.js 24 o posterior, ejecuta `npm ci`, `npm run update`, `npm test` y `npm run build`. Para servirlo localmente usa `npm start`. Las descargas se generan en el navegador. Los libros preparados para abrir en escritorio están en `dist/excel`. No se necesitan secretos en el navegador. El servidor debe tener acceso a las fuentes de datos. El flujo no escribe en el historial del repositorio.

Para alojar en infraestructura aprobada por TI, sirve la carpeta `dist` por HTTPS y vuelve a generar su contenido en cada actualización. Conserva el último corte válido y publica el directorio de manera atómica. 
