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
  return useApi(() => 
    // Mock data for tenants
    Promise.resolve({
      success: true,
      data: [
        { 
          id: '1', 
          name: 'Acme Corp', 
          domain: 'acme.com', 
          status: 'active',
          slug: 'acme-corp',
          description: 'Leading technology company',
          active: true,
          _count: { projects: 5, users: 25 },
          createdAt: '2024-01-10T10:00:00Z',
          updatedAt: '2024-01-15T12:00:00Z'
        },
        { 
          id: '2', 
          name: 'Tech Solutions', 
          domain: 'techsol.com', 
          status: 'active',
          slug: 'tech-solutions',
          description: 'Software solutions provider',
          active: true,
          _count: { projects: 3, users: 15 },
          createdAt: '2024-01-08T14:00:00Z',
          updatedAt: '2024-01-12T16:00:00Z'
        },
        { 
          id: '3', 
          name: 'StartupXYZ', 
          domain: 'startupxyz.com', 
          status: 'inactive',
          slug: 'startupxyz',
          description: 'Innovative startup company',
          active: false,
          _count: { projects: 1, users: 5 },
          createdAt: '2024-01-05T09:00:00Z',
          updatedAt: '2024-01-10T11:00:00Z'
        }
      ]
    })
  , [params]);
}

export function useProjects(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) {
  return useApi(() => 
    // Mock data for projects
    Promise.resolve({
      success: true,
      data: [
        { 
          id: '1', 
          name: 'Project Alpha', 
          status: 'active' as const, 
          description: 'Main platform project',
          tenantId: 'tenant123',
          createdAt: '2024-01-10T10:00:00Z',
          updatedAt: '2024-01-15T12:00:00Z'
        },
        { 
          id: '2', 
          name: 'Project Beta', 
          status: 'inactive' as const, 
          description: 'Mobile app project',
          tenantId: 'tenant123',
          createdAt: '2024-01-08T14:00:00Z',
          updatedAt: '2024-01-12T16:00:00Z'
        },
        { 
          id: '3', 
          name: 'Project Gamma', 
          status: 'completed' as const, 
          description: 'Analytics dashboard',
          tenantId: 'tenant123',
          createdAt: '2024-01-05T09:00:00Z',
          updatedAt: '2024-01-14T11:00:00Z'
        },
        { 
          id: '4', 
          name: 'Project Delta', 
          status: 'archived' as const, 
          description: 'Legacy system migration',
          tenantId: 'tenant123',
          createdAt: '2023-12-01T09:00:00Z',
          updatedAt: '2023-12-31T17:00:00Z'
        }
      ]
    })
  , [params]);
}

export function useServices(params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
}) {
  return useApi(() => 
    // Mock data for services
    Promise.resolve({
      success: true,
      data: [
        { 
          id: '1', 
          name: 'Auth Service', 
          status: 'active' as const, 
          url: 'https://auth.example.com',
          description: 'Authentication and authorization service',
          version: '1.2.3',
          createdAt: '2024-01-10T10:00:00Z',
          updatedAt: '2024-01-15T12:00:00Z'
        },
        { 
          id: '2', 
          name: 'Payment Service', 
          status: 'active' as const, 
          url: 'https://payment.example.com',
          description: 'Payment processing service',
          version: '2.1.0',
          createdAt: '2024-01-08T14:00:00Z',
          updatedAt: '2024-01-12T16:00:00Z'
        },
        { 
          id: '3', 
          name: 'Email Service', 
          status: 'maintenance' as const, 
          url: 'https://email.example.com',
          description: 'Email notification service',
          version: '1.5.2',
          createdAt: '2024-01-05T09:00:00Z',
          updatedAt: '2024-01-14T11:00:00Z'
        },
        { 
          id: '4', 
          name: 'Analytics Service', 
          status: 'inactive' as const, 
          url: 'https://analytics.example.com',
          description: 'Data analytics and reporting service',
          version: '0.9.1',
          createdAt: '2024-01-01T08:00:00Z',
          updatedAt: '2024-01-10T10:00:00Z'
        },
        { 
          id: '5', 
          name: 'Legacy API', 
          status: 'deprecated' as const, 
          url: 'https://legacy.example.com',
          description: 'Legacy API service (deprecated)',
          version: '0.5.0',
          createdAt: '2023-12-01T08:00:00Z',
          updatedAt: '2023-12-31T17:00:00Z'
        }
      ]
    })
  , [params]);
}

export function useRoles() {
  return useApi(() => getApiRoles({
    headers: getAuthHeaders()
  }), []);
}

export function useUserAnalytics() {
  return useApi(() => 
    // Mock data for analytics
    Promise.resolve({
      success: true,
      data: {
        totalUsers: 1250,
        activeUsers: 890,
        newUsers: 45,
        userGrowth: 12.5
      }
    })
  , []);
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
  return useApi(() => 
    // Mock data for notifications
    Promise.resolve({
      status: 200,
      data: [
        {
          id: '1',
          title: 'System Maintenance',
          message: 'Scheduled maintenance will occur tonight',
          type: 'info' as const,
          priority: 'medium' as const,
          status: 'sent' as const,
          read: true,
          userId: undefined,
          tenantId: 'tenant123',
          createdAt: '2024-01-15T10:00:00Z',
          updatedAt: '2024-01-15T10:00:00Z'
        },
        {
          id: '2',
          title: 'Security Alert',
          message: 'Suspicious login attempt detected',
          type: 'warning' as const,
          priority: 'high' as const,
          status: 'sent' as const,
          read: false,
          userId: 'user123456789',
          tenantId: 'tenant123',
          createdAt: '2024-01-14T15:30:00Z',
          updatedAt: '2024-01-14T15:30:00Z'
        },
        {
          id: '3',
          title: 'Update Available',
          message: 'A new version of the application is available',
          type: 'success' as const,
          priority: 'low' as const,
          status: 'draft' as const,
          read: false,
          userId: undefined,
          tenantId: 'tenant123',
          scheduledFor: '2024-01-16T09:00:00Z',
          createdAt: '2024-01-15T14:00:00Z',
          updatedAt: '2024-01-15T14:00:00Z'
        },
        {
          id: '4',
          title: 'Scheduled Maintenance',
          message: 'System will be down for maintenance this weekend',
          type: 'warning' as const,
          priority: 'medium' as const,
          status: 'scheduled' as const,
          read: false,
          userId: undefined,
          tenantId: 'tenant123',
          scheduledFor: '2024-01-20T02:00:00Z',
          createdAt: '2024-01-15T16:00:00Z',
          updatedAt: '2024-01-15T16:00:00Z'
        },
        {
          id: '5',
          title: 'Email Delivery Failed',
          message: 'Failed to send email notification to user',
          type: 'error' as const,
          priority: 'urgent' as const,
          status: 'failed' as const,
          read: false,
          userId: 'user987654321',
          tenantId: 'tenant123',
          createdAt: '2024-01-15T18:00:00Z',
          updatedAt: '2024-01-15T18:00:00Z'
        }
      ],
      totalItems: 5
    })
  , [params]);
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
  return useApi(() => 
    // Mock data for system metrics
    Promise.resolve({
      status: 200,
      data: {
        system: {
          status: 'healthy',
          uptime: '5 days, 12 hours',
          activeUsers: 1250,
          requestsPerMinute: 45
        },
        resources: {
          cpu: 65,
          memory: 78,
          disk: 45,
          network: 23
        }
      }
    })
  , []);
}

export function useHealthCheck() {
  return useApi(() => 
    // Mock data for health check
    Promise.resolve({
      status: 200,
      data: {
        api: { status: 'healthy', responseTime: 120 },
        database: { status: 'healthy', responseTime: 45 },
        cache: { status: 'healthy', responseTime: 12 },
        auth: { status: 'healthy', responseTime: 89 }
      }
    })
  , []);
}

export function useObservabilityMetrics() {
  return useApi(() => 
    // Mock data for observability metrics
    Promise.resolve({
      status: 200,
      data: {
        performance: {
          avgResponseTime: 145,
          errorRate: 0.02,
          throughput: 1250
        },
        database: {
          connections: 45,
          queries: 2340,
          slowQueries: 12
        }
      }
    })
  , []);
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