/**
 * Service Worker for Web Push Notifications
 */

// Cache name for offline assets
const CACHE_NAME = 'honobp-cache-v1';

// Assets to cache
const urlsToCache = [
  '/',
  '/css/styles.css',
  '/js/web-push-client.js',
  '/img/notification-icon.png',
  '/img/notification-badge.png'
];

// Install event - cache assets
self.addEventListener('install', event => {
  console.log('[Service Worker] Installing Service Worker...', event);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[Service Worker] Caching app shell');
        return cache.addAll(urlsToCache);
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', event => {
  console.log('[Service Worker] Activating Service Worker...', event);
  event.waitUntil(
    caches.keys().then(keyList => {
      return Promise.all(keyList.map(key => {
        if (key !== CACHE_NAME) {
          console.log('[Service Worker] Removing old cache', key);
          return caches.delete(key);
        }
      }));
    })
  );
  return self.clients.claim();
});

// Fetch event - serve from cache if available
self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => {
        // Cache hit - return response
        if (response) {
          return response;
        }
        return fetch(event.request);
      })
  );
});

// Push event - handle incoming push notifications
self.addEventListener('push', event => {
  console.log('[Service Worker] Push Received.', event);
  
  let notificationData = {};
  
  try {
    if (event.data) {
      notificationData = event.data.json();
    }
  } catch (error) {
    console.error('[Service Worker] Error parsing notification data', error);
  }
  
  // Extract notification details from the payload
  const notification = notificationData.notification || {};
  
  const title = notification.title || 'Notification';
  const options = {
    body: notification.body || 'Something happened!',
    icon: notification.icon || '/img/notification-icon.png',
    badge: notification.badge || '/img/notification-badge.png',
    image: notification.image, // Rich notification with image
    data: notification.data || {},
    actions: notification.actions || [],
    tag: notification.tag, // Support for notification grouping
    silent: notification.silent || false, // Support for silent notifications
    renotify: notification.renotify || false, // Support for renotifying user
    timestamp: notification.timestamp || Date.now(),
    vibrate: [100, 50, 100],
    requireInteraction: notification.requireInteraction !== false
  };
  
  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// Notification click event - handle user clicking on notification
self.addEventListener('notificationclick', event => {
  console.log('[Service Worker] Notification click received.', event);
  
  event.notification.close();
  
  // Get notification data
  const notificationData = event.notification.data || {};
  
  // Handle notification click
  let url = '/notifications';
  
  // Check if notification has a specific URL to open
  if (notificationData.url) {
    url = notificationData.url;
  }
  
  // Handle notification actions
  if (event.action) {
    switch (event.action) {
      case 'view':
        url = notificationData.viewUrl || url;
        break;
      case 'dismiss':
        // Just close the notification
        return;
      default:
        // If action has a URL, use it
        if (notificationData[event.action + 'Url']) {
          url = notificationData[event.action + 'Url'];
        }
    }
  }
  
  // Open the URL
  event.waitUntil(
    clients.matchAll({ type: 'window' })
      .then(windowClients => {
        // Check if there is already a window/tab open with the target URL
        for (let i = 0; i < windowClients.length; i++) {
          const client = windowClients[i];
          // If so, focus it
          if (client.url === url && 'focus' in client) {
            return client.focus();
          }
        }
        
        // If not, open a new window/tab
        if (clients.openWindow) {
          return clients.openWindow(url);
        }
      })
  );
});

// Notification close event
self.addEventListener('notificationclose', event => {
  console.log('[Service Worker] Notification closed', event);
  // You can track notification close events here if needed
}); 