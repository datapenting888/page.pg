self.addEventListener('notificationclick', function(e){
  e.notification.close();
  e.waitUntil(clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(list){
    return list.length ? list[0].focus() : clients.openWindow('chat.html');
  }));
});
