const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.checked=false;this.disabled=false;this.dataset={};this.listeners={};this.className='';this.classList={toggle:(name,on)=>on?this.classList.add(name):this.classList.remove(name),add:name=>{if(!this.className.split(' ').includes(name))this.className+=' '+name},remove:name=>this.className=this.className.split(' ').filter(x=>x!==name).join(' ')}}
 append(...els){this.children.push(...els)}
 replaceChildren(){this.children=[]}
 get lastElementChild(){return this.children.at(-1)}
 setAttribute(){}
 querySelector(tag){for(const child of this.children){if(child.tag===tag)return child;let match=child.querySelector?.(tag);if(match)return match}return null}
 addEventListener(n,fn){this.listeners[n]=fn}
 fire(n){this.listeners[n]?.({target:this,preventDefault(){}});this['on'+n]?.({target:this})}
 focus(){document.activeElement=this}
 setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
 scrollIntoView(){}
 click(){if(!this.disabled)this.onclick?.()}
}
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const elements=Object.fromEntries(Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>[m[1],new El()]));
elements.allFormats.checked=true;
const tabs=['srt','tamil','tanglish','words'].map(t=>{const el=new El('button');el.dataset.tab=t;return el});
const document={getElementById:id=>elements[id],createElement:tag=>new El(tag),querySelectorAll:s=>s==='[data-tab]'?tabs:s==='.cue.active'?elements.cues.children.filter(c=>c.className.includes('active')):[]};
let context={document,location:{hostname:'example.com',port:''},console,setTimeout,confirm:()=>true,Intl,JSON,URL,Blob};
vm.createContext(context);vm.runInContext(fs.readFileSync(__dirname+'/../app.js','utf8'),context);
const E=id=>elements[id];
const cue=n=>E('cues').children[n].querySelector('textarea');
const input=(el,v)=>{el.value=v;el.fire('input')};
const file=(name,content)=>({name,text:async()=>content});
(async()=>{
 await E('import').onchange({target:{files:[file('subtitles.srt','1\n00:00:00,000 --> 00:00:02,000\nவணகம் வணகம்\n\n2\n00:00:02,000 --> 00:00:03,000\nhello'),file('tamil.txt','வணகம், வணகம்'),file('tanglish.txt','HELLO world')],value:''}});
 tabs[1].click();
 input(E('findWord'),' வணகம் ');
 input(E('replaceWord'),'வணக்கம்');
 assert.match(E('matchCount').textContent,/4 matches/);
 E('findNext').click();
 assert.equal(document.activeElement,cue(0));
 assert.equal(cue(0).value.slice(cue(0).selectionStart,cue(0).selectionEnd),'வணகம்');
 E('findNext').click();
 assert.equal(cue(0).selectionStart,'வணகம் '.length);
 E('replaceOnce').click();
 assert.equal(cue(0).value,'வணகம் வணக்கம்');
 E('replaceAll').click();
 assert.equal(cue(0).value,'வணக்கம் வணக்கம்');
 tabs[1].click();
 assert.equal(E('transcript').value,'வணக்கம், வணக்கம்');
 E('undoCorrection').click();
 assert.equal(E('transcript').value,'வணகம், வணகம்');
 assert.equal(cue(0).value,'வணகம் வணக்கம்');
 input(E('findWord'),'hello');
 input(E('replaceWord'),'goodbye');
 E('replaceAll').click();
 assert.equal(cue(1).value,'goodbye');
 tabs[2].click();assert.equal(E('transcript').value,'goodbye world');
 input(E('findWord'),'not-here');E('findNext').click();
 assert.match(E('status').textContent,/No matching text/);
 console.log('UI event-handler regression passed: imported SRT/TXT, find and select, replace selected occurrence, replace all, cross-format, undo, and no-match feedback.');
})().catch(e=>{console.error(e);process.exit(1)});
