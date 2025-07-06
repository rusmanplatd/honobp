'use client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export interface CustomInstance<T = any> {
  data: T;
  status: number;
  headers: Headers;
}

export const customInstance = async <T>(
  config: RequestInit & { url: string }
): Promise<CustomInstance<T>> => {
  const { url, ...requestConfig } = config;
  
  // Build the full URL
  const fullUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
  
  // Get auth headers
  const authHeaders: HeadersInit = {};
  
  // Add auth token if available
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('auth_token');
    if (token) {
      authHeaders.Authorization = `Bearer ${token}`;
    }
    
    // Add tenant ID if available
    const tenantId = localStorage.getItem('tenant_id');
    if (tenantId) {
      authHeaders['X-Tenant-ID'] = tenantId;
    }
  }
  
  // Merge headers
  const headers = {
    'Content-Type': 'application/json',
    ...authHeaders,
    ...requestConfig.headers,
  };
  
  // Make the request
  const response = await fetch(fullUrl, {
    ...requestConfig,
    headers,
  });
  
  // Handle response
  const contentType = response.headers.get('content-type');
  let data: T;
  
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = (await response.text()) as unknown as T;
  }
  
  return {
    data,
    status: response.status,
    headers: response.headers,
  };
};

export default customInstance;
