# API Client with Orval

This Next.js client uses [Orval](https://orval.dev/) to generate a fully type-safe API client from the HonoBP OpenAPI specification.

## Setup

The API client is already generated and configured. The setup includes:

- **Orval configuration**: `orval.config.ts`
- **Generated API client**: `src/lib/api/generated.ts` and `src/lib/api/generated.schemas.ts`
- **Custom mutator**: `src/lib/api/mutator.ts` (handles authentication and tenant headers)
- **Client wrapper**: `src/lib/api/client.ts` (authentication helpers)
- **React hooks**: `src/lib/api/hooks.ts` (useApi, useMutation, useAuth, useTenant)

## Environment Variables

Create a `.env.local` file with:

```env
NEXT_PUBLIC_API_URL=http://localhost:3000
```

## Usage

### Basic API Calls

```typescript
import { getApiHealth, postApiAuthLogin } from '@/lib/api/client';

// Health check (no auth required)
const healthResponse = await getApiHealth();
console.log(healthResponse.data.status);

// Login
const loginResponse = await postApiAuthLogin({
  email: 'user@example.com',
  password: 'password123'
});

if (loginResponse.status === 200 && loginResponse.data.accessToken) {
  // Login successful
  console.log('Access token:', loginResponse.data.accessToken);
}
```

### Using React Hooks

```typescript
import { useApi, useMutation, useAuth } from '@/lib/api/hooks';
import { getApiUsers, postApiAuthLogin } from '@/lib/api/client';
import type { PostApiAuthLoginBody, GetApiUsersParams } from '@/lib/api/generated.schemas';

function MyComponent() {
  const { isAuthenticated, login, logout } = useAuth();
  
  // GET request with loading/error states
  const usersParams: GetApiUsersParams = { page: 1, limit: 10 };
  const { data: users, loading, error, refetch } = useApi(
    () => getApiUsers(usersParams),
    [isAuthenticated] // Dependencies
  );
  
  // Mutation for POST/PUT/DELETE
  const { mutate: loginMutate, loading: loginLoading } = useMutation(
    (credentials: PostApiAuthLoginBody) => postApiAuthLogin(credentials)
  );
  
  const handleLogin = async () => {
    try {
      const response = await loginMutate({
        email: 'user@example.com',
        password: 'password123'
      });
      
      if (response.status === 200 && response.data.accessToken) {
        login(response.data.accessToken); // Store token and update auth state
        refetch(); // Refetch users now that we're authenticated
      }
    } catch (error) {
      console.error('Login failed:', error);
    }
  };
  
  return (
    <div>
      {!isAuthenticated ? (
        <button onClick={handleLogin} disabled={loginLoading}>
          {loginLoading ? 'Logging in...' : 'Login'}
        </button>
      ) : (
        <div>
          <button onClick={logout}>Logout</button>
          {loading && <p>Loading users...</p>}
          {error && <p>Error: {error.message}</p>}
          {users && users.status === 200 && (
            <div>
              {users.data.users.map(user => (
                <div key={user.id}>{user.name} - {user.email}</div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
```

### Authentication Management

The client automatically handles:
- **Authentication tokens**: Stored in localStorage as `auth_token`
- **Tenant headers**: Stored in localStorage as `tenant_id` and sent as `X-Tenant-ID` header
- **Authorization headers**: Automatically added as `Bearer ${token}`

```typescript
import { apiClient } from '@/lib/api/client';

// Set authentication token
apiClient.setAuthToken('your-jwt-token');

// Set tenant ID
apiClient.setTenantId('tenant-id');

// Clear authentication
apiClient.clearAuthToken();
apiClient.clearTenantId();
```

### Tenant Management

```typescript
import { useTenant } from '@/lib/api/hooks';

function TenantSelector() {
  const { tenantId, setTenantId, clearTenant } = useTenant();
  
  return (
    <div>
      <p>Current tenant: {tenantId || 'None'}</p>
      <button onClick={() => setTenantId('tenant-123')}>
        Set Tenant
      </button>
      <button onClick={clearTenant}>
        Clear Tenant
      </button>
    </div>
  );
}
```

## Response Structure

All API responses follow this structure:

```typescript
{
  data: ResponseData,    // The actual response data
  status: number,        // HTTP status code
  headers: Headers       // Response headers
}
```

Example:
```typescript
const response = await getApiUsers({ page: 1, limit: 10 });
// response.status = 200
// response.data = { users: [...], pagination: {...} }
// response.headers = Headers object
```

## Type Safety

All API functions and types are fully typed:

```typescript
import type { 
  GetApiUsersParams,
  GetApiUsers200UsersItem,
  PostApiAuthLoginBody 
} from '@/lib/api/generated.schemas';

// Parameters are typed
const params: GetApiUsersParams = {
  page: 1,
  limit: 10,
  sortBy: 'name',
  sortOrder: 'asc'
};

// Response data is typed
const users: GetApiUsers200UsersItem[] = response.data.users;

// Request bodies are typed
const loginData: PostApiAuthLoginBody = {
  email: 'user@example.com',
  password: 'password123'
};
```

## Regenerating the API Client

When the backend OpenAPI spec changes, regenerate the client:

```bash
npm run generate-api
```

Or watch for changes:
```bash
npm run generate-api:watch
```

## Available Scripts

- `npm run generate-api` - Generate API client from OpenAPI spec
- `npm run generate-api:watch` - Watch for changes and regenerate automatically

## Error Handling

The client includes built-in error handling:

```typescript
try {
  const response = await getApiUsers({ page: 1, limit: 10 });
  
  if (response.status === 200) {
    // Success
    console.log(response.data.users);
  } else {
    // Handle different status codes
    console.error('API error:', response.status);
  }
} catch (error) {
  // Network or other errors
  console.error('Request failed:', error.message);
}
```

## Example Component

See `src/components/api-example.tsx` for a complete example demonstrating:
- Health check API call
- User authentication
- Fetching protected resources
- Error handling
- Loading states

## File Structure

```
src/lib/api/
├── generated.ts          # Generated API functions
├── generated.schemas.ts  # Generated TypeScript types
├── mutator.ts           # Custom fetch wrapper with auth
├── client.ts            # API client wrapper with helpers
└── hooks.ts             # React hooks for API calls
```

## Notes

- The API client automatically handles JSON serialization/deserialization
- All requests include proper Content-Type headers
- Authentication tokens are automatically included when available
- Tenant IDs are automatically included when set
- The client is fully compatible with React Server Components and Client Components 