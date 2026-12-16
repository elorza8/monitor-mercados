import {markets} from './model.ts'
export const labels:Record<string,string>={
  oil:'Petróleo',asia:'Acciones Asia Emergente',sp:'Acciones EE.UU.',ac:'Acciones Globales',
  eu:'Acciones Europa',dxy:'Dólar Estadounidense',la:'Acciones Latinoamérica',
  mag:'7 Magníficas',chb:'Bonos Chile',iei:'Bonos EE.UU.',cl:'Acciones Chile',gold:'Oro'
}
export const countries=[
  ['US','Estados Unidos','sp','Norteamérica'],['CA','Canadá','EWC','Norteamérica'],
  ['MX','México','EWW','Latinoamérica'],['BR','Brasil','EWZ','Latinoamérica'],
  ['CL','Chile','cl','Latinoamérica'],['CO','Colombia','COLO','Latinoamérica'],
  ['AR','Argentina','ARGT','Latinoamérica'],['PE','Perú','EPU','Latinoamérica'],
  ['GB','Reino Unido','EWU','Europa'],['FR','Francia','EWQ','Europa'],['DE','Alemania','EWG','Europa'],
  ['ES','España','EWP','Europa'],['IT','Italia','EWI','Europa'],['IE','Irlanda','EIRL','Europa'],
  ['PL','Polonia','EPOL','Europa'],['SE','Suecia','EWD','Europa'],['CH','Suiza','EWL','Europa'],
  ['NL','Países Bajos','EWN','Europa'],['NO','Noruega','ENOR','Europa'],['BE','Bélgica','EWK','Europa'],
  ['FI','Finlandia','EFNL','Europa'],['AT','Austria','EWO','Europa'],['TR','Turquía','TUR','Europa'],
  ['GR','Grecia','GREK','Europa'],['DK','Dinamarca','EDEN','Europa'],
  ['AU','Australia','EWA','Asia Pacífico'],['NZ','Nueva Zelanda','ENZL','Asia Pacífico'],
  ['JP','Japón','EWJ','Asia Pacífico'],['CN','China','MCHI','Asia Pacífico'],['HK','Hong Kong','EWH','Asia Pacífico'],
  ['TW','Taiwán','EWT','Asia Pacífico'],['IN','India','INDA','Asia Pacífico'],['KR','Corea del Sur','EWY','Asia Pacífico'],
  ['MY','Malasia','EWM','Asia Pacífico'],['SG','Singapur','EWS','Asia Pacífico'],['ID','Indonesia','EIDO','Asia Pacífico'],
  ['PH','Filipinas','EPHE','Asia Pacífico'],['TH','Tailandia','THD','Asia Pacífico'],['VN','Vietnam','VNM','Asia Pacífico'],
  ['SA','Arabia Saudita','KSA','África y Oriente Medio'],['IL','Israel','EIS','África y Oriente Medio'],
  ['AE','Emiratos Árabes','UAE','África y Oriente Medio'],['QA','Catar','QAT','África y Oriente Medio'],
  ['ZA','Sudáfrica','EZA','África y Oriente Medio'],['KW','Kuwait','KWT','África y Oriente Medio']
].map(([iso,name,id,region])=>({iso,name,id,region}))
export const regions=[
  ['Global','ac'],['EE.UU.','sp'],['Europa','eu'],['Latinoamérica','la'],['Asia emergente','asia'],
  ['Pacífico sin Japón','EPP'],['Japón','EWJ'],['Emergentes','EEM'],['África','AFK']
].map(([name,id])=>({name,id}))
export const sectors=[
  ['Tecnología','XLK','RSPT'],['Financiero','XLF','RSPF'],['Energía','XLE','RSPG'],
  ['Industrial','XLI','RSPN'],['Salud','XLV','RSPH'],['Consumo discrecional','XLY','RSPD'],
  ['Consumo básico','XLP','RSPS'],['Materiales','XLB','RSPM'],['Servicios básicos','XLU','RSPU'],
  ['Inmobiliario','XLRE','RSPR'],['Comunicaciones','XLC','RSPC']
].map(([name,id,equal])=>({name,id,equal}))
export const equalWeight=[{name:'S&P 500',id:'SPY',equal:'RSP'},...sectors]
export const assets=markets.map(m=>({id:m.id,name:labels[m.id]}))
export const extraSymbols=Array.from(new Set([...countries,...regions,...equalWeight].map(x=>x.id).concat(equalWeight.map(x=>x.equal)))).filter(id=>!markets.some(m=>m.id===id))
export const instruments=[...markets,...extraSymbols.map(id=>({id,symbol:id,unit:'USD'}))]
export function symbolFor(id:string){return markets.find(m=>m.id===id)?.ticker||id}
