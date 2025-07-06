'use client';

import { useState } from 'react';
import { useApi, useMutation, useAuth, useTenant } from '@/lib/api/hooks';
import { 
  getApiHealth, 
  postApiAuthLogin, 
  getApiUsers
} from '@/lib/api/generated';
import type { 
  PostApiAuthLoginBody,
  GetApiUsersParams,
  GetApiUsers200UsersItem
} from '@/lib/api/generated.schemas';

export default function ApiExample() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { isAuthenticated, login, logout } = useAuth();
  const { tenantId, setTenantId } = useTenant();

  // Health check - no auth required
  const { data: healthData, loading: healthLoading, error: healthError } = useApi(
    () => getApiHealth(),
    []
  );

  // Users list - requires auth
  const usersParams: GetApiUsersParams = { page: 1, limit: 10 };
  const { data: usersData, loading: usersLoading, error: usersError, refetch: refetchUsers } = useApi(
    () => getApiUsers(usersParams),
    [isAuthenticated] // Only fetch when authenticated
  );

  // Login mutation
  const { mutate: loginMutation, loading: loginLoading, error: loginError } = useMutation(
    (credentials: PostApiAuthLoginBody) => postApiAuthLogin(credentials)
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const response = await loginMutation({ email, password });
      
      if (response.status === 200 && response.data.success && response.data.accessToken) {
        // Store the token manually since we already have it
        localStorage.setItem('auth_token', response.data.accessToken);
        if (response.data.refreshToken) {
          localStorage.setItem('refresh_token', response.data.refreshToken);
        }
        
        // Refetch users now that we're authenticated
        refetchUsers();
      }
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  const handleLogout = () => {
    logout();
  };

  // Helper function to safely access users data
  const getUsersData = () => {
    if (usersData?.status === 200) {
      return usersData.data.users || [];
    }
    return [];
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-8">
      <h1 className="text-3xl font-bold text-center">HonoBP API Client Example</h1>
      
      {/* Health Check Section */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Health Check (No Auth)</h2>
        {healthLoading && <p className="text-blue-600">Loading health status...</p>}
        {healthError && <p className="text-red-600">Error: {healthError.message}</p>}
        {healthData && (
          <div className="bg-gray-50 p-4 rounded">
            <p className="text-sm text-gray-600">Status: {healthData.status}</p>
            <p className="text-sm text-gray-600">Response:</p>
            <pre className="text-xs bg-gray-100 p-2 rounded mt-2 overflow-auto">
              {JSON.stringify(healthData.data, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Authentication Section */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Authentication</h2>
        
        {!isAuthenticated ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            
            <button
              type="submit"
              disabled={loginLoading}
              className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              {loginLoading ? 'Logging in...' : 'Login'}
            </button>
            
            {loginError && (
              <p className="text-red-600 text-sm">Login failed: {loginError.message}</p>
            )}
          </form>
        ) : (
          <div className="space-y-4">
            <div className="bg-green-50 p-4 rounded">
              <p className="text-green-800">✓ Authenticated successfully!</p>
              {tenantId && (
                <p className="text-green-700 text-sm">Tenant ID: {tenantId}</p>
              )}
            </div>
            
            <button
              onClick={handleLogout}
              className="bg-red-600 text-white py-2 px-4 rounded-md hover:bg-red-700"
            >
              Logout
            </button>
          </div>
        )}
      </div>

      {/* Users List Section */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">Users List (Requires Auth)</h2>
        
        {!isAuthenticated ? (
          <p className="text-gray-600">Please login to view users.</p>
        ) : (
          <>
            {usersLoading && <p className="text-blue-600">Loading users...</p>}
            {usersError && <p className="text-red-600">Error: {usersError.message}</p>}
            {usersData && (
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <p className="text-sm text-gray-600">
                    Found {getUsersData().length} users
                  </p>
                  <button
                    onClick={refetchUsers}
                    className="text-blue-600 hover:text-blue-800 text-sm"
                  >
                    Refresh
                  </button>
                </div>
                
                {getUsersData().length > 0 ? (
                  <div className="grid gap-4">
                    {getUsersData().map((user: GetApiUsers200UsersItem) => (
                      <div key={user.id} className="bg-gray-50 p-4 rounded border">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="font-medium">{user.name}</h3>
                            <p className="text-sm text-gray-600">{user.email}</p>
                          </div>
                          <div className="text-right">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              user.active 
                                ? 'bg-green-100 text-green-800' 
                                : 'bg-red-100 text-red-800'
                            }`}>
                              {user.active ? 'Active' : 'Inactive'}
                            </span>
                            {user.emailVerified && (
                              <span className="ml-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                Verified
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-600">No users found.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* API Response Examples */}
      <div className="bg-white rounded-lg shadow-md p-6">
        <h2 className="text-xl font-semibold mb-4">API Response Structure</h2>
        <div className="space-y-4">
          <div>
            <h3 className="font-medium text-gray-700">Health Response:</h3>
            <p className="text-sm text-gray-600">
              The API returns responses with `status`, `data`, and `headers` fields.
            </p>
          </div>
          
          <div>
            <h3 className="font-medium text-gray-700">Authentication:</h3>
            <p className="text-sm text-gray-600">
              Login response includes `accessToken` field for authentication.
            </p>
          </div>
          
          <div>
            <h3 className="font-medium text-gray-700">Error Handling:</h3>
            <p className="text-sm text-gray-600">
              All API calls are wrapped with proper error handling and TypeScript types.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
} 