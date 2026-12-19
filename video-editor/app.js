const $ = id => document.getElementById(id);
const ko = {intro:'브라우저에서 영상을 자르고 압축하세요.',choose:'동영상 선택 또는 끌어놓기',quality:'화질',resolution:'긴 변 해상도',original:'원본',start:'시작 (초)',end:'종료 (초, 선택)',mute:'오디오 제거',run:'MP4 내보내기',cancel:'취소',download:'MP4 다운로드',privacy:'영상은 기기 안에서 처리됩니다. 인코딩 엔진은 CDN에서 내려받습니다. 대용량 파일은 브라우저 메모리 제한에 걸릴 수 있으며 미리보기 지원은 브라우저에 따라 다릅니다.'};
Object.assign(ko,{summary:'내보내기 요약',mode:'압축 방식',qualityMode:'화질 기준',targetMode:'목표 용량',target:'목표 용량 (MiB)',sourceSize:'원본 용량',estimate:'예상 용량',reduction:'절감률',analyze:'예상 용량 분석'});
const original = new Map([...document.querySelectorAll('[data-t]')].map(e=>[e,e.textContent]));
let korean = navigator.language.startsWith('ko'), file, previewURL, outputURL, engine, job = 0, busy = false;
function language(){document.documentElement.lang=korean?'ko':'en';$('lang').textContent=korean?'English':'한국어';for(const [e,t] of original)e.textContent=korean?ko[e.dataset.t]:t;for(const o of $('quality').options)o.textContent=({18:korean?'고화질':'High',23:korean?'표준':'Standard',28:korean?'저용량':'Small'}[o.value])+' · CRF '+o.value;refresh();}
$('lang').onclick=()=>{korean=!korean;language();};
const say=(en,kr)=>{$('status').textContent=korean?kr:en;};
const mb=n=>(n/1048576).toFixed(2)+' MiB';
function clearOutput(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;$('download').hidden=true;$('download').removeAttribute('href');$('result').textContent='';}
function controls(value){busy=value;for(const id of ['file','quality','size','fps','start','end','mute','mode','target'])$(id).disabled=value;$('run').disabled=value||!file;$('cancel').disabled=!value;refresh();}
function choose(f){if(busy||!f)return;clearOutput();if(previewURL)URL.revokeObjectURL(previewURL);file=f;sample=null;previewURL=URL.createObjectURL(f);$('preview').src=previewURL;$('preview').hidden=false;$('start').value='0';$('end').value='';$('info').textContent=f.name+' · '+mb(f.size);$('progress').value=0;say('Ready','준비 완료');controls(false);}
$('file').onchange=e=>choose(e.target.files[0]);
$('drop').ondragover=e=>{e.preventDefault();if(!busy)$('drop').classList.add('active');};$('drop').ondragleave=()=>$('drop').classList.remove('active');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('active');choose(e.dataTransfer.files[0]);};
$('preview').onloadedmetadata=()=>{if(Number.isFinite($('preview').duration))$('info').textContent=file.name+' · '+mb(file.size)+' · '+$('preview').duration.toFixed(2)+' s';refresh();};
$('cancel').onclick=()=>{job++;engine?.terminate();engine=null;controls(false);$('progress').value=0;say('Cancelled','취소됨');};
let sample=null;
const settingsIds=['quality','size','fps','start','end','mute','mode','target'];
const signature=()=>JSON.stringify(settingsIds.map(id=>id==='mute'?$(id).checked:$(id).value));
function config(){const v=$('preview'),start=Number($('start').value),end=$('end').value===''?v.duration:Number($('end').value),size=Number($('size').value),ratio=size?Math.min(1,size/Math.max(v.videoWidth,v.videoHeight)):1;return {start,end,length:end-start,w:Math.floor(v.videoWidth*ratio/2)*2,h:Math.floor(v.videoHeight*ratio/2)*2,target:Number($('target').value)*1048576};}
function refresh(){const c=config(),target=$('mode').value==='target',valid=file&&Number.isFinite(c.length)&&c.length>0&&c.start>=0&&c.end<=$('preview').duration+.05&&c.w>0&&c.h>0; $('summary').hidden=!file;$('targetRow').hidden=!target;$('quality').disabled=busy||target;$('analyze').disabled=busy||!valid||target;$('run').disabled=busy||!file||(target&&(!valid||!Number.isFinite(c.target)||c.target<=0));$('sourceSize').textContent=file?mb(file.size):'—';$('dimensions').textContent=valid?`${c.w} × ${c.h} · ${c.length.toFixed(2)} s · MP4 / H.264`: '—';let low,high;if(valid&&target&&Number.isFinite(c.target)&&c.target>0){low=high=c.target;}else if(valid&&sample?.key===signature()){low=sample.bytes*.75;high=sample.bytes*1.25;} $('estimate').textContent=low===undefined?'—':low===high?mb(low):mb(low)+' – '+mb(high);$('reduction').textContent=low===undefined?'—':(100*(1-high/file.size)).toFixed(1)+'%'+(low===high?'':' – '+(100*(1-low/file.size)).toFixed(1)+'%');$('estimateNote').textContent=target?(korean?'목표 용량은 보장되지 않습니다.':'Target size is not guaranteed.'):sample?.key===signature()?(korean?'샘플 인코딩 기반 참고 범위 (±25%, 보장 아님).':'Sample-based illustrative range (±25%, not guaranteed).'):(korean?'분석 버튼으로 실제 샘플을 압축해 예상 용량을 확인하세요.':'Analyze representative samples to estimate size.');}
for(const id of settingsIds)$(id).addEventListener('input',()=>{sample=null;clearOutput();refresh();});
$('analyze').onclick=()=>processVideo(true);
$('run').onclick=()=>processVideo(false);
language();refresh();
async function processVideo(analyze){
 const start=Number($('start').value), end=$('end').value===''?null:Number($('end').value), duration=$('preview').duration;
 if(!Number.isFinite(start)||start<0||(end!==null&&(!Number.isFinite(end)||end<=start))||(Number.isFinite(duration)&&(start>=duration||(end!==null&&end>duration+0.05)))){say('Invalid trim range','잘못된 편집 구간입니다');return;}
 const cfg=config(),key=signature(),target=$('mode').value==='target';if(target&&(!Number.isFinite(cfg.length)||cfg.length<=0||!Number.isFinite(cfg.target)||cfg.target<=0)){say('Invalid target','잘못된 목표 용량');return;}const rate=Math.floor(cfg.target*8/cfg.length*.95)-($('mute').checked?0:128000);if(target&&rate<10000){say('Target too small','목표 용량이 너무 작습니다');return;}const token=++job, source=file, current=()=>token===job;clearOutput();controls(true);$('progress').value=0;let local;
 try{
 say('Loading encoder…','인코더 로딩 중…');
 const {FFmpeg}=await import('https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.15/dist/esm/index.js');if(!current())return;
 local=new FFmpeg();engine=local;
 const base='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';
 await local.load({classWorkerURL:new URL('./worker.js',import.meta.url).href,coreURL:base+'/ffmpeg-core.js',wasmURL:base+'/ffmpeg-core.wasm'});if(!current())return;
 local.on('progress',({progress})=>{if(current()&&Number.isFinite(progress))$('progress').value=Math.max(0,Math.min(.99,progress));});
 await local.writeFile('input',new Uint8Array(await source.arrayBuffer()));if(!current())return;
 const args=['-i','input','-ss',String(start)];if(end!==null)args.push('-t',String(end-start));
 const size=Number($('size').value),fps=Number($('fps').value),filters=[];
 if(size)filters.push(`scale=w='min(${size},iw)':h='min(${size},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`);else filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');if(fps)filters.push('fps='+fps);
 args.push('-map','0:v:0','-vf',filters.join(','),'-c:v','libx264','-preset','fast',...(target?['-b:v',String(rate)]:['-crf',$('quality').value]),'-pix_fmt','yuv420p');if($('mute').checked)args.push('-an');else args.push('-map','0:a:0?','-c:a','aac','-b:a','128k');args.push('-movflags','+faststart','output.mp4');
 if(analyze){let bytes=0,seconds=0;const span=Math.min(3,cfg.length/3);for(let i=0;i<3;i++){const a=args.slice();a[a.indexOf('-ss')+1]=String(cfg.start+(cfg.length-span)*i/2);const ti=a.indexOf('-t');if(ti>=0)a[ti+1]=String(span);else a.splice(4,0,'-t',String(span));a[a.length-1]='sample'+i+'.mp4';say(`Analyzing ${i+1}/3…`,`분석 중 ${i+1}/3…`);const code=await local.exec(a);if(!current())return;if(code!==0)throw Error('Sample encoding failed');const data=await local.readFile(a[a.length-1]);if(!current())return;bytes+=data.byteLength;seconds+=span;await local.deleteFile(a[a.length-1]);if(!current())return;}sample={key,bytes:bytes/seconds*cfg.length};refresh();$('progress').value=1;say('Analysis complete','분석 완료');return;}
 say('Encoding…','영상 처리 중…');const code=await local.exec(args);if(!current())return;if(code!==0)throw Error('FFmpeg exit '+code);
 const data=await local.readFile('output.mp4');if(!current())return;outputURL=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));$('download').href=outputURL;$('download').download=source.name.replace(/\.[^.]+$/,'')+'_edited.mp4';$('download').hidden=false;$('result').textContent=mb(source.size)+' → '+mb(data.byteLength)+' ('+((1-data.byteLength/source.size)*100).toFixed(1)+'% reduction)';if(sample?.key===key)$('result').textContent+=' · '+(korean?'예상 대비 ':'vs estimate ')+((data.byteLength/sample.bytes-1)*100).toFixed(1)+'%';if(target)$('result').textContent+=' · '+(korean?'목표 대비 ':'vs target ')+((data.byteLength/cfg.target-1)*100).toFixed(1)+'%';$('progress').value=1;say('Export complete','내보내기 완료');
 }catch(e){if(current())say('Export failed: '+e.message,'내보내기 실패: '+e.message);}finally{if(current()){local?.terminate();engine=null;controls(false);}}
};
