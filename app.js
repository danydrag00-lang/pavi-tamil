'use strict';
const SRT=(()=>{
function ms(t){let m=/^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(t.trim());if(!m)throw Error('Invalid timestamp: '+t);return (+m[1]*3600+ +m[2]*60+ +m[3])*1000+ +m[4]}
function format(n){n=Math.max(0,Math.round(n));let pad=(x,l=2)=>String(x).padStart(l,'0');return pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+','+pad(n%1000,3)}
function parse(raw){const src=raw.replace(/^\uFEFF/,'').replace(/\r/g,'').trim();if(!src)throw Error('SRT file is empty.');return src.split(/\n\s*\n/).map((b,i)=>{let l=b.split('\n');if(/^\d+$/.test(l[0].trim()))l.shift();const match=/^(\S+)\s*-->\s*(\S+)(?:\s.*)?$/.exec(l.shift().trim());if(!match)throw Error('Invalid SRT cue '+(i+1));const start=ms(match[1]),end=ms(match[2]);if(end<=start)throw Error('End must follow start in cue '+(i+1));return{start:format(start),end:format(end),text:l.join('\n')}})}
function stringify(cues){let old=-1;return cues.map((c,i)=>{let a=ms(c.start),b=ms(c.end);if(b<=a)throw Error('Caption '+(i+1)+': end must follow start.');if(a<old)throw Error('Caption '+(i+1)+': overlaps previous caption.');if(!c.text.trim())throw Error('Caption '+(i+1)+' is empty.');old=b;return (i+1)+'\n'+format(a)+' --> '+format(b)+'\n'+c.text.trim()+'\n'}).join('\n')}
return{ms,format,parse,stringify}})();
const Correction=(()=>{
function matches(value,needle,whole=true){
  if(!needle.trim())return [];
  const escaped=needle.replace(/[.*+?^$\{\}()|[\]\\]/g, ch=>'\\'+ch);
  const word='[\\p{L}\\p{M}\\p{N}_]';
  const re=new RegExp(whole?'(?<!'+word+')'+escaped+'(?!'+word+')':escaped,'gu');
  return Array.from(value.matchAll(re),m=>({start:m.index,end:m.index+m[0].length}));
}
function replaceMatches(value,found,replacement){
  let result='',offset=0;
  for(const m of found){result+=value.slice(offset,m.start)+replacement;offset=m.end}
  return result+value.slice(offset)
}
return{matches,replaceMatches}
})();
if(typeof module!=='undefined')module.exports={...SRT,Correction};
if(typeof document!=='undefined'){
const $=id=>document.getElementById(id);let cues=[],current='srt',texts={tamil:'',tanglish:''},words=null,mediaUrl=null,player=null,mediaName='pavi-tamil',selectedMedia=null,engineReady=false,processing=false;
let correctionSelected=null, undoState=null;
const status=(s,err=false)=>{$('status').textContent=s;$('status').classList.toggle('error',err)};
const text=(tag,value,cls)=>{let el=document.createElement(tag);el.textContent=value;if(cls)el.className=cls;return el};
function setMedia(file){if(!file||processing)return;selectedMedia=file;syncButton();if(mediaUrl)URL.revokeObjectURL(mediaUrl);mediaUrl=URL.createObjectURL(file);mediaName=file.name.replace(/\.[^.]+$/,'');const aud=file.type.startsWith('audio/')||/\.(mp3|m4a|wav|ogg|opus|aac|flac)$/i.test(file.name);$('audio').hidden=!aud;$('video').hidden=aud;if(player){player.pause();player.removeAttribute('src');player.load()}player=aud?$('audio'):$('video');player.src=mediaUrl;$('filename').textContent=file.name;$('drop').hidden=true;$('mediaWrap').hidden=false}
$('media').onchange=e=>setMedia(e.target.files[0]);$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('drag')};$('drop').ondragleave=()=> $('drop').classList.remove('drag');$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('drag');setMedia(e.dataTransfer.files[0])};
$('remove').onclick=()=>{if(processing)return;selectedMedia=null;syncButton();if(player){player.pause();player.removeAttribute('src');player.load()}if(mediaUrl)URL.revokeObjectURL(mediaUrl);player=null;mediaUrl=null;$('media').value='';$('mediaWrap').hidden=true;$('drop').hidden=false};
function render(){const container=$('cues');container.replaceChildren();$('empty').hidden=cues.length>0;$('cueCount').textContent=cues.length+' caption'+(cues.length===1?'':'s');cues.forEach((c,i)=>{let card=document.createElement('div');card.className='cue';let top=document.createElement('div');top.className='cue-top';top.append(text('span',String(i+1),'cue-no'));for(let k of ['start','end']){const input=document.createElement('input');input.className='time';input.value=c[k];input.setAttribute('aria-label','Caption '+(i+1)+' '+k+' time');input.oninput=()=>{c[k]=input.value};top.append(input)}const seek=text('button','Play','quiet');seek.onclick=()=>{if(!player){status('Choose a recording first.',true);return}try{player.currentTime=SRT.ms(c.start)/1000;player.play().catch(()=>status('Playback could not start.',true))}catch(e){status(e.message,true)}};const del=text('button','Delete','quiet');del.onclick=()=>{cues.splice(i,1);render()};top.append(seek,del);let area=document.createElement('textarea');area.value=c.text;area.setAttribute('aria-label','Caption '+(i+1)+' text');area.oninput=()=>{c.text=area.value;refreshCorrection()};card.append(top,area);container.append(card)});refreshCorrection()}
function switchTab(t){if(current==='tamil'||current==='tanglish')texts[current]=$('transcript').value;current=t;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===t));$('srtPane').hidden=t!=='srt';$('textPane').hidden=!['tamil','tanglish'].includes(t);$('wordsPane').hidden=t!=='words';if(t==='tamil'||t==='tanglish'){$('transcript').value=texts[t];$('textLabel').textContent=t==='tamil'?'Tamil transcript':'Tanglish transcript'}$('export').textContent={srt:'Download SRT',tamil:'Download Tamil TXT',tanglish:'Download Tanglish TXT',words:'Download JSON'}[t];correctionSelected=null;refreshCorrection()}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab));
$('add').onclick=()=>{let start=0;try{start=cues.length?SRT.ms(cues[cues.length-1].end):Math.round((player?.currentTime||0)*1000)}catch(e){status(e.message,true);return}cues.push({start:SRT.format(start),end:SRT.format(start+2000),text:''});render();$('cues').lastElementChild.querySelector('textarea').focus()};
$('import').onchange=async e=>{let errors=[],count=0,target=current;for(let file of e.target.files){try{let raw=await file.text();let name=file.name.toLowerCase();if(name.endsWith('.srt')){cues=SRT.parse(raw);render();target='srt'}else if(name.endsWith('.json')){let p=JSON.parse(raw);if(!Array.isArray(p))throw Error('Expected a word timing array.');words=p;$('wordPreview').textContent=JSON.stringify(p.slice(0,100),null,2)+(p.length>100?'\n… (preview limited to 100 entries)':'');target='words'}else if(name.endsWith('.txt')){let key=name.includes('tanglish')?'tanglish':'tamil';texts[key]=raw;if(current===key)$('transcript').value=raw;target=key}else throw Error('Unsupported file');count++}catch(err){errors.push(file.name+': '+err.message)}}undoState=null;switchTab(target);status([count+' file(s) imported.',...errors].join(' '),errors.length>0);e.target.value=''};

function saveVisibleText(){if(current==='tamil'||current==='tanglish')texts[current]=$('transcript').value}
function snapshot(){saveVisibleText();return {tamil:texts.tamil,tanglish:texts.tanglish,cues:cues.map(c=>c.text)}}
function documents(all){
  saveVisibleText();
  const docs=[];
  if(all||current==='srt')cues.forEach((c,i)=>docs.push({kind:'srt',index:i,value:c.text}));
  for(const k of ['tamil','tanglish'])if(all||current===k)docs.push({kind:k,index:0,value:texts[k]});
  return docs;
}
function collect(all){
  const needle=$('findWord').value,whole=$('wholeWord').checked;
  return documents(all).flatMap(doc=>Correction.matches(doc.value,needle,whole).map(m=>({...doc,...m})));
}
function refreshCorrection(){
  const isWordTab=current==='words';$('correctionPanel').hidden=isWordTab;
  if(isWordTab)return;
  const scoped=collect($('allFormats').checked),here=collect(false);
  const needle=$('findWord').value;
  $('matchCount').textContent=needle.trim()?scoped.length+' match'+(scoped.length===1?'':'es')+( $('allFormats').checked?' across formats':' in this tab'):'Enter a word to find';
  $('findNext').disabled=!here.length||processing;
  $('replaceOnce').disabled=!here.length||processing;
  $('replaceAll').disabled=!scoped.length||processing;
  $('undoCorrection').disabled=!undoState||processing;
}
function findNext(){
  const here=collect(false);if(!here.length)return;
  const index=correctionSelected?here.findIndex(m=>m.kind===correctionSelected.kind&&m.index===correctionSelected.index&&m.start===correctionSelected.start&&m.value===correctionSelected.value):-1;
  const m=here[(index+1)%here.length];correctionSelected=m;
  const element=m.kind==='srt'?$('cues').children[m.index]?.querySelector('textarea'):$('transcript');
  if(element){element.focus();element.setSelectionRange(m.start,m.end);element.scrollIntoView({block:'nearest',behavior:'smooth'})}
  status('Match '+((index+1)%here.length+1)+' of '+here.length+' in this tab.');
}
function applySnapshot(s){
  texts.tamil=s.tamil;texts.tanglish=s.tanglish;
  cues.forEach((c,i)=>{c.text=s.cues[i]});
  if(current==='tamil'||current==='tanglish')$('transcript').value=texts[current];
  correctionSelected=null;render();
}
function replaceWords(all){
  if(processing)return;
  const before=snapshot();
  const scope=collect(all&&$('allFormats').checked);
  if(!scope.length)return;
  let chosen=scope;
  if(!all){
    const m=correctionSelected&&scope.find(x=>x.kind===correctionSelected.kind&&x.index===correctionSelected.index&&x.start===correctionSelected.start&&x.end===correctionSelected.end&&x.value===correctionSelected.value);
    chosen=[m||scope[0]];
  }
  const replacement=$('replaceWord').value;
  if(!replacement&& !confirm('Remove the selected matching text?'))return;
  const grouped=new Map();
  for(const m of chosen){const key=m.kind+'|'+m.index;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(m)}
  const after={tamil:before.tamil,tanglish:before.tanglish,cues:before.cues.slice()};
  for(const group of grouped.values()){
    const m=group[0],value=Correction.replaceMatches(m.value,group,replacement);
    if(m.kind==='srt')after.cues[m.index]=value;else after[m.kind]=value;
  }
  if(JSON.stringify(before)===JSON.stringify(after)){status('No changes: the replacement is identical.');return}
  undoState={before,after};applySnapshot(after);
  status('Corrected '+chosen.length+' occurrence'+(chosen.length===1?'':'s')+'. Subtitle timecodes unchanged.');
}
$('findWord').oninput=()=>{correctionSelected=null;refreshCorrection()};
$('wholeWord').onchange=()=>{correctionSelected=null;refreshCorrection()};
$('allFormats').onchange=refreshCorrection;
$('transcript').oninput=refreshCorrection;
$('findNext').onclick=findNext;
$('replaceOnce').onclick=()=>replaceWords(false);
$('replaceAll').onclick=()=>replaceWords(true);
$('undoCorrection').onclick=()=>{
  if(!undoState||processing)return;
  if(JSON.stringify(snapshot())!==JSON.stringify(undoState.after)){status('Undo unavailable because the transcript changed after this correction.',true);undoState=null;refreshCorrection();return}
  const before=undoState.before;undoState=null;applySnapshot(before);status('Last word correction undone.');
};

function output(){if(current==='srt'){if(!cues.length)throw Error('Add or import captions first.');if(player&&Number.isFinite(player.duration)&&cues.some(c=>SRT.ms(c.end)>player.duration*1000+100))throw Error('A caption extends past the recording duration.');return[SRT.stringify(cues),'srt','text/plain']}if(current==='words'){if(!words)throw Error('Import word timings first.');return[JSON.stringify(words,null,2),'json','application/json']}const raw=$('transcript').value;if(!raw.trim())throw Error('Import or enter a transcript first.');return[raw,'txt','text/plain']}
$('export').onclick=()=>{try{let [raw,ext,mime]=output();let url=URL.createObjectURL(new Blob([raw],{type:mime+';charset=utf-8'}));let a=document.createElement('a');a.href=url;a.download=mediaName+'_'+current+'.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Download prepared.')}catch(e){status(e.message,true)}};
$('copy').onclick=async()=>{try{const [raw]=output();await navigator.clipboard.writeText(raw);status('Copied to clipboard.')}catch(e){status(e.message,true)}};
function syncButton(){if($('transcribe'))$('transcribe').disabled=!engineReady||!selectedMedia||processing}
const isLocal=location.hostname==='127.0.0.1'&&location.port==='8768';
$('localControls').hidden=!isLocal;
$('remoteControls').hidden=isLocal;
$('engineState').textContent=isLocal?'Connecting…':'Local engine required';
async function health(){
  if(!isLocal)return;
  try{
    const response=await fetch('/api/health',{cache:'no-store'});
    if(!response.ok)throw Error('Engine API unavailable');
    const data=await response.json();engineReady=data.ready&&!data.busy;
    $('engineState').textContent=data.ready?(data.busy?'Engine busy':'Model ready'):'Setup required';
    $('engineHelp').textContent=data.ready?'Upload a recording (up to 512 MB) and transcribe privately using SraVaani.':'Run bash setup.sh in the repository folder, then restart the server.';
  }catch(e){engineReady=false;$('engineState').textContent='Engine unavailable';$('engineHelp').textContent=e.message}
  syncButton();
}
function setJob(message,value){$('jobState').textContent=message;$('progress').hidden=false;$('progress').value=value||0}
function jobPending(){processing=true;syncButton();refreshCorrection();$('remove').disabled=true;$('media').disabled=true;$('import').disabled=true}
function jobDone(){processing=false;refreshCorrection();$('remove').disabled=false;$('media').disabled=false;$('import').disabled=false;health()}
$('transcribe').onclick=async()=>{
  if(!selectedMedia||!engineReady||processing)return;
  if(selectedMedia.size>512*1024*1024){status('Maximum recording size is 512 MB.',true);return}
  if(cues.length||texts.tamil||texts.tanglish||words||$('transcript').value){
    if(!confirm('Replace the existing transcript and captions with this new recording? Download any edits first.'))return;
  }
  jobPending();setJob('Sending recording to your local engine…',0);
  try{
    const response=await fetch('/api/transcribe',{method:'POST',headers:{'X-Pavi-Request':'1','X-Pavi-Filename':encodeURIComponent(selectedMedia.name),'Content-Type':'application/octet-stream'},body:selectedMedia});
    const submitted=await response.json();
    if(!response.ok)throw Error(submitted.error||'Upload failed.');
    let result;
    while(true){
      await new Promise(resolve=>setTimeout(resolve,1000));
      const poll=await fetch('/api/jobs/'+submitted.job_id,{cache:'no-store'});
      if(!poll.ok)throw Error('Unable to retrieve job status.');
      const job=await poll.json();setJob(job.message,job.progress);
      if(job.state==='failed')throw Error(job.message);
      if(job.state==='complete'){result=job.result;break}
    }
    const nextCues=SRT.parse(result['subtitles.srt']);
    const nextWords=JSON.parse(result['words.json']);
    if(!Array.isArray(nextWords)||!nextWords.length)throw Error('No word timings were returned.');
    // Switch away before overwriting saved text for the visible text tab.
    switchTab('srt');undoState=null;cues=nextCues;texts={tamil:result['tamil.txt'],tanglish:result['tanglish.txt']};words=nextWords;
    $('transcript').value='';
    $('wordPreview').textContent=JSON.stringify(words.slice(0,100),null,2)+(words.length>100?'\n… (preview limited to 100 entries)':'');
    render();status('SraVaani transcript generated. Review Tamil, Tanglish and subtitles before exporting.');
    setJob('Transcription complete',100);
  }catch(e){setJob('Transcription failed: '+e.message,0);status(e.message,true)}
  finally{jobDone()}
};
health();
render();
}
