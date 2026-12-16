// ZIP method 0. Static paths and small UTF-8 XML documents only.
const table=Uint32Array.from({length:256},(_,v)=>{
  for(let i=0;i<8;i++)v=(v>>>1)^((v&1)?0xedb88320:0)
  return v
})
function crc32(data:Uint8Array){
  let n=0xffffffff
  for(const byte of data)n=(n>>>8)^table[(n^byte)&255]
  return ~n>>>0
}
export function archive(files:Record<string,string>){
  const enc=new TextEncoder()
  const entries=Object.entries(files).map(([name,value])=>({path:enc.encode(name),data:enc.encode(value)}))
  const total=entries.reduce((n,{path,data})=>n+76+2*path.length+data.length,22)
  const bytes=new Uint8Array(total),view=new DataView(bytes.buffer)
  let offset=0
  const short=(n:number)=>{view.setUint16(offset,n,true);offset+=2}
  const long=(n:number)=>{view.setUint32(offset,n,true);offset+=4}
  const write=(b:Uint8Array)=>{bytes.set(b,offset);offset+=b.length}
  const records=entries.map(({path,data})=>{
    const pos=offset
    long(0x04034b50);short(20);short(0x800);short(0);short(0);short(33)
    long(crc32(data));long(data.length);long(data.length);short(path.length);short(0)
    write(path);write(data)
    return {path,pos}
  })
  const start=offset
  for(const {path,pos} of records){
    long(0x02014b50);short(20);write(bytes.subarray(pos+4,pos+30))
    short(0);short(0);short(0);long(0);long(pos);write(path)
  }
  const length=offset-start
  long(0x06054b50);short(0);short(0);short(entries.length);short(entries.length);long(length);long(start);short(0)
  return bytes
}
