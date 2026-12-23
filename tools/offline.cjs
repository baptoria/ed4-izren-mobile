const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
async function test(dir,base){
 const scope='https://test.local/'+base,events={},cache=new Map;
 const context={URL,Response,crypto,self:{registration:{scope},addEventListener:(k,v)=>events[k]=v,clients:{matchAll:async()=>[]}},fetch:async u=>new Response(fs.readFileSync(dir+'/'+String(u).slice(scope.length))),caches:{open:async()=>({put:(k,v)=>cache.set(String(k),v),match:k=>cache.get(String(k))?.clone()}),delete:async()=>{}}};
 vm.runInNewContext(fs.readFileSync(dir+'/sw.js','utf8'),context);
 let p;events.install({waitUntil:t=>p=t});await p;
 context.fetch=()=>{throw Error('offline')};
 async function get(path){events.fetch({request:{url:scope+path,method:'GET'},respondWith:t=>p=t});return p}
 let html=await (await get('')).text();assert(!html.includes('webmanifest'));assert(html.includes('main-'));
 for(let [,path] of html.matchAll(/(?:src|href)="([^"]+)"/g)){
 let res=await get(new URL(path,scope).href.slice(scope.length));assert.equal(res.status,200);
 if(path.includes('main-')&&path.endsWith('.js')){let s=await res.text();assert(s.includes('중단 데이터 저장 완료'));assert(s.includes('ui-haptics'));assert(!s.includes('beforeinstallprompt'))}
 }
 assert.equal((await get('manifest.webmanifest')).status,503);assert.equal((await get('update.html')).status,200);
 console.log('PASS',scope,cache.size)
}
(async()=>{for(let base of ['','ed4-izren-mobile/','other/project/'])await test(require('path').resolve(__dirname,'../docs'),base)})()
