// Pages/code cache changes every release; the big, rarely-changing files (AI models, CDN libraries,
// icons) live in a separate cache that survives updates so field phones do not re-download ~60 MB.
const PAGES='pages-v10', STATIC='static-v1';
// Warm the cache on first install so the palm model also works offline (whole-tree model stays on demand).
const PRE=['model/palm.onnx.part0','model/palm.onnx.part1','model/palm.onnx.part2','model/palm.onnx.part3','model/palm.onnx.part4','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(STATIC).then(c=>Promise.all(PRE.map(u=>c.add(u).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==PAGES&&x!==STATIC).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  const cdn=u.hostname==='cdn.jsdelivr.net'||u.hostname==='storage.googleapis.com'||u.hostname.endsWith('tfhub.dev')||u.hostname.endsWith('kaggle.com');
  if(u.origin!==location.origin&&!cdn)return;
  const isPage=r.mode==='navigate'||u.pathname.endsWith('/index.html')||u.pathname.endsWith('/sw.js');
  const heavy=cdn||u.pathname.includes('/model/')||/icon-\d+\.png$/.test(u.pathname);
  e.respondWith((async()=>{
    const c=await caches.open(heavy?STATIC:PAGES);
    if(isPage){ try{const n=await fetch(r);if(n.ok)c.put(r,n.clone());return n}catch(_){return (await c.match(r))||(await c.match('./'))||Response.error()} }
    const hit=await c.match(r); if(hit)return hit;
    const n=await fetch(r); if(n.ok||n.type==='opaque')c.put(r,n.clone()); return n;
  })());
});
