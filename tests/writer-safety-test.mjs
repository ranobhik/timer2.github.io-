import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const js=await readFile(new URL('../assets/js/writer.js',import.meta.url),'utf8');
const key='chernovik-writer-v1';
function setup(stored){
 const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only'}),w=dom.window;
 w.structuredClone=structuredClone;w.TextEncoder=TextEncoder;w.Blob=Blob;w.confirm=()=>true;
 w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};
 if(stored!==undefined)w.localStorage.setItem(key,stored);
 w.eval(js);return dom;
}
const fixture={bookTitle:'Test',active:'1',chapters:[{id:'1',title:'One',text:'<p onclick="window.hacked=1">Hello<img src=x onerror="window.hacked=1"><script>window.hacked=1</script><span style="font-weight: bold; font-style: italic">bold</span></p>',plan:''}],characters:[],lore:[],plots:[]};
{
 const dom=setup(JSON.stringify(fixture)),w=dom.window,editor=w.document.querySelector('#editor');
 assert.equal(editor.querySelector('script,img,[onclick]'),null);
 assert.ok(editor.querySelector('b i'));assert.equal(w.hacked,undefined);
 editor.innerHTML='<p>One</p><p>two</p>';editor.dispatchEvent(new w.Event('input'));
 assert.equal(w.document.querySelector('#wordCount').textContent,'2 слов в главе');
 assert.equal(w.document.querySelector('.chapter.active small').textContent,'2 слов');
 w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(JSON.parse(w.localStorage.getItem(key)).chapters[0].text,'<p>One</p><p>two</p>');
 w.dispatchEvent(new w.StorageEvent('storage',{key,newValue:'other'}));
 editor.innerHTML='<p>Unsaved</p>';editor.dispatchEvent(new w.Event('input'));w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(JSON.parse(w.localStorage.getItem(key)).chapters[0].text,'<p>One</p><p>two</p>');
 assert.match(w.document.querySelector('#saved').textContent,/остановлено/);
 dom.window.close();
}
{
 const dom=setup('{invalid'),w=dom.window;
 w.document.querySelector('#chapterTitle').value='changed';w.document.querySelector('#chapterTitle').dispatchEvent(new w.Event('input'));
 w.dispatchEvent(new w.Event('pagehide'));
 assert.equal(w.localStorage.getItem(key),'{invalid');
 dom.window.close();
}
{
 const dom=setup(JSON.stringify(fixture)),w=dom.window;
 const input=w.document.querySelector('#restore');
 Object.defineProperty(input,'files',{value:[{text:async()=>JSON.stringify({...fixture,chapters:[null]})}],configurable:true});
 input.dispatchEvent(new w.Event('change'));await new Promise(r=>setTimeout(r,0));
 assert.equal(JSON.parse(w.localStorage.getItem(key)).chapters[0].title,'One');
 assert.match(w.document.querySelector('#toast').textContent,/Некорректная/);
 Object.defineProperty(input,'files',{value:[{text:async()=>JSON.stringify({...fixture,bookTitle:'Restored'})}],configurable:true});
 input.dispatchEvent(new w.Event('change'));await new Promise(r=>setTimeout(r,0));
 assert.equal(JSON.parse(w.localStorage.getItem(key)).bookTitle,'Restored');
 assert.equal(w.document.querySelector('#editor').querySelector('script,img,[onclick]'),null);
 dom.window.close();
}
{
 const dom=setup(),w=dom.window;
 const storage=w.Storage.prototype,original=storage.setItem;
 storage.setItem=function(){throw new Error('quota')};
 const input=w.document.querySelector('#chapterTitle');input.value='Новая';input.dispatchEvent(new w.Event('input'));
 w.dispatchEvent(new w.Event('pagehide'));
 assert.match(w.document.querySelector('#saved').textContent,/Не удалось сохранить/);
 assert.equal(w.document.querySelector('#chapterTitle').value,'Новая');
 storage.setItem=original;dom.window.close();
}
console.log('Writer safety and persistence checks passed');
