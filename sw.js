// Pages/code cache changes every release; the big, rarely-changing files (AI models, CDN libraries,
// icons) live in a separate cache that survives updates so field phones do not re-download ~60 MB.
const PAGES='pages-v28', STATIC='static-v1';
// Warm the cache on first install so the palm, date and pomegranate models also works offline (whole-tree model stays on demand).
const PRE=['model/palm3.onnx.part0','model/palm3.onnx.part1','model/palm3.onnx.part2','model/palm3.onnx.part3','model/palm3.onnx.part4','model/drop.onnx.part0','model/drop.onnx.part1','model/drop.onnx.part2','model/bunch.onnx.part0','model/bunch.onnx.part1','model/bunch.onnx.part2','model/bunch.onnx.part3','model/bunch.onnx.part4','model/mango.onnx.part0','model/mango.onnx.part1','model/mango.onnx.part2','model/mango.onnx.part3','model/mango.onnx.part4','model/ripe_palm3.onnx.part0','model/ripe_palm3.onnx.part1','model/ripe_palm3.onnx.part2','model/ripe_palm3.onnx.part3','model/ripe_palm3.onnx.part4','model/ripe_palm3.onnx.part5','model/ripe_palm3.onnx.part6','model/ripe_palm3.onnx.part7','model/ripe_palm3.onnx.part8','icon-192.png','icon-512.png'];
// The page itself goes in at install time, otherwise the app cannot open offline after its very first launch.
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(Promise.all([caches.open(PAGES).then(c=>Promise.all(['./','manifest.webmanifest','insights.js'].map(u=>c.add(u).catch(()=>{})))),caches.open(STATIC).then(c=>Promise.all(PRE.map(u=>c.add(u).catch(()=>{}))))]))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==PAGES&&x!==STATIC).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
const isCdn=u=>u.hostname==='cdn.jsdelivr.net'||u.hostname==='storage.googleapis.com'||u.hostname.endsWith('tfhub.dev')||u.hostname.endsWith('kaggle.com');
const isHeavy=u=>isCdn(u)||u.pathname.includes('/model/')||/icon-\d+\.png$/.test(u.pathname);
self.addEventListener('message',e=>{ const list=e.data&&e.data.cache; if(!list) return; e.waitUntil(caches.open(STATIC).then(async c=>{
  for(const url of list){ const u=new URL(url); if(!isHeavy(u)||(u.origin!==location.origin&&!isCdn(u))) continue;
    if(await c.match(url)) continue; try{ const n=await fetch(url); if(n.ok) await c.put(url,n); }catch(_){} } })); });
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  const cdn=isCdn(u);
  if(u.origin!==location.origin&&!cdn)return;
  const isPage=r.mode==='navigate'||u.pathname.endsWith('/index.html')||u.pathname.endsWith('/sw.js');
  const heavy=isHeavy(u);
  e.respondWith((async()=>{
    const c=await caches.open(heavy?STATIC:PAGES);
    if(isPage){ try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(_){return (await c.match(r,{ignoreSearch:true}))||(await c.match('./'))||Response.error()} }
    const hit=await c.match(r); if(hit)return hit;
    const n=await fetch(r); if(n.ok||n.type==='opaque')c.put(r,n.clone()); return n;
  })());
});
