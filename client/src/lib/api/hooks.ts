'use client';

import { useState, useEffect, useCallback } from 'react';
import { 
  getApiUsersMe, 
  getApiUsers, 
  getApiTenants, 
  getApiProjects, 
  getApiServices, 
  getApiRoles,
  getApiUsersAnalytics,
  getApiTenantsCurrent,
  postApiUsers,
  postApiAuthLogin,
  postApiAuthRegister
} from './generated';

import type {
  GetApiUsersMe200User,
  PostApiUsersBody,
  PostApiAuthLoginBody,
  PostApiAuthRegisterBody
} from './generated.schemas';

// Types
interface ApiError {
  message: string;
  status?: number;
  code?: string;
}

// API Configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

// Helper to get auth headers
function getAuthHeaders(): HeadersInit {
  const token = localStorage.getItem('auth_token');
  const tenantId = localStorage.getItem('tenant_id');
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  
  if (tenantId) {
    headers['X-Tenant-ID'] = tenantId;
  }
  
  return headers;
}

// Helper to handle API errors
function handleApiError(error: any): ApiError {
  if (error.response) {
    return {
      message: error.response.data?.message || error.response.data?.error || 'An error occurred',
      status: error.response.status,
      code: error.response.data?.code
    };
  }
  
  return {
    message: error.message || 'Network error occurred',
    status: 0
  };
}

// Auth hook
export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<GetApiUsersMe200User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is authenticated on mount
    const token = localStorage.getItem('auth_token');
    if (token) {
      setIsAuthenticated(true);
      // Fetch current user data
      fetchCurrentUser();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchCurrentUser = async () => {
    try {
      const response = await getApiUsersMe({
        headers: getAuthHeaders()
      });
      
      if (response.status === 200) {
        setUser(response.data.user);
        setIsAuthenticated(true);
      }
    } catch (error) {
      console.error('Failed to fetch current user:', error);
      logout();
    } finally {
      setLoading(false);
    }
  };

  const login = useCallback(async (email: string, password: string) => {
    try {
      const response = await postApiAuthLogin({
        email,
        password
      } as PostApiAuthLoginBody);
      
      if (response.status === 200 && response.data.accessToken) {
        localStorage.setItem('auth_token', response.data.accessToken);
        if (response.data.refreshToken) {
          localStorage.setItem('refresh_token', response.data.refreshToken);
        }
        setIsAuthenticated(true);
        await fetchCurrentUser();
        return { success: true };
      }
      
      return { success: false, error: 'Invalid credentials' };
    } catch (error) {
      const apiError = handleApiError(error);
      return { success: false, error: apiError.message };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('tenant_id');
    setIsAuthenticated(false);
    setUser(null);
  }, []);

  return {
    isAuthenticated,
    user,
    loading,
    login,
    logout,
    refetch: fetchCurrentUser
  };
}

// Tenant hook
export function useTenant() {
  const [tenantId, setTenantIdState] = useState<string | null>(null);
  const [currentTenant, setCurrentTenant] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Load tenant ID from localStorage on mount
    const savedTenantId = localStorage.getItem('tenant_id');
    if (savedTenantId) {
      setTenantIdState(savedTenantId);
      fetchCurrentTenant();
    }
  }, []);

  const fetchCurrentTenant = async () => {
    try {
      setLoading(true);
      const response = await getApiTenantsCurrent({
        headers: getAuthHeaders()
      });
      
      if (response.status === 200) {
        setCurrentTenant(response.data.data);
      }
    } catch (error) {
      console.error('Failed to fetch current tenant:', error);
    } finally {
      setLoading(false);
    }
  };

  const setTenantId = useCallback((id: string) => {
    localStorage.setItem('tenant_id', id);
    setTenantIdState(id);
    fetchCurrentTenant();
  }, []);

  const clearTenant = useCallback(() => {
    localStorage.removeItem('tenant_id');
    setTenantIdState(null);
    setCurrentTenant(null);
  }, []);

  return {
    tenantId,
    currentTenant,
    loading,
    setTenantId,
    clearTenant,
    refetch: fetchCurrentTenant
  };
}

// Generic API hook that works with the generated client
export function useApi<T>(
  apiCall: () => Promise<T>,
  dependencies: any[] = []
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await apiCall();
      setData(result);
    } catch (err) {
      setError(handleApiError(err));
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
  apiCall: (params: P) => Promise<T>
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
      const apiError = handleApiError(err);
      setError(apiError);
      throw apiError;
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

// Specific API hooks for common operations
export function useUsers(params?: {
  page?: number;
  limit?: number;
  q?: string;
  roles?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) {
  return useApi(() => getApiUsers({
    page: params?.page || 1,
    limit: params?.limit || 20,
    q: params?.q,
    roles: params?.roles,
    sortBy: params?.sortBy || 'createdAt',
    sortOrder: params?.sortOrder || 'desc'
  }, {
    headers: getAuthHeaders()
  }), [params]);
}

export function useTenants() {
  return useApi(() => getApiTenants({
    headers: getAuthHeaders()
  }), []);
}

export function useProjects() {
  return useApi(() => getApiProjects({
    headers: getAuthHeaders()
  }), []);
}

export function useServices() {
  return useApi(() => getApiServices({
    headers: getAuthHeaders()
  }), []);
}

export function useRoles() {
  return useApi(() => getApiRoles({
    headers: getAuthHeaders()
  }), []);
}

export function useUserAnalytics() {
  return useApi(() => getApiUsersAnalytics({
    headers: getAuthHeaders()
  }), []);
}

// Mutation hooks for common operations
export function useCreateUser() {
  return useMutation((userData: PostApiUsersBody) => 
    postApiUsers(userData, {
      headers: getAuthHeaders()
    })
  );
}

export function useUpdateUser() {
  return useMutation(({ id, ...userData }: { id: string } & Partial<PostApiUsersBody>) => 
    // Note: This would need to be implemented with the actual update endpoint
    Promise.reject(new Error('Update user endpoint not implemented'))
  );
}

export function useDeleteUser() {
  return useMutation((id: string) => 
    // Note: This would need to be implemented with the actual delete endpoint
    Promise.reject(new Error('Delete user endpoint not implemented'))
  );
}

// Registration hook
export function useRegister() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const register = useCallback(async (userData: {
    name: string;
    email: string;
    password: string;
    tenantName: string;
  }) => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await postApiAuthRegister({
        name: userData.name,
        email: userData.email,
        password: userData.password,
        tenantName: userData.tenantName
      } as PostApiAuthRegisterBody);
      
      if (response.status === 200) {
        return { success: true };
      }
      
      return { success: false, error: 'Registration failed' };
    } catch (err) {
      const apiError = handleApiError(err);
      setError(apiError);
      return { success: false, error: apiError.message };
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    register,
    loading,
    error
  };
} 