/**
 * Web Push Client
 * 
 * This class handles web push notifications on the client side.
 * It provides methods for subscribing, unsubscribing, and handling notifications.
 */
class WebPushClient {
  /**
   * Initialize the web push client
   */
  constructor() {
    this.swRegistration = null;
    this.isSubscribed = false;
    this.vapidPublicKey = null;
  }

  /**
   * Check if push notifications are supported
   * 
   * @returns {boolean} Whether push is supported
   */
  isPushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window;
  }

  /**
   * Initialize the client
   * 
   * @param {string} serviceWorkerPath - Path to the service worker file
   * @returns {Promise<boolean>} Whether initialization was successful
   */
  async initialize(serviceWorkerPath = '/js/service-worker.js') {
    if (!this.isPushSupported()) {
      console.warn('Push notifications are not supported in this browser');
      return false;
    }

    try {
      // Register service worker
      this.swRegistration = await navigator.serviceWorker.register(serviceWorkerPath);
      console.log('Service Worker registered', this.swRegistration);

      // Get the VAPID public key from the server
      const response = await fetch('/api/web-push/public-key');
      const data = await response.json();

      if (!data.success || !data.publicKey) {
        console.error('Failed to get VAPID public key');
        return false;
      }

      this.vapidPublicKey = data.publicKey;

      // Check if already subscribed
      const subscription = await this.swRegistration.pushManager.getSubscription();
      this.isSubscribed = subscription !== null;

      console.log('Push Notifications initialized', { isSubscribed: this.isSubscribed });
      return true;
    } catch (error) {
      console.error('Error initializing push notifications', error);
      return false;
    }
  }

  /**
   * Subscribe to push notifications
   * 
   * @returns {Promise<boolean>} Whether subscription was successful
   */
  async subscribe() {
    if (!this.isPushSupported() || !this.swRegistration || !this.vapidPublicKey) {
      console.error('Push not supported or not initialized');
      return false;
    }

    try {
      // Convert the VAPID key to Uint8Array
      const applicationServerKey = this.urlB64ToUint8Array(this.vapidPublicKey);

      // Subscribe
      const subscription = await this.swRegistration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey
      });

      console.log('User is subscribed', subscription);

      // Send the subscription to the server
      const response = await fetch('/api/web-push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          subscription: subscription
        })
      });

      const data = await response.json();

      if (!data.success) {
        console.error('Failed to store subscription on server');
        return false;
      }

      this.isSubscribed = true;
      return true;
    } catch (error) {
      console.error('Failed to subscribe to push notifications', error);
      return false;
    }
  }

  /**
   * Unsubscribe from push notifications
   * 
   * @returns {Promise<boolean>} Whether unsubscription was successful
   */
  async unsubscribe() {
    if (!this.isPushSupported() || !this.swRegistration) {
      console.error('Push not supported or not initialized');
      return false;
    }

    try {
      // Get the current subscription
      const subscription = await this.swRegistration.pushManager.getSubscription();

      if (!subscription) {
        console.log('No subscription to unsubscribe from');
        this.isSubscribed = false;
        return true;
      }

      // Send the unsubscribe request to the server
      const response = await fetch('/api/web-push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          endpoint: subscription.endpoint
        })
      });

      // Unsubscribe locally
      await subscription.unsubscribe();

      this.isSubscribed = false;
      console.log('User is unsubscribed');
      return true;
    } catch (error) {
      console.error('Error unsubscribing', error);
      return false;
    }
  }

  /**
   * Send a test notification
   * 
   * @param {Object} options - Notification options
   * @param {string} options.title - Notification title
   * @param {string} options.body - Notification body
   * @param {string} options.image - Notification image URL (optional)
   * @param {Array} options.actions - Notification actions (optional)
   * @returns {Promise<boolean>} Whether test was successful
   */
  async sendTestNotification(options = {}) {
    try {
      const response = await fetch('/api/web-push/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          title: options.title,
          body: options.body,
          image: options.image,
          actions: options.actions
        })
      });

      const data = await response.json();
      return data.success;
    } catch (error) {
      console.error('Error sending test notification', error);
      return false;
    }
  }

  /**
   * Check if the user is subscribed
   * 
   * @returns {Promise<boolean>} Whether the user is subscribed
   */
  async checkSubscription() {
    if (!this.isPushSupported() || !this.swRegistration) {
      return false;
    }

    const subscription = await this.swRegistration.pushManager.getSubscription();
    this.isSubscribed = subscription !== null;
    return this.isSubscribed;
  }

  /**
   * Convert a base64 string to a Uint8Array for the applicationServerKey
   * 
   * @param {string} base64String - Base64 encoded string
   * @returns {Uint8Array} Uint8Array for applicationServerKey
   */
  urlB64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    
    return outputArray;
  }
}

// Create global instance
window.webPushClient = new WebPushClient(); 