self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(list){
    return list.length ? list[0].focus() : clients.openWindow('chat.html');
  }));
});

self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(clients.claim()); });
// Notifikasi dari server (tetap masuk saat layar mati).
self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data.json().data || {}; } catch(err){}
  e.waitUntil(self.registration.showNotification(d.title || 'Pesan baru', {
    body: d.body || '', tag: d.chatId || 'chat', renotify: true, vibrate: [200, 100, 200]
  }));
});

// Simpan file aplikasi di HP agar buka/refresh cepat; versi baru diambil di latar belakang.
self.addEventListener('fetch', function(e){
  var req = e.request, url = new URL(req.url);
  var own = url.origin === location.origin && /(\.html|manifest\.json|\/)$/.test(url.pathname) && url.pathname.indexOf('/__/') !== 0;
  var lib = (url.host === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) ||
    url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (req.method !== 'GET' || !(own || lib)) return;
  e.respondWith(caches.open('app-v2').then(function(cache){
    return cache.match(req).then(function(hit){
      var net = fetch(req).then(function(res){
        if (res.ok || res.type === 'opaque') return cache.put(req, res.clone()).then(function(){ return res; });
        return res;
      });
      if (!hit) return net;
      e.waitUntil(net.catch(function(){}));
      return hit;
    });
  }));
});
