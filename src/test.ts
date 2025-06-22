import { describe, expect, it } from 'bun:test';
import app from './index';

describe('API Tests', () => {
  it('should return 200 for health endpoint', async () => {
    const req = new Request('http://localhost/api/health');
    const res = await app.fetch(req);
    expect(res.status).toBe(200);
    
    const data = await res.json() as { status: string; timestamp: string; database?: string };
    expect(data.status).toBe('ok');
  });
  
  it('should return 404 for non-existent endpoint', async () => {
    const req = new Request('http://localhost/api/non-existent');
    const res = await app.fetch(req);
    expect(res.status).toBe(404);
    
    const data = await res.json() as { error: string; status: number; path: string };
    expect(data.error).toBe('Not Found');
  });
  
  it('should require authentication for protected endpoints', async () => {
    const req = new Request('http://localhost/api/users');
    const res = await app.fetch(req);
    expect(res.status).toBe(401);
    
    const data = await res.json() as { error: string; status: number };
    expect(data.error).toBe('Authentication required');
  });
}); 