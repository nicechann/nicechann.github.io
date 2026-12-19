const $ = id => document.getElementById(id);
const ko = {intro:'브라우저에서 영상을 자르고 압축하세요.',choose:'동영상 선택 또는 끌어놓기',quality:'화질',resolution:'긴 변 해상도',original:'원본',start:'시작 (초)',end:'종료 (초, 선택)',mute:'오디오 제거',run:'MP4 내보내기',cancel:'취소',download:'MP4 다운로드',privacy:'영상은 기기 안에서 처리됩니다. 인코딩 엔진은 CDN에서 내려받습니다. 대용량 파일은 브라우저 메모리 제한에 걸릴 수 있으며 미리보기 지원은 브라우저에 따라 다릅니다.'};
const original = new Map([...document.querySelectorAll('[data-t]')].map(e=>[e,e.textContent]));
let korean = navigator.language.startsWith('ko'), file, previewURL, outputURL, engine, job = 0, busy = false;
function language(){document.documentElement.lang=korean?'ko':'en';$('lang').textContent=korean?'English':'한국어';for(const [e,t] of original)e.textContent=korean?ko[e.dataset.t]:t;}
$('lang').onclick=()=>{korean=!korean;language();};language();
const say=(en,kr)=>{$('status').textContent=korean?kr:en;};
const mb=n=>(n/1048576).toFixed(2)+' MiB';
function clearOutput(){if(outputURL)URL.revokeObjectURL(outputURL);outputURL=null;$('download').hidden=true;$('download').removeAttribute('href');$('result').textContent='';}
function controls(value){busy=value;for(const id of ['file','quality','size','fps','start','end','mute'])$(id).disabled=value;$('run').disabled=value||!file;$('cancel').disabled=!value;}
function choose(f){if(busy||!f)return;clearOutput();if(previewURL)URL.revokeObjectURL(previewURL);file=f;previewURL=URL.createObjectURL(f);$('preview').src=previewURL;$('preview').hidden=false;$('start').value='0';$('end').value='';$('info').textContent=f.name+' · '+mb(f.size);$('progress').value=0;say('Ready','준비 완료');controls(false);}
$('file').onchange=e=>choose(e.target.files[0]);
$('drop').ondragover=e=>{e.preventDefault();if(!busy)$('drop').classList.add('active');};$('drop').ondragleave=()=>$('drop').classList.remove('active');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('active');choose(e.dataTransfer.files[0]);};
$('preview').onloadedmetadata=()=>{if(Number.isFinite($('preview').duration))$('info').textContent=file.name+' · '+mb(file.size)+' · '+$('preview').duration.toFixed(2)+' s';};
$('cancel').onclick=()=>{job++;engine?.terminate();engine=null;controls(false);$('progress').value=0;say('Cancelled','취소됨');};
$('run').onclick=async()=>{
 const start=Number($('start').value), end=$('end').value===''?null:Number($('end').value), duration=$('preview').duration;
 if(!Number.isFinite(start)||start<0||(end!==null&&(!Number.isFinite(end)||end<=start))||(Number.isFinite(duration)&&(start>=duration||(end!==null&&end>duration+0.05)))){say('Invalid trim range','잘못된 편집 구간입니다');return;}
 const token=++job, source=file, current=()=>token===job;clearOutput();controls(true);$('progress').value=0;let local;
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
 args.push('-map','0:v:0','-vf',filters.join(','),'-c:v','libx264','-preset','fast','-crf',$('quality').value,'-pix_fmt','yuv420p');if($('mute').checked)args.push('-an');else args.push('-map','0:a:0?','-c:a','aac','-b:a','128k');args.push('-movflags','+faststart','output.mp4');
 say('Encoding…','영상 처리 중…');const code=await local.exec(args);if(!current())return;if(code!==0)throw Error('FFmpeg exit '+code);
 const data=await local.readFile('output.mp4');if(!current())return;outputURL=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));$('download').href=outputURL;$('download').download=source.name.replace(/\.[^.]+$/,'')+'_edited.mp4';$('download').hidden=false;$('result').textContent=mb(source.size)+' → '+mb(data.byteLength)+' ('+((1-data.byteLength/source.size)*100).toFixed(1)+'% reduction)';$('progress').value=1;say('Export complete','내보내기 완료');
 }catch(e){if(current())say('Export failed: '+e.message,'내보내기 실패: '+e.message);}finally{if(current()){local?.terminate();engine=null;controls(false);}}
};
