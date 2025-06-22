/**
 * Example WebSocket client for the notification system
 * 
 * This example demonstrates how to connect to the WebSocket server,
 * receive notifications, and handle reconnection.
 */

class NotificationClient {
  constructor(apiUrl, getToken) {
    this.apiUrl = apiUrl;
    this.getToken = getToken;
    this.ws = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.pingInterval = null;
    this.listeners = {
      notification: [],
      connectionChange: [],
      error: []
    };
  }

  connect() {
    const token = this.getToken();
    if (!token) {
      this._emitError('No token available');
      return;
    }

    this.ws = new WebSocket(`${this.apiUrl}/ws?token=${token}`);

    this.ws.onopen = () => {
      console.log('WebSocket connected');
      this._emit('connectionChange', 'connected');
      this.reconnectAttempts = 0;
      this.startPingInterval();
    };

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        this.handleMessage(data);
      } catch (error) {
        this._emitError('Failed to parse message', error);
      }
    };

    this.ws.onclose = (event) => {
      console.log('WebSocket disconnected', event.code, event.reason);
      this._emit('connectionChange', 'disconnected');
      this.stopPingInterval();
      this.attemptReconnect();
    };

    this.ws.onerror = (error) => {
      this._emitError('WebSocket error', error);
    };
  }

  handleMessage(data) {
    switch (data.type) {
      case 'connection':
        console.log('Connection status:', data.message);
        break;
      case 'notification':
        this._emit('notification', data.data);
        break;
      case 'error':
        this._emitError('Server error', data.error);
        break;
      case 'pong':
        // Ping response received
        break;
      default:
        console.warn('Unknown message type:', data.type);
    }
  }

  sendPing() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'ping' }));
    }
  }

  markAsRead(notificationId) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'read',
        notificationId
      }));
    }
  }

  refreshToken() {
    const token = this.getToken();
    if (!token) return;

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'auth_refresh',
        token
      }));
    }
  }

  startPingInterval() {
    this.pingInterval = setInterval(() => this.sendPing(), 30000);
  }

  stopPingInterval() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this._emitError('Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    
    console.log(`Attempting to reconnect in ${delay}ms (attempt ${this.reconnectAttempts})`);
    this._emit('connectionChange', 'reconnecting');
    
    setTimeout(() => this.connect(), delay);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.stopPingInterval();
    this._emit('connectionChange', 'disconnected');
  }

  addEventListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event].push(callback);
    }
  }

  removeEventListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }

  _emit(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error('Error in event listener:', error);
        }
      });
    }
  }

  _emitError(message, error) {
    console.error(message, error);
    this._emit('error', { message, error });
  }
}

// Example usage
function exampleUsage() {
  // Function to get the token (in a real app, this would come from your auth system)
  const getToken = () => {
    return localStorage.getItem('jwt_token') || sessionStorage.getItem('jwt_token');
  };

  // Create the client
  const client = new NotificationClient('https://api.example.com', getToken);

  // Add event listeners
  client.addEventListener('notification', (notification) => {
    console.log('Received notification:', notification);
    
    // Display the notification to the user
    // This is where you would integrate with your UI framework
    showNotification(notification);
  });

  client.addEventListener('connectionChange', (status) => {
    console.log('Connection status changed:', status);
    
    // Update UI to show connection status
    updateConnectionStatus(status);
  });

  client.addEventListener('error', (error) => {
    console.error('Notification client error:', error);
    
    // Handle errors (e.g., show a message to the user)
    showErrorMessage(error.message);
  });

  // Connect to the WebSocket server
  client.connect();

  // Example function to mark a notification as read
  window.markNotificationAsRead = (notificationId) => {
    client.markAsRead(notificationId);
  };

  // Example function to disconnect when the user logs out
  window.logoutAndDisconnect = () => {
    client.disconnect();
    localStorage.removeItem('jwt_token');
    sessionStorage.removeItem('jwt_token');
  };

  // Example function to refresh the token
  window.refreshAuthToken = (newToken) => {
    localStorage.setItem('jwt_token', newToken);
    client.refreshToken();
  };

  // Example UI helper functions
  function showNotification(notification) {
    // Create a notification element
    const notificationElement = document.createElement('div');
    notificationElement.className = 'notification';
    notificationElement.innerHTML = `
      <h3>${notification.title}</h3>
      <p>${notification.body}</p>
      <small>${new Date(notification.createdAt).toLocaleString()}</small>
      <button onclick="markNotificationAsRead('${notification.id}')">Mark as Read</button>
    `;
    
    // Add to notification container
    const container = document.getElementById('notifications-container');
    if (container) {
      container.appendChild(notificationElement);
    }
  }

  function updateConnectionStatus(status) {
    const statusElement = document.getElementById('connection-status');
    if (statusElement) {
      statusElement.textContent = `Status: ${status}`;
      statusElement.className = `status-${status}`;
    }
  }

  function showErrorMessage(message) {
    const errorElement = document.createElement('div');
    errorElement.className = 'error-message';
    errorElement.textContent = message;
    
    // Add to error container
    const container = document.getElementById('error-container');
    if (container) {
      container.appendChild(errorElement);
      
      // Auto-remove after 5 seconds
      setTimeout(() => {
        errorElement.remove();
      }, 5000);
    }
  }
}

// Run the example if in a browser environment
if (typeof window !== 'undefined') {
  // Wait for DOM to be ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', exampleUsage);
  } else {
    exampleUsage();
  }
}

// Export for module usage
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { NotificationClient };
} 