const C='imba-2',P=new URL('./',self.location).pathname;
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','icon.png?3'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('imba-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.pathname.startsWith(P))return;const page=e.request.mode==='navigate',k=page?'./':e.request;
e.respondWith((async()=>{const c=await caches.open(C),old=await c.match(k),net=fetch(page?P:e.request,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(k,r.clone());return r});e.waitUntil(net.catch(()=>{}));if(!old)return net;return Promise.race([net.then(r=>r.ok?r:old).catch(()=>old),new Promise(r=>setTimeout(()=>r(old),4000))])})())});
