/**
 * WebAuthn Client-side Implementation
 * This file provides the client-side functionality for WebAuthn registration and authentication
 */

class WebAuthnClient {
  /**
   * Register a new WebAuthn credential
   * 
   * @param {Object} options - Registration options from the server
   * @param {string} credentialName - Name for the credential
   * @returns {Promise<Object>} - Registration result
   */
  async register(options, credentialName) {
    try {
      // Convert base64 challenge to ArrayBuffer
      options.challenge = this._base64ToArrayBuffer(options.challenge);
      
      // Convert user.id to ArrayBuffer
      options.user.id = this._base64ToArrayBuffer(options.user.id);
      
      // Convert excludeCredentials ids to ArrayBuffer
      if (options.excludeCredentials) {
        options.excludeCredentials = options.excludeCredentials.map(credential => {
          return {
            ...credential,
            id: this._base64ToArrayBuffer(credential.id)
          };
        });
      }
      
      // Create credential
      const credential = await navigator.credentials.create({
        publicKey: options
      });
      
      // Prepare credential for sending to server
      const credentialResponse = {
        id: credential.id,
        rawId: this._arrayBufferToBase64(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: this._arrayBufferToBase64(credential.response.clientDataJSON),
          attestationObject: this._arrayBufferToBase64(credential.response.attestationObject),
          transports: credential.response.getTransports ? credential.response.getTransports() : undefined
        },
        credentialName: credentialName
      };
      
      return credentialResponse;
    } catch (error) {
      console.error('WebAuthn registration error:', error);
      throw error;
    }
  }
  
  /**
   * Authenticate with an existing WebAuthn credential
   * 
   * @param {Object} options - Authentication options from the server
   * @returns {Promise<Object>} - Authentication result
   */
  async authenticate(options) {
    try {
      // Convert base64 challenge to ArrayBuffer
      options.challenge = this._base64ToArrayBuffer(options.challenge);
      
      // Convert allowCredentials ids to ArrayBuffer
      if (options.allowCredentials) {
        options.allowCredentials = options.allowCredentials.map(credential => {
          return {
            ...credential,
            id: this._base64ToArrayBuffer(credential.id)
          };
        });
      }
      
      // Get credential
      const credential = await navigator.credentials.get({
        publicKey: options
      });
      
      // Prepare credential for sending to server
      const credentialResponse = {
        id: credential.id,
        rawId: this._arrayBufferToBase64(credential.rawId),
        type: credential.type,
        response: {
          clientDataJSON: this._arrayBufferToBase64(credential.response.clientDataJSON),
          authenticatorData: this._arrayBufferToBase64(credential.response.authenticatorData),
          signature: this._arrayBufferToBase64(credential.response.signature),
          userHandle: credential.response.userHandle ? this._arrayBufferToBase64(credential.response.userHandle) : undefined
        }
      };
      
      return credentialResponse;
    } catch (error) {
      console.error('WebAuthn authentication error:', error);
      throw error;
    }
  }
  
  /**
   * Check if WebAuthn is supported in this browser
   * 
   * @returns {boolean} - Whether WebAuthn is supported
   */
  isSupported() {
    return window.PublicKeyCredential !== undefined;
  }
  
  /**
   * Check if the authenticator is platform (built-in) or cross-platform (external)
   * 
   * @returns {Promise<Object>} - Platform authenticator information
   */
  async getPlatformAuthenticatorAvailable() {
    if (!this.isSupported()) {
      return { available: false };
    }
    
    try {
      const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      return { available };
    } catch (error) {
      console.error('Error checking platform authenticator:', error);
      return { available: false, error: error.message };
    }
  }
  
  /**
   * Convert a base64 string to an ArrayBuffer
   * 
   * @param {string} base64 - Base64 string
   * @returns {ArrayBuffer} - Converted ArrayBuffer
   */
  _base64ToArrayBuffer(base64) {
    const binaryString = window.atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    return bytes.buffer;
  }
  
  /**
   * Convert an ArrayBuffer to a base64 string
   * 
   * @param {ArrayBuffer} buffer - ArrayBuffer to convert
   * @returns {string} - Base64 string
   */
  _arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    
    return window.btoa(binary);
  }
}

// Create global instance
window.webAuthnClient = new WebAuthnClient(); 