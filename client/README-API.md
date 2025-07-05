# HonoBP API Client (Orval)

This document explains how to use the Orval-generated API client for the HonoBP backend.

## Overview

The API client is automatically generated from the OpenAPI specification using [Orval](https://orval.dev/). It provides:

- ✅ Type-safe API calls
- ✅ Automatic request/response typing
- ✅ Authentication handling
- ✅ React hooks for easy integration
- ✅ Error handling

## Generated Files

```
src/lib/api/
├── generated.ts          # Main API functions
├── generated.schemas.ts  # TypeScript types
├── client.ts            # API client wrapper
├── mutator.ts           # Custom fetch wrapper
└── hooks.ts             # React hooks
```

## Configuration

### Environment Variables

Create a `.env.local` file in the client directory:

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
```

### Orval Configuration

The `orval.config.ts` file is already configured to:

- Read OpenAPI spec from `../public/docs/openapi.json`
- Generate TypeScript client with fetch
- Use split mode for better organization
- Apply prettier formatting

## Usage Examples

### 1. Basic API Call (No Auth)

```tsx
import { useApi } from '@/lib/api/hooks';
import { getApiHealth } from '@/lib/api/generated';

function HealthCheck() {
  const { data, loading, error } = useApi(() => getApiHealth(), []);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error.message}</div>;
  
  return <div>Status: {data?.data.status}</div>;
}
```

### 2. Authentication

```tsx
import { useMutation, useAuth } from '@/lib/api/hooks';
import { postApiAuthLogin } from '@/lib/api/generated';
import type { PostApiAuthLoginBody } from '@/lib/api/generated.schemas';

function LoginForm() {
  const { login } = useAuth();
  const { mutate: loginMutation, loading, error } = useMutation(
    (credentials: PostApiAuthLoginBody) => postApiAuthLogin(credentials)
  );

  const handleLogin = async (email: string, password: string) => {
    try {
      const response = await loginMutation({ email, password });
      
      if (response.status === 200 && response.data.accessToken) {
        login(response.data.accessToken);
      }
    } catch (error) {
      console.error('Login failed:', error);
    }
  };

  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      handleLogin(email, password);
    }}>
      {/* Form fields */}
    </form>
  );
}
```

### 3. Authenticated API Calls

```tsx
import { useApi } from '@/lib/api/hooks';
import { getApiUsers } from '@/lib/api/generated';
import type { GetApiUsersParams } from '@/lib/api/generated.schemas';

function UsersList() {
  const params: GetApiUsersParams = { page: 1, limit: 10 };
  const { data, loading, error, refetch } = useApi(
    () => getApiUsers(params),
    []
  );

  // The custom mutator automatically adds Authorization header
  // if token is stored in localStorage

  return (
    <div>
      {data?.status === 200 && data.data.users?.map(user => (
        <div key={user.id}>{user.name}</div>
      ))}
    </div>
  );
}
```

### 4. Mutations (POST/PUT/DELETE)

```tsx
import { useMutation } from '@/lib/api/hooks';
import { postApiUsers } from '@/lib/api/generated';
import type { PostApiUsersBody } from '@/lib/api/generated.schemas';

function CreateUser() {
  const { mutate: createUser, loading, error } = useMutation(
    (userData: PostApiUsersBody) => postApiUsers(userData)
  );

  const handleSubmit = async (userData: PostApiUsersBody) => {
    try {
      const response = await createUser(userData);
      console.log('User created:', response.data);
    } catch (error) {
      console.error('Failed to create user:', error);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Form fields */}
    </form>
  );
}
```

## React Hooks

### `useApi(apiCall, dependencies)`

For GET requests and data fetching:

```tsx
const { data, loading, error, refetch } = useApi(
  () => getApiUsers({ page: 1 }),
  [page] // Dependencies that trigger refetch
);
```

### `useMutation(apiCall)`

For POST/PUT/DELETE operations:

```tsx
const { mutate, loading, error } = useMutation(
  (data) => postApiUsers(data)
);
```

### `useAuth()`

For authentication state management:

```tsx
const { isAuthenticated, login, logout } = useAuth();
```

### `useTenant()`

For multi-tenant support:

```tsx
const { tenantId, setTenantId, clearTenant } = useTenant();
```

## API Response Structure

All API responses follow this structure:

```typescript
{
  status: number;        // HTTP status code
  data: ResponseType;    // Actual response data
  headers: Headers;      // Response headers
}
```

## Authentication Flow

1. Call `postApiAuthLogin()` with credentials
2. Extract `accessToken` from response
3. Call `login(token)` to store token
4. All subsequent API calls automatically include Authorization header

## Multi-Tenant Support

The client supports multi-tenancy:

1. Store tenant ID: `setTenantId(tenantId)`
2. All API calls automatically include `X-Tenant-ID` header
3. Clear tenant: `clearTenant()`

## Error Handling

Errors are automatically caught and typed:

```tsx
if (error) {
  console.error('API Error:', error.message);
  // Handle different error types
}
```

## Regenerating the Client

When the backend API changes:

```bash
# Regenerate API client
npm run generate-api

# Or watch for changes
npm run generate-api:watch
```

## TypeScript Support

The generated client provides full TypeScript support:

- Request/response types
- Parameter validation
- Autocomplete in IDEs
- Compile-time error checking

## Best Practices

1. **Use hooks for React components** - `useApi()` and `useMutation()`
2. **Handle loading states** - Always show loading indicators
3. **Handle errors gracefully** - Provide user-friendly error messages
4. **Type your data** - Import types from `generated.schemas.ts`
5. **Regenerate after API changes** - Keep client in sync with backend

## Example: Complete Component

See `src/components/api-example.tsx` for a comprehensive example that demonstrates:

- Health check (no auth)
- Login form with error handling
- Authenticated user list
- Proper TypeScript typing
- Loading and error states

## Troubleshooting

### Common Issues

1. **CORS errors**: Ensure backend allows your frontend origin
2. **401 Unauthorized**: Check if token is properly stored and sent
3. **Type errors**: Regenerate client after backend changes
4. **Network errors**: Verify `NEXT_PUBLIC_API_URL` is correct

### Debug Tips

1. Check browser Network tab for actual requests
2. Verify localStorage contains auth token
3. Check if API endpoints return expected data structure
4. Ensure OpenAPI spec is up to date 