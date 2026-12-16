import {writeFile} from 'node:fs/promises'
// Natural Earth countries, public domain. Simplify rings to a fraction of a display pixel.
const url='https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson'
const {features}=await (await fetch(url)).json()
const xy=([x,y])=>[540+3*x*(1-0.000035*y*y),272-3.15*y].map(n=>Math.round(n*10)/10)
function simplify(ps){
  const [x,y]=ps[0],[x2,y2]=ps.at(-1),dx=x2-x,dy=y2-y
  let biggest=.55**2,idx=0
  for(let i=1;i<ps.length-1;i++){
    const [u,v]=ps[i]
    const t=Math.max(0,Math.min(1,((u-x)*dx+(v-y)*dy)/(dx*dx+dy*dy||1)))
    const d=(u-x-t*dx)**2+(v-y-t*dy)**2
    if(d>biggest){biggest=d;idx=i}
  }
  return idx?[...simplify(ps.slice(0,idx+1)).slice(0,-1),...simplify(ps.slice(idx))]:[ps[0],ps.at(-1)]
}
const map=[]
for(const {properties:p,geometry:g} of features){
  const iso=p.ISO_A2_EH==='-99'?p.ADM0_A3:p.ISO_A2_EH
  if(iso==='AQ')continue
  let path=''
  for(const poly of g.type==='MultiPolygon'?g.coordinates:[g.coordinates]){
    for(const ring of poly){
      const ps=simplify(ring.map(xy))
      if(ps.length>=4)path+='M'+ps.slice(0,-1).join(' ')+'Z'
    }
  }
  if(path)map.push({iso,name:p.NAME_ES||p.NAME,d:path})
}
await writeFile('world.json',JSON.stringify(map))
console.log(map.length,map.map(p=>p.iso).join(' '))