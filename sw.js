const C='fruitcount-v7';
self.addEventListener('install',e=>{self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request; if(r.method!=='GET')return;
  const u=new URL(r.url);
  const ok=u.origin===location.origin||u.hostname==='cdn.jsdelivr.net'||u.hostname==='storage.googleapis.com'||u.hostname.endsWith('tfhub.dev')||u.hostname.endsWith('kaggle.com');
  if(!ok)return;
  const isPage=r.mode==='navigate'||u.pathname.endsWith('/index.html');
  e.respondWith((async()=>{
    const c=await caches.open(C);
    if(isPage){ try{const n=await fetch(r);c.put(r,n.clone());return n}catch(_){return (await c.match(r))||(await c.match('./'))} }
    const hit=await c.match(r); if(hit)return hit;
    const n=await fetch(r); if(n.ok)c.put(r,n.clone()); return n;
  })());
});
