'use strict';
const SRT=(()=>{
function ms(t){let m=/^(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(t.trim());if(!m)throw Error('Invalid timestamp: '+t);return (+m[1]*3600+ +m[2]*60+ +m[3])*1000+ +m[4]}
function format(n){n=Math.max(0,Math.round(n));let pad=(x,l=2)=>String(x).padStart(l,'0');return pad(Math.floor(n/3600000))+':'+pad(Math.floor(n/60000)%60)+':'+pad(Math.floor(n/1000)%60)+','+pad(n%1000,3)}
function parse(raw){const src=raw.replace(/^\uFEFF/,'').replace(/\r/g,'').trim();if(!src)throw Error('SRT file is empty.');return src.split(/\n\s*\n/).map((b,i)=>{let l=b.split('\n');if(/^\d+$/.test(l[0].trim()))l.shift();const match=/^(\S+)\s*-->\s*(\S+)(?:\s.*)?$/.exec(l.shift().trim());if(!match)throw Error('Invalid SRT cue '+(i+1));const start=ms(match[1]),end=ms(match[2]);if(end<=start)throw Error('End must follow start in cue '+(i+1));return{start:format(start),end:format(end),text:l.join('\n')}})}
function stringify(cues){let old=-1;return cues.map((c,i)=>{let a=ms(c.start),b=ms(c.end);if(b<=a)throw Error('Caption '+(i+1)+': end must follow start.');if(a<old)throw Error('Caption '+(i+1)+': overlaps previous caption.');if(!c.text.trim())throw Error('Caption '+(i+1)+' is empty.');old=b;return (i+1)+'\n'+format(a)+' --> '+format(b)+'\n'+c.text.trim()+'\n'}).join('\n')}
return{ms,format,parse,stringify}})();
const Correction=(()=>{
const word=/[\p{L}\p{M}\p{N}_]/u;
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter(undefined,{granularity:'grapheme'}):null;
function normalized(value){
  const pieces=segmenter?Array.from(segmenter.segment(value),p=>({text:p.segment,index:p.index})):
    Array.from(value.matchAll(/\P{M}\p{M}*|\p{M}+/gu),m=>({text:m[0],index:m.index}));
  let text='',starts=[],ends=[];
  for(const p of pieces){
    const part=p.text.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s/g,' ').toLowerCase();
    for(const ch of part){
      if(ch===' '&&text.endsWith(' ')){ends[ends.length-1]=p.index+p.text.length;continue}
      text+=ch;
      for(let k=0;k<ch.length;k++){starts.push(p.index);ends.push(p.index+p.text.length)}
    }
  }
  return{text,starts,ends};
}
function matches(value,needle,whole=false){
  const hay=normalized(value),query=normalized(needle.trim()).text.trim();
  if(!query)return [];
  const results=[];
  let start=0,lastOriginalEnd=0;
  while(start<=hay.text.length-query.length){
    const i=hay.text.indexOf(query,start);if(i===-1)break;
    const end=i+query.length;
    const prev=i>0?hay.text.charCodeAt(i-1):0;
    const before=i>0?String.fromCodePoint(hay.text.codePointAt(prev>=0xDC00&&prev<=0xDFFF&&i>1?i-2:i-1)):'';
    const after=end<hay.text.length?String.fromCodePoint(hay.text.codePointAt(end)):'';
    const a=hay.starts[i],b=hay.ends[end-1];
    if((!whole||(!word.test(before)&&!word.test(after)))&&a>=lastOriginalEnd){
      results.push({start:a,end:b});lastOriginalEnd=b;start=end;
    }else start=i+1;
  }
  return results;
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
  const order=all?['srt','tamil','tanglish']:[current];
  for(const k of order){
    if(k==='srt')cues.forEach((c,i)=>docs.push({kind:'srt',index:i,value:c.text}));
    else if(k==='tamil'||k==='tanglish')docs.push({kind:k,index:0,value:texts[k]});
  }
  return docs;
}
function collect(all=$('allFormats').checked){
  const needle=$('findWord').value,whole=$('wholeWord').checked;
  return documents(all).flatMap(doc=>Correction.matches(doc.value,needle,whole).map(m=>({...doc,...m})));
}
function refreshCorrection(){
  const isWordTab=current==='words';$('correctionPanel').hidden=isWordTab;
  if(isWordTab)return;
  const matches=collect(),needle=$('findWord').value.trim();
  $('matchCount').textContent=needle?(matches.length?matches.length+' match'+(matches.length===1?'':'es'):'No matches')+($('allFormats').checked?' across formats':' in this tab'):'Enter a word to find';
  // Allow a click even when no match exists: show actionable feedback rather than a silent disabled control.
  for(const id of ['findNext','replaceOnce','replaceAll'])$(id).disabled=processing;
  $('undoCorrection').disabled=!undoState||processing;
}
function noMatch(){
  if(!$('findWord').value.trim())status('Enter the incorrect word or phrase in Find.',true);
  else status('No matching text. Copy the word directly from the transcript, or turn off Whole words / enable all formats.',true);
  refreshCorrection();
}
function sameMatch(a,b){return a&&b&&a.kind===b.kind&&a.index===b.index&&a.start===b.start&&a.end===b.end&&a.value===b.value}
function revealMatch(m){
  if(current!==m.kind)switchTab(m.kind);
  correctionSelected=m;
  const element=m.kind==='srt'?$('cues').children[m.index]?.querySelector('textarea'):$('transcript');
  document.querySelectorAll('.cue.active').forEach(el=>el.classList.remove('active'));
  if(element){
    if(m.kind==='srt')$('cues').children[m.index].classList.add('active');
    element.focus();element.setSelectionRange(m.start,m.end);
    element.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
}
function findNext(){
  if(processing)return;
  const found=collect();
  if(!found.length){noMatch();return}
  const i=correctionSelected?found.findIndex(m=>sameMatch(m,correctionSelected)):-1;
  const index=(i+1)%found.length,m=found[index];
  revealMatch(m);
  status('Found '+(m.kind==='srt'?'subtitle '+(m.index+1):m.kind==='tamil'?'Tamil transcript':'Tanglish transcript')+' — selected “'+m.value.slice(m.start,m.end)+'”.');
}
function applySnapshot(s){
  texts.tamil=s.tamil;texts.tanglish=s.tanglish;
  cues.forEach((c,i)=>{c.text=s.cues[i]});
  if(current==='tamil'||current==='tanglish')$('transcript').value=texts[current];
  correctionSelected=null;render();
}
function replaceWords(all){
  if(processing)return;
  const before=snapshot(),scope=collect();
  if(!scope.length){noMatch();return}
  const replacement=$('replaceWord').value;
  if(!replacement.trim()){status('Enter the corrected word in Replace with.',true);$('replaceWord').focus();return}
  const chosen=all?scope:[scope.find(m=>sameMatch(m,correctionSelected))||scope[0]];
  const grouped=new Map();
  for(const m of chosen){const key=m.kind+'|'+m.index;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(m)}
  const after={tamil:before.tamil,tanglish:before.tanglish,cues:before.cues.slice()};
  for(const group of grouped.values()){
    const m=group[0],value=Correction.replaceMatches(m.value,group,replacement);
    if(m.kind==='srt')after.cues[m.index]=value;else after[m.kind]=value;
  }
  if(JSON.stringify(before)===JSON.stringify(after)){status('No changes: the replacement is identical.');return}
  undoState={before,after};applySnapshot(after);
  const first=chosen[0];
  if(!all||current!==first.kind){
    const value=first.kind==='srt'?after.cues[first.index]:after[first.kind];
    revealMatch({...first,value,end:first.start+replacement.length});correctionSelected=null;
  }
  status('Corrected '+chosen.length+' occurrence'+(chosen.length===1?'':'s')+'. Subtitle timecodes unchanged.');
}
$('findWord').addEventListener('input',()=>{correctionSelected=null;refreshCorrection()});
$('findWord').addEventListener('change',()=>{correctionSelected=null;refreshCorrection()});
$('findWord').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();findNext()}});
$('wholeWord').onchange=()=>{correctionSelected=null;refreshCorrection()};
$('allFormats').onchange=()=>{correctionSelected=null;refreshCorrection()};
$('transcript').oninput=()=>{correctionSelected=null;refreshCorrection()};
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
