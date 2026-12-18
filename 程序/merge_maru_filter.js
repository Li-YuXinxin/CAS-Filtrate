const fs=require('fs'),zlib=require('zlib'),path=require('path');
function entries(buf){const count=buf.readUInt32LE(36),idx=buf.readUInt32LE(64)+4;return {count,idx,entries:Array.from({length:count},(_,i)=>{const p=idx+i*32;return {type:buf.readUInt32LE(p),group:buf.readUInt32LE(p+4),hi:buf.readUInt32LE(p+8),lo:buf.readUInt32LE(p+12),off:buf.readUInt32LE(p+16),size:buf.readUInt32LE(p+20),raw:buf.readUInt32LE(p+24),a:buf.readUInt16LE(p+28),b:buf.readUInt16LE(p+30),at:p};})}}
function extract0(buf){const {entries:e}=entries(buf);const r=e[0];const size=r.size&0x7fffffff;const data=buf.slice(r.off,r.off+size);return zlib.inflateSync(data)}
function merge(maru,swf){const {count,idx,entries:es}=entries(maru);const header=Buffer.from(maru.slice(0,96));let cursor=96;const datas=[],newEntries=[];for(let i=0;i<count;i++){const e=es[i];let data;let ent=Buffer.from(maru.slice(e.at,e.at+32));if(i===0){data=zlib.deflateSync(swf,{level:9});ent.writeUInt32LE(cursor,16);ent.writeUInt32LE((0x80000000|data.length)>>>0,20);ent.writeUInt32LE(swf.length,24);}else{const size=e.size&0x7fffffff;data=maru.slice(e.off,e.off+size);ent.writeUInt32LE(cursor,16);}datas.push(data);newEntries.push(ent);cursor+=data.length;}
const index=Buffer.concat([Buffer.alloc(4),...newEntries]);header.writeUInt32LE(count,36);header.writeUInt32LE(index.length,44);header.writeUInt32LE(cursor,64);return Buffer.concat([header,...datas,index]);}
const maruPath=process.argv[2],panelPath=process.argv[3],outPath=process.argv[4];
const maru=fs.readFileSync(maruPath),panel=fs.readFileSync(panelPath);
const swf=extract0(panel); console.log('panel swf',swf.length);
const merged=merge(maru,swf); fs.writeFileSync(outPath,merged); console.log('merged',merged.length);
const check=entries(merged); console.log('count',check.count,'idx',check.idx,'idxSize',merged.readUInt32LE(44));
const r0=check.entries[0]; console.log('r0',r0.off,r0.size,r0.raw,'expect',swf.length);

