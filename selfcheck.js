const fs=require("fs"),path=require("path"),os=require("os"),TOOL_DIR=__dirname,REPORT=path.join(TOOL_DIR,"自检报告.txt"),lines=[];let pass=0,fail=0;const tips=[];
function title(e){lines.push(""),lines.push("【"+e+"】")}
function ok(e,s){pass++,lines.push(`  ✅ ${e}${s?"："+s:""}`),console.log(`✅ ${e}${s?"："+s:""}`)}
function bad(e,s,c){fail++,lines.push(`  ❌ ${e}${s?"："+s:""}`),c&&lines.push(`     → ${c}`),console.log(`❌ ${e}${s?"："+s:""}`),c&&(console.log(`   → ${c}`),tips.push(c))}
function note(e){lines.push("  · "+e),console.log("· "+e)}
function sizeText(n){return n>=1048576?(n/1048576).toFixed(1)+" MB":(n/1024).toFixed(0)+" KB"}
function fileInfo(e){if(!fs.existsSync(e))return null;const s=fs.statSync(e);return{size:s.size,isDir:s.isDirectory()}}
function checkDbpf(e){const s=fs.openSync(e,"r"),c=Buffer.alloc(4);return fs.readSync(s,c,0,4,0),fs.closeSync(s),c.toString("latin1")==="DBPF"}
function detectMods(){
  try{
    const cfg=JSON.parse(fs.readFileSync(path.join(TOOL_DIR,"程序","界面配置.json"),"utf8"));
    if(cfg&&typeof cfg.lastMods==="string"&&cfg.lastMods&&fs.existsSync(cfg.lastMods))return [cfg.lastMods];
  }catch{}
  const e=process.env.USERPROFILE||"",s=[];
  e&&s.push(path.join(e,"Documents","Electronic Arts","The Sims 4","Mods"),path.join(e,"文档","Electronic Arts","The Sims 4","Mods"),path.join(e,"OneDrive","Documents","Electronic Arts","The Sims 4","Mods"),path.join(e,"OneDrive","文档","Electronic Arts","The Sims 4","Mods"));
  const c=[path.join("Electronic Arts","The Sims 4","Mods"),path.join("文档","Electronic Arts","The Sims 4","Mods"),path.join("Documents","Electronic Arts","The Sims 4","Mods")];
  for(let l=67;l<=90;l++){const u=String.fromCharCode(l)+":\\";for(const d of c)s.push(path.join(u,d))}
  return s.filter(l=>{try{return fs.existsSync(l)}catch{return!1}})
}
function main(){
  lines.push("CAS 离线筛选工具 · 自检报告"),lines.push("=".repeat(56));
  lines.push("生成时间："+new Date().toLocaleString("zh-CN",{hour12:!1}));
  lines.push("工具位置："+TOOL_DIR);
  lines.push("提示：这份报告只做检查，不会修改你电脑上的任何文件。");

  title("1. 程序文件是否齐全");
  const P=path.join(TOOL_DIR,"程序"),U=path.join(TOOL_DIR,"ui");
  const need=[
    [path.join(TOOL_DIR,"CAS分组筛选.exe"),"CAS分组筛选.exe"],
    [path.join(P,"node.exe"),"程序\\node.exe"],
    [path.join(P,"server.js"),"程序\\server.js"],
    [path.join(P,"maru_detector.js"),"程序\\maru_detector.js"],
    [path.join(P,"maru_versions.json"),"程序\\maru_versions.json"],
    [path.join(P,"scan.js"),"程序\\scan.js"],
    [path.join(P,"scan_par_reader.js"),"程序\\scan_par_reader.js"],
    [path.join(P,"bodytype_bridge.js"),"程序\\bodytype_bridge.js"],
    [path.join(P,"bodytype_reader.js"),"程序\\bodytype_reader.js"],
    [path.join(P,"bodytype_map.js"),"程序\\bodytype_map.js"],
    [path.join(P,"build_data.js"),"程序\\build_data.js"],
    [path.join(P,"build_panel.js"),"程序\\build_panel.js"],
    [path.join(P,"s4s_parse.ps1"),"程序\\s4s_parse.ps1"],
    [path.join(P,"gamecheck.js"),"程序\\gamecheck.js"],
    [path.join(U,"index.html"),"ui\\index.html"],
    [path.join(U,"app.js"),"ui\\app.js"]
  ];
  const slowOnMiss=["scan_par_reader.js","bodytype_reader.js","bodytype_bridge.js","s4s_parse.ps1"];
  for(const [full,name] of need){
    const o=fileInfo(full);
    if(o&&!o.isDir){ ok(name,sizeText(o.size)); continue }
    const tip=slowOnMiss.some(k=>name.indexOf(k)>=0)
      ? "解压不完整，请重新解压整个压缩包；缺这个会让扫描明显变慢（不会出不了结果）"
      : "解压不完整，请重新解压整个压缩包（不要只复制部分文件）";
    bad(name,"缺失",tip);
  }

  title("2. 运行环境");
  const jre=path.join(TOOL_DIR,"运行环境","jre","bin","java.exe");
  fileInfo(jre)?ok("Java 运行环境","已就位"):bad("Java 运行环境","缺失 运行环境\\jre\\bin\\java.exe","解压不完整，缺 JRE，面板包会生成失败");
  const ff=fileInfo(path.join(TOOL_DIR,"运行环境","ffdec","ffdec.jar")),fl=fileInfo(path.join(TOOL_DIR,"运行环境","ffdec","lib","ffdec_lib.jar"));
  if(ff) fl?ok("ffdec","主程序与依赖库齐全"):bad("ffdec 依赖库","缺失 lib\\ffdec_lib.jar","ffdec 目录被删减过，请重新解压");
  else bad("ffdec 主程序","缺失","解压不完整，缺少 ffdec.jar");
  const pw=path.join(TOOL_DIR,"运行环境","pwsh","pwsh.exe");
  fileInfo(pw)?ok("内置 PowerShell 7","他人电脑无需另装"):catchPwsh();
  const wvDirs=[path.join(process.env["ProgramFiles(x86)"]||"","Microsoft","EdgeWebView","Application"),path.join(process.env["ProgramFiles"]||"","Microsoft","EdgeWebView","Application")];
  let wvVer="";
  for(const d of wvDirs){try{const v=fs.readdirSync(d).filter(x=>/^\d+\.\d+/.test(x));if(v.length){wvVer=v.sort((a,b)=>parseFloat(b)-parseFloat(a))[0];break}}catch{}}
  wvVer?ok("WebView2 运行时",wvVer+"（exe 界面可直接打开）"):bad("WebView2 运行时","没找到","不影响出包，但双击 CAS分组筛选.exe 会打不开；请改用 启动界面.bat，或到微软官网装 WebView2 运行时");

  title("3. 面板素材与数据模板");
  for(const [n,o] of [["素材\\模板数据.package","数据包模板"],["素材\\maru_fix.swf","面板基底 SWF"],["素材\\maru_fix.bin","面板基底 GFX"],["素材\\CASFilterPane.as","面板脚本模板"]]){
    const t=fileInfo(path.join(TOOL_DIR,n));
    t?ok(o,sizeText(t.size)):bad(o,"缺失 "+n,"解压不完整，请重新解压");
  }

  title("4. 系统信息");
  ok("操作系统",`${os.platform()} ${os.release()}（${process.arch}）`);
  ok("Node 版本",process.version);
  ok("用户目录",process.env.USERPROFILE||"未知");
  note("若杀毒软件拦截，请把整个工具文件夹加入白名单。");

  title("5. 游戏 Mods 定位");
  const found=detectMods();
  if(found.length===0){
    note("没自动找到 Mods —— 不影响使用，运行扫描时手动选一次 The Sims 4\\Mods 即可");
  }else{
    ok("自动查找 Mods",found[0]);
    if(found.length>1){note("另外还有 "+(found.length-1)+" 个候选（扫描时会让你选）：");found.slice(1).forEach(t=>note("   "+t))}
    const probeFile=path.join(found[0],".cas_selfcheck.tmp");
    try{fs.writeFileSync(probeFile,"x");fs.unlinkSync(probeFile);ok("Mods 写入权限","可写入")}
    catch(t){bad("Mods 写入权限",t.message,"以管理员身份运行，或检查文件夹是否只读")}
    const gv=path.join(path.resolve(found[0],".."),"GameVersion.txt");
    try{
      if(fs.existsSync(gv)){const t=(fs.readFileSync(gv,"utf8").trim().split(/\r?\n/)[0]||"").trim();ok("游戏版本",t||"（文件存在但内容为空）")}
      else note("游戏版本：未识别（Mods 上一级目录没有 GameVersion.txt），不阻塞使用");
    }catch(t){note("游戏版本：读取失败（"+t.message+"），不阻塞使用")}

    title("6. 已生成的模组包（如果还没跑过扫描，跳过本节即可）");
    const findIn=(dir,keys,depth=0)=>{if(depth>8)return null;let list=[];try{list=fs.readdirSync(dir,{withFileTypes:true})}catch{return null}for(const f of list){const full=path.join(dir,f.name);if(f.isDirectory()){const m=findIn(full,keys,depth+1);if(m)return m}else if(/\.package$/i.test(f.name)&&keys.some(k=>f.name.includes(k)))return full}return null};
    for(const [keys,label] of [[["分组数据","作者分类数据"],"分组数据包"],[["分组面板","分类筛选器"],"筛选器面板包"]]){
      const hit=findIn(found[0],keys);
      if(!hit){note(label+"：尚未生成");continue}
      const f=fileInfo(hit);
      checkDbpf(hit)?ok(label,`${(f.size/1024/1024).toFixed(2)} MB，文件头正常`):bad(label,"文件头不是 DBPF，包已损坏","把该文件删掉，重新运行工具生成");
    }
    findIn(found[0],["maru_Dynamic_CAS_Companion"])?ok("前置 maru_Dynamic_CAS_Companion","已检测到"):bad("前置 maru_Dynamic_CAS_Companion","没找到 maru_Dynamic_CAS_Companion.package","先装好 maru，否则分组栏不会出现");
  }

  title("7. 备份目录");
  const bk=path.join(TOOL_DIR,"备份");
  if(!fs.existsSync(bk)) note("备份目录还没生成（正常：第一次正式打包后才会自动创建）");
  else{
    const n=fs.readdirSync(bk).filter(o=>o.toLowerCase().endsWith(".package")).length;
    ok("备份目录存在",n+" 个备份文件");
    n>5&&note("备份已累积较多，可手动清理旧的，不影响使用");
  }

  lines.push(""),lines.push("=".repeat(56));
  if(fail===0) lines.push(`结论：全部通过（${pass} 项）。可以正常运行。`);
  else{
    lines.push(`结论：发现 ${fail} 个问题，${pass} 项正常。`),lines.push(""),lines.push("建议按下面顺序处理：");
    tips.forEach((n,o)=>lines.push(`  ${o+1}. ${n}`));
  }
  lines.push(""),lines.push("如果问题解决不了，把这份 自检报告.txt 原样发回即可。");
  fs.writeFileSync(REPORT,lines.join("\r\n"),"utf8");
  console.log(""),console.log("=".repeat(56));
  console.log(fail===0?`✅ 自检通过（${pass} 项）`:`⚠ 发现 ${fail} 个问题，${pass} 项正常`);
  console.log("报告已保存："+REPORT);
}
function catchPwsh(){
  const sys=["C:\\Program Files\\PowerShell\\7\\pwsh.exe","C:\\Program Files\\PowerShell\\7-preview\\pwsh.exe"].filter(p=>{try{return fs.existsSync(p)}catch{return false}});
  if(sys.length) note("内置 PowerShell 7 缺失，但系统里已有 pwsh（"+sys[0]+"），部位识别仍可用；建议重新解压补回内置版");
  else bad("内置 PowerShell 7","缺失","部位识别需要 pwsh7；缺失时开部位过滤会退回文件夹关键词分组（扫描不受影响但速度慢）");
}
try{main()}catch(e){
  try{lines.push(""),lines.push("自检脚本本身出错："+(e&&e.message?e.message:e)),fs.writeFileSync(REPORT,lines.join("\r\n"),"utf8")}catch{}
  console.log("自检过程出错："+(e&&e.message?e.message:e));
}
