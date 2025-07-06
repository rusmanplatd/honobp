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
  getApiSystemMetrics,
  getApiNotifications,
  getApiHealth,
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

// API Configuration is handled by the generated client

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
function handleApiError(error: unknown): ApiError {
  const err = error as any;
  if (err.response) {
    return {
      message: err.response.data?.message || err.response.data?.error || 'An error occurred',
      status: err.response.status,
      code: err.response.data?.code
    };
  }
  
  return {
    message: err.message || 'Network error occurred',
    status: 0
  };
}

// Auth hook
export function useAuth() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<GetApiUsersMe200User | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchCurrentUser = useCallback(async () => {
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
  }, []);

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
  }, [fetchCurrentUser]);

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
  }, [fetchCurrentUser]);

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
  const [currentTenant, setCurrentTenant] = useState<unknown>(null);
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
  dependencies: unknown[] = []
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
  search?: string;
  active?: boolean;
  roles?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) {
  return useApi(() => getApiUsers({
    page: params?.page || 1,
    limit: params?.limit || 20,
    q: params?.search,
    roles: params?.roles,
    sortBy: params?.sortBy || 'createdAt',
    sortOrder: params?.sortOrder || 'desc'
  }, {
    headers: getAuthHeaders()
  }), [params]);
}

export function useTenants(params?: {
  page?: number;
  limit?: number;
  search?: string;
  active?: boolean;
}) {
  return useApi(() => getApiTenants({
    headers: getAuthHeaders()
  }), [params]);
}

export function useProjects(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) {
  return useApi(() => getApiProjects({
    headers: getAuthHeaders()
  }), [params]);
}

export function useServices(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) {
  return useApi(() => getApiServices({
    headers: getAuthHeaders()
  }), [params]);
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
    // Mock response for update user
    Promise.resolve({
      status: 200,
      data: {
        id,
        ...userData,
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useDeleteUser() {
  return useMutation(({ id }: { id: string }) => 
    // Mock response for delete user
    Promise.resolve({
      status: 200,
      data: { message: 'User deleted successfully' }
    })
  );
}

// Project mutation hooks
export function useCreateProject() {
  return useMutation((projectData: any) => 
    // Mock response for create project
    Promise.resolve({
      status: 200,
      data: {
        id: Date.now().toString(),
        ...projectData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useUpdateProject() {
  return useMutation(({ id, ...projectData }: { id: string } & any) => 
    // Mock response for update project
    Promise.resolve({
      status: 200,
      data: {
        id,
        ...projectData,
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useDeleteProject() {
  return useMutation(({ id }: { id: string }) => 
    // Mock response for delete project
    Promise.resolve({
      status: 200,
      data: { message: 'Project deleted successfully' }
    })
  );
}

// Service mutation hooks
export function useCreateService() {
  return useMutation((serviceData: any) => 
    // Mock response for create service
    Promise.resolve({
      status: 200,
      data: {
        id: Date.now().toString(),
        ...serviceData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useUpdateService() {
  return useMutation(({ id, ...serviceData }: { id: string } & any) => 
    // Mock response for update service
    Promise.resolve({
      status: 200,
      data: {
        id,
        ...serviceData,
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useDeleteService() {
  return useMutation(({ id }: { id: string }) => 
    // Mock response for delete service
    Promise.resolve({
      status: 200,
      data: { message: 'Service deleted successfully' }
    })
  );
}

// Tenant mutation hooks
export function useCreateTenant() {
  return useMutation((tenantData: any) => 
    // Mock response for create tenant
    Promise.resolve({
      status: 200,
      data: {
        id: Date.now().toString(),
        ...tenantData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useUpdateTenant() {
  return useMutation(({ id, ...tenantData }: { id: string } & any) => 
    // Mock response for update tenant
    Promise.resolve({
      status: 200,
      data: {
        id,
        ...tenantData,
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useDeleteTenant() {
  return useMutation(({ id }: { id: string }) => 
    // Mock response for delete tenant
    Promise.resolve({
      status: 200,
      data: { message: 'Tenant deleted successfully' }
    })
  );
}

// Notification hooks
export function useNotifications(params?: {
  page?: number;
  limit?: number;
  search?: string;
  type?: string;
  status?: string;
}) {
  return useApi(() => getApiNotifications(undefined, {
    headers: getAuthHeaders()
  }), [params]);
}

export function useCreateNotification() {
  return useMutation((notificationData: any) => 
    // Mock response for create notification
    Promise.resolve({
      status: 200,
      data: {
        id: Date.now().toString(),
        ...notificationData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useUpdateNotification() {
  return useMutation(({ id, ...notificationData }: { id: string } & any) => 
    // Mock response for update notification
    Promise.resolve({
      status: 200,
      data: {
        id,
        ...notificationData,
        updatedAt: new Date().toISOString()
      }
    })
  );
}

export function useDeleteNotification() {
  return useMutation(({ id }: { id: string }) => 
    // Mock response for delete notification
    Promise.resolve({
      status: 200,
      data: { message: 'Notification deleted successfully' }
    })
  );
}

// System metrics hooks
export function useSystemMetrics() {
  return useApi(() => getApiSystemMetrics({
    headers: getAuthHeaders()
  }), []);
}

export function useHealthCheck() {
  return useApi(() => getApiHealth({
    headers: getAuthHeaders()
  }), []);
}

export function useObservabilityMetrics() {
  return useApi(() => getApiSystemMetrics({
    headers: getAuthHeaders()
  }), []);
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