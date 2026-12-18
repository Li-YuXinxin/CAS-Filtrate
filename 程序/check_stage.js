const fs=require("fs"),path=require("path"),zlib=require("zlib");
function parseDbpf(file){
 const b=fs.readFileSync(file);if(b.length<96||b.toString("latin1",0,4)!=="DBPF")throw new Error("DBPF 文件头无效："+file);
 let p=Number(b.readBigUInt64LE(64));if(!p||p===0xffffffff)p=b.readUInt32LE(68);
 const count=b.readUInt32LE(36),flags=b.readUInt32LE(p);p+=4;const shared={};
 for(let i=0;i<3;i++)if(flags&(1<<i)){shared[i]=b.readUInt32LE(p);p+=4}
 const entries=[];
 for(let i=0;i<count;i++){const a=[];let q=p;for(let j=0;j<8;j++){if(j in shared)a[j]=shared[j];else{a[j]=b.readUInt32LE(q);q+=4}}p=q;
  const [type,group,hi,lo,off,size,rawSize,cf]=a,comp=cf&65535,stored=comp===65535?rawSize:size&0x7fffffff;
  if(off>b.length||stored>b.length-off)throw new Error("资源越界："+file);
  let raw=b.subarray(off,off+stored);if(comp===23106)raw=zlib.inflateSync(raw);else if(comp!==0&&comp!==65535)throw new Error("未知压缩标记："+comp);
  if(rawSize&&raw.length!==rawSize)throw new Error("资源长度不符："+file);
  entries.push({type,group,instance:(BigInt(hi)<<32n)|BigInt(lo),raw});
 }
 return entries;
}
function firstRaw(file){const e=parseDbpf(file)[0];if(!e)throw new Error("package 没有资源："+file);return e.raw}
function countPanelRows(file,maxId){const s=firstRaw(file).toString("latin1"),ids=new Set();let m;const re=/TINISIMS:([0-9,]+)/g;while((m=re.exec(s)))for(const n of m[1].split(","))if(n!==""&&(maxId==null||Number(n)<=maxId))ids.add(Number(n));return ids}
function readManifest(dir,name){const file=path.join(dir,name);try{const m=JSON.parse(fs.readFileSync(file,"utf8"));return m}catch{return null}}
function countDataRows(file){const b=firstRaw(file),idxs=new Set();let pos=0;while((pos=b.indexOf("TSOW",pos))>=0){const after=b.slice(pos+4,pos+8).toString("latin1");if(/^\d{3}:/.test(after)){const v=b.slice(pos+8,pos+11).toString("latin1").replace(/[^0-9-]/g,""),n=Number(v);if(n>=0)idxs.add(n)}pos+=4}return idxs}
const dir=process.argv[2];if(!dir){console.log("用法：check_stage.js <待写入目录>");process.exit(2)}
const panelFile=path.join(dir,"0000_CAS_CC分组面板.package"),dataFile=path.join(dir,"0000_CAS_CC分组数据.package");
if(!fs.existsSync(panelFile)||!fs.existsSync(dataFile)){console.log("❌ 面板包或数据包缺失，停止写入 Mods");process.exit(1)}
try{
 const panelEntries=parseDbpf(panelFile),dataEntries=parseDbpf(dataFile);
 const panelRes=panelEntries.find(e=>e.type===0x62ECC59A&&e.group===0&&e.instance===9930779503444635141n);
 const dataRes=dataEntries.find(e=>e.type===0x62ECC59A&&e.group===0&&e.instance===16071611108540513173n);
 if(!panelRes)throw new Error("面板包缺少预期 GFX 资源 Instance 9930779503444635141");
 if(!dataRes)throw new Error("数据包缺少预期 GFX 资源 Instance 16071611108540513173");
 const panelManifest=readManifest(dir,"panel_manifest.json"),dataManifest=readManifest(dir,"data_manifest.json");
 if(!panelManifest||!Array.isArray(panelManifest.rowIds))throw new Error("panel_manifest.json 缺失或格式错误");
 if(!dataManifest||!Array.isArray(dataManifest.rowIds))throw new Error("data_manifest.json 缺失或格式错误");
 const data=countDataRows(dataFile),maxRow=data.size?Math.max(...data):-1,panelActual=countPanelRows(panelFile,maxRow);
 const panelExpected=new Set(panelManifest.rowIds.map(Number)),dataExpected=new Set(dataManifest.rowIds.map(Number));
 const missingInData=[...panelExpected].filter(x=>!data.has(x)),missingInPanel=[...dataExpected].filter(x=>!panelExpected.has(x)),missingInPackage=[...panelExpected].filter(x=>!panelActual.has(x));
 const result={panelResource:{type:"0x62ECC59A",instance:"9930779503444635141",size:panelRes.raw.length},dataResource:{type:"0x62ECC59A",instance:"16071611108540513173",size:dataRes.raw.length},
  panelRowIds:panelActual.size,panelManifestRows:panelExpected.size,dataRowIds:data.size,dataManifestRows:dataExpected.size,
  missingInData:missingInData.slice(0,30),missingInPanel:missingInPanel.slice(0,30),missingInPackage:missingInPackage.slice(0,30),
  tsowSlots:(dataRes.raw.toString("latin1").match(/TSOW\d{3}:/g)||[]).length,tsidSlots:(dataRes.raw.toString("latin1").match(/TSID\d{3}:/g)||[]).length};
 fs.writeFileSync(path.join(dir,"check_result.json"),JSON.stringify(result,null,2),"utf8");
 if(result.tsowSlots!==768||result.tsidSlots!==768)throw new Error("数据槽位容量异常：TSOW "+result.tsowSlots+"，TSID "+result.tsidSlots);
 if(missingInData.length||missingInPanel.length||missingInPackage.length)throw new Error("面板/数据/清单不一致：面板数据缺 "+missingInData.length+"，数据清单缺 "+missingInPanel.length+"，包内面板缺 "+missingInPackage.length);
 console.log(`   面板资源与数据资源 Instance 正常；TSOW/TSID ${result.tsowSlots}/${result.tsidSlots}`);
 console.log(`   面板标签 ${panelActual.size}；数据槽位编号 ${data.size}；清单校验通过`);
 console.log("   ✅ 面板与数据静态完整性检查通过（游戏内测试仍需分别执行）");
}catch(e){console.log("❌ 生成包检查失败："+e.message);console.log("   已停止写入 Mods，旧包没有改动。");process.exit(1)}
