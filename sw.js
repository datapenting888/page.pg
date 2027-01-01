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
