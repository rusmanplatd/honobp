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

interface AuthState {
  isAuthenticated: boolean;
  user: GetApiUsersMe200User | null;
  token: string | null;
  loading: boolean;
}

interface TenantState {
  tenantId: string | null;
  tenant: any | null;
}

// Helper to handle API errors
function handleApiError(error: any): ApiError {
  if (error?.response?.data?.message) {
    return {
      message: error.response.data.message,
      status: error.response.status,
      code: error.response.data.code,
    };
  }
  
  if (error?.message) {
    return {
      message: error.message,
      status: error.status,
    };
  }
  
  return {
    message: 'An unexpected error occurred',
    status: 500,
  };
}

// Authentication hook
export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>({
    isAuthenticated: false,
    user: null,
    token: null,
    loading: true,
  });

  // Initialize auth state on mount
  useEffect(() => {
    const token = localStorage.getItem('auth_token');
    const userStr = localStorage.getItem('user');
    
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        setAuthState({
          isAuthenticated: true,
          user,
          token,
          loading: false,
        });
      } catch (error) {
        // Clear invalid data
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
        setAuthState({
          isAuthenticated: false,
          user: null,
          token: null,
          loading: false,
        });
      }
    } else {
      setAuthState({
        isAuthenticated: false,
        user: null,
        token: null,
        loading: false,
      });
    }
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const response = await postApiAuthLogin({ email, password });
      
      if (response.status === 200 && response.data.success && response.data.accessToken) {
        const token = response.data.accessToken;
        
        // Store token
        localStorage.setItem('auth_token', token);
        if (response.data.refreshToken) {
          localStorage.setItem('refresh_token', response.data.refreshToken);
        }
        
                 // Fetch user data
         try {
           const userResponse = await getApiUsersMe();
           if (userResponse.status === 200) {
             const user = userResponse.data.user;
             localStorage.setItem('user', JSON.stringify(user));
             
             setAuthState({
               isAuthenticated: true,
               user,
               token,
               loading: false,
             });
             
             return { success: true };
           }
         } catch (userError) {
           console.warn('Failed to fetch user data:', userError);
         }
        
        // If user fetch fails, still consider login successful
        setAuthState({
          isAuthenticated: true,
          user: null,
          token,
          loading: false,
        });
        
        return { success: true };
             } else {
         // Handle error responses
         if (response.status === 401 || response.status === 500) {
           const errorData = response.data as any;
           return { 
             success: false, 
             error: errorData.error?.message || 'Login failed' 
           };
         }
         return { 
           success: false, 
           error: 'Login failed' 
         };
       }
    } catch (error) {
      console.error('Login error:', error);
      return { 
        success: false, 
        error: handleApiError(error).message 
      };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    localStorage.removeItem('tenant_id');
    
    setAuthState({
      isAuthenticated: false,
      user: null,
      token: null,
      loading: false,
    });
  }, []);

  const updateUser = useCallback((user: GetApiUsersMe200User) => {
    localStorage.setItem('user', JSON.stringify(user));
    setAuthState(prev => ({
      ...prev,
      user,
    }));
  }, []);

  return {
    ...authState,
    login,
    logout,
    updateUser,
  };
}

// Tenant hook
export function useTenant() {
  const [tenantState, setTenantState] = useState<TenantState>({
    tenantId: null,
    tenant: null,
  });

  // Initialize tenant state on mount
  useEffect(() => {
    const tenantId = localStorage.getItem('tenant_id');
    const tenantStr = localStorage.getItem('tenant');
    
    if (tenantId) {
      try {
        const tenant = tenantStr ? JSON.parse(tenantStr) : null;
        setTenantState({
          tenantId,
          tenant,
        });
      } catch (error) {
        localStorage.removeItem('tenant_id');
        localStorage.removeItem('tenant');
        setTenantState({
          tenantId: null,
          tenant: null,
        });
      }
    }
  }, []);

  const setTenantId = useCallback((tenantId: string) => {
    localStorage.setItem('tenant_id', tenantId);
    setTenantState(prev => ({
      ...prev,
      tenantId,
    }));
  }, []);

  const clearTenant = useCallback(() => {
    localStorage.removeItem('tenant_id');
    localStorage.removeItem('tenant');
    setTenantState({
      tenantId: null,
      tenant: null,
    });
  }, []);

  const updateTenant = useCallback((tenant: any) => {
    localStorage.setItem('tenant', JSON.stringify(tenant));
    setTenantState(prev => ({
      ...prev,
      tenant,
    }));
  }, []);

  return {
    ...tenantState,
    setTenantId,
    clearTenant,
    updateTenant,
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

// Mutation hook for POST/PUT/DELETE operations
export function useMutation<TData, TVariables = void>(
  mutationFn: (variables: TVariables) => Promise<TData>
) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const mutate = useCallback(async (variables: TVariables): Promise<TData> => {
    try {
      setLoading(true);
      setError(null);
      const result = await mutationFn(variables);
      return result;
    } catch (err) {
      const apiError = handleApiError(err);
      setError(apiError);
      throw apiError;
    } finally {
      setLoading(false);
    }
  }, [mutationFn]);

  const reset = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return {
    mutate,
    loading,
    error,
    reset,
  };
}

// Specific hooks for common operations
export function useUsers(params?: any) {
  return useApi(() => getApiUsers(params), [params]);
}

export function useProjects(params?: any) {
  return useApi(() => getApiProjects(params), [params]);
}

export function useServices(params?: any) {
  return useApi(() => getApiServices(params), [params]);
}

export function useRoles(params?: any) {
  return useApi(() => getApiRoles(params), [params]);
}

export function useTenants(params?: any) {
  return useApi(() => getApiTenants(params), [params]);
}

export function useNotifications(params?: any) {
  return useApi(() => getApiNotifications(params), [params]);
}

export function useSystemMetrics() {
  return useApi(() => getApiSystemMetrics(), []);
}

export function useHealth() {
  return useApi(() => getApiHealth(), []);
}

// Additional hooks for mutations
export function useRegister() {
  return useMutation((data: PostApiAuthRegisterBody) => postApiAuthRegister(data));
}

export function useCreateUser() {
  return useMutation((data: PostApiUsersBody) => postApiUsers(data));
}

export function useUpdateUser() {
  return useMutation((data: any) => {
    // This would need the actual update function from generated client
    throw new Error('Update user function not implemented');
  });
}

export function useDeleteUser() {
  return useMutation((userId: string) => {
    // This would need the actual delete function from generated client
    throw new Error('Delete user function not implemented');
  });
}

export function useCreateProject() {
  return useMutation((data: any) => {
    // This would need the actual create project function from generated client
    throw new Error('Create project function not implemented');
  });
}

export function useUpdateProject() {
  return useMutation((data: any) => {
    // This would need the actual update project function from generated client
    throw new Error('Update project function not implemented');
  });
}

export function useDeleteProject() {
  return useMutation((projectId: string) => {
    // This would need the actual delete project function from generated client
    throw new Error('Delete project function not implemented');
  });
}

export function useCreateService() {
  return useMutation((data: any) => {
    // This would need the actual create service function from generated client
    throw new Error('Create service function not implemented');
  });
}

export function useUpdateService() {
  return useMutation((data: any) => {
    // This would need the actual update service function from generated client
    throw new Error('Update service function not implemented');
  });
}

export function useDeleteService() {
  return useMutation((serviceId: string) => {
    // This would need the actual delete service function from generated client
    throw new Error('Delete service function not implemented');
  });
}

export function useCreateTenant() {
  return useMutation((data: any) => {
    // This would need the actual create tenant function from generated client
    throw new Error('Create tenant function not implemented');
  });
}

export function useUpdateTenant() {
  return useMutation((data: any) => {
    // This would need the actual update tenant function from generated client
    throw new Error('Update tenant function not implemented');
  });
}

export function useDeleteTenant() {
  return useMutation((tenantId: string) => {
    // This would need the actual delete tenant function from generated client
    throw new Error('Delete tenant function not implemented');
  });
}

export function useCreateNotification() {
  return useMutation((data: any) => {
    // This would need the actual create notification function from generated client
    throw new Error('Create notification function not implemented');
  });
}

export function useUpdateNotification() {
  return useMutation((data: any) => {
    // This would need the actual update notification function from generated client
    throw new Error('Update notification function not implemented');
  });
}

export function useDeleteNotification() {
  return useMutation((notificationId: string) => {
    // This would need the actual delete notification function from generated client
    throw new Error('Delete notification function not implemented');
  });
}

export function useUserAnalytics() {
  return useApi(() => getApiUsersAnalytics(), []);
}

export function useHealthCheck() {
  return useApi(() => getApiHealth(), []);
}

export function useObservabilityMetrics() {
  return useMutation((data: any) => {
    // This would need the actual observability metrics function from generated client
    throw new Error('Observability metrics function not implemented');
  });
} 