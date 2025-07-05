'use client';

import { useState, useEffect, useCallback } from 'react';

// Types
interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

interface ApiResponse<T> {
  data: T;
  status: number;
  headers: Headers;
}

interface ApiError {
  message: string;
  status?: number;
}

// Auth hook
export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is authenticated on mount
    const token = localStorage.getItem('auth_token');
    if (token) {
      setIsAuthenticated(true);
      // You would typically validate the token here
      // For now, we'll just set a mock user
      setUser({
        id: '1',
        name: 'John Doe',
        email: 'john.doe@example.com',
        avatarUrl: '/avatars/01.png'
      });
    }
    setLoading(false);
  }, []);

  const login = useCallback((token: string) => {
    localStorage.setItem('auth_token', token);
    setIsAuthenticated(true);
    // Set mock user - in real app, you'd decode the token or fetch user data
    setUser({
      id: '1',
      name: 'John Doe',
      email: 'john.doe@example.com',
      avatarUrl: '/avatars/01.png'
    });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('tenant_id');
    setIsAuthenticated(false);
    setUser(null);
  }, []);

  return {
    isAuthenticated,
    user,
    loading,
    login,
    logout
  };
}

// Tenant hook
export function useTenant() {
  const [tenantId, setTenantIdState] = useState<string | null>(null);

  useEffect(() => {
    // Load tenant ID from localStorage on mount
    const savedTenantId = localStorage.getItem('tenant_id');
    if (savedTenantId) {
      setTenantIdState(savedTenantId);
    }
  }, []);

  const setTenantId = useCallback((id: string) => {
    localStorage.setItem('tenant_id', id);
    setTenantIdState(id);
  }, []);

  const clearTenant = useCallback(() => {
    localStorage.removeItem('tenant_id');
    setTenantIdState(null);
  }, []);

  return {
    tenantId,
    setTenantId,
    clearTenant
  };
}

// Generic API hook
export function useApi<T>(
  apiCall: () => Promise<ApiResponse<T>>,
  dependencies: any[] = []
) {
  const [data, setData] = useState<ApiResponse<T> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await apiCall();
      setData(result);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, dependencies);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    data,
    loading,
    error,
    refetch: fetchData
  };
}

// Mutation hook
export function useMutation<T, P>(
  apiCall: (params: P) => Promise<ApiResponse<T>>
) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const mutate = useCallback(async (params: P) => {
    try {
      setLoading(true);
      setError(null);
      const result = await apiCall(params);
      return result;
    } catch (err) {
      setError(err as ApiError);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [apiCall]);

  return {
    mutate,
    loading,
    error
  };
} 