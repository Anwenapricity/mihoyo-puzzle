const prefix='mihoyo-puzzle-art:'
const current=prefix+'c64883afe6f362b7daa262d2ec4c8fdc75c8cd8c30c81dbca0907be99cfec59c'
const art=new URL('art/',self.registration.scope).href

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    await self.clients.claim()
    const keys=await caches.keys()
    await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==current).map(k=>caches.delete(k)))
  })())
})

self.addEventListener('fetch',event=>{
  const req=event.request
  if(req.method!=='GET'||req.destination!=='image'||!req.url.startsWith(art)||!req.url.endsWith('.webp')) return
  // Serve the network response immediately, even if writing to disk is slow or blocked.
  let write
  const response=(async()=>{
    const cache=await caches.open(current).catch(()=>null)
    const hit=await cache?.match(req).catch(()=>null)
    if(hit) return hit
    const res=await fetch(req)
    if(cache && res.status===200 && res.headers.get('content-type')?.startsWith('image/webp'))
      write=cache.put(req,res.clone()).catch(()=>{})
    return res
  })()
  event.respondWith(response)
  event.waitUntil(response.then(()=>write))
})
