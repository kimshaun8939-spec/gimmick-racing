// 배포 루트에서 홈과 모든 레이스 주소를 제어해요.
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  // 화면은 매번 네트워크에서 받아요. 나머지 파일의 갱신은 boot.js에 맡겨요.
  event.respondWith(fetch(request, { cache: 'no-store' }));
});
