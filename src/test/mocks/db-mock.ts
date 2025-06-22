/**
 * Mock database for testing
 */

// Create mock data stores
const mockData: Record<string, any[]> = {
  users: [],
  roles: [],
  permissions: [],
  userRoles: [],
  rolePermissions: [],
  userPermissions: [],
  refreshTokens: [],
  tokenBlacklist: [],
  mfaSettings: [],
  totpDevices: [],
  passwordResetTokens: [],
  tenants: []
};

// Mock DB operations
const mockDb = {
  // Mock insert operation
  insert: (table: any) => ({
    values: (data: any) => ({
      returning: async () => {
        const tableName = table.name;
        if (!mockData[tableName]) {
          mockData[tableName] = [];
        }
        
        // Generate ID if not provided
        if (!data.id) {
          data.id = mockData[tableName].length + 1;
        }
        
        // Add timestamps if not provided
        if (!data.createdAt) {
          data.createdAt = new Date();
        }
        if (!data.updatedAt) {
          data.updatedAt = new Date();
        }
        
        mockData[tableName].push(data);
        return [data];
      },
      onConflictDoNothing: async () => {
        const tableName = table.name;
        if (!mockData[tableName]) {
          mockData[tableName] = [];
        }
        
        // Check if record already exists
        const exists = mockData[tableName].some(item => {
          return Object.keys(data).every(key => item[key] === data[key]);
        });
        
        if (!exists) {
          // Generate ID if not provided
          if (!data.id) {
            data.id = mockData[tableName].length + 1;
          }
          
          mockData[tableName].push(data);
        }
        
        return [data];
      }
    })
  }),
  
  // Mock select operation
  select: (table: any) => ({
    where: (condition: any) => ({
      limit: (limit: number) => ({
        offset: (offset: number) => ({
          execute: async () => {
            const tableName = table.name;
            if (!mockData[tableName]) {
              return [];
            }
            
            // Apply condition (simplified)
            const results = mockData[tableName].filter(item => {
              // Very simple condition matching
              return Object.keys(condition).every(key => item[key] === condition[key]);
            });
            
            // Apply pagination
            return results.slice(offset, offset + limit);
          }
        })
      })
    })
  }),
  
  // Mock update operation
  update: (table: any) => ({
    set: (data: any) => ({
      where: (condition: any) => ({
        returning: async () => {
          const tableName = table.name;
          if (!mockData[tableName]) {
            return [];
          }
          
          const results = [];
          
          // Find matching records and update them
          for (let i = 0; i < mockData[tableName].length; i++) {
            const item = mockData[tableName][i];
            
            // Check if item matches condition
            const matches = Object.keys(condition).every(key => {
              if (typeof condition[key] === 'function') {
                return condition[key](item[key]);
              }
              return item[key] === condition[key];
            });
            
            if (matches) {
              // Update the item
              mockData[tableName][i] = { ...item, ...data, updatedAt: new Date() };
              results.push(mockData[tableName][i]);
            }
          }
          
          return results;
        }
      })
    })
  }),
  
  // Mock delete operation
  delete: (table: any) => ({
    where: (condition: any) => ({
      returning: async () => {
        const tableName = table.name;
        if (!mockData[tableName]) {
          return [];
        }
        
        const deleted = [];
        const remaining = [];
        
        // Find matching records to delete
        for (const item of mockData[tableName]) {
          // Check if item matches condition
          const matches = Object.keys(condition).every(key => {
            if (typeof condition[key] === 'function') {
              return condition[key](item[key]);
            }
            return item[key] === condition[key];
          });
          
          if (matches) {
            deleted.push(item);
          } else {
            remaining.push(item);
          }
        }
        
        // Update the mock data store
        mockData[tableName] = remaining;
        
        return deleted;
      }
    })
  }),
  
  // Mock query operations
  query: {
    users: {
      findFirst: async ({ where }: any) => {
        if (!mockData.users) return null;
        
        return mockData.users.find(user => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](user[key]);
              }
              return user[key] === where[key];
            });
          }
          return true;
        }) || null;
      },
      findMany: async ({ where }: any) => {
        if (!mockData.users) return [];
        
        return mockData.users.filter(user => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](user[key]);
              }
              return user[key] === where[key];
            });
          }
          return true;
        });
      }
    },
    roles: {
      findFirst: async ({ where }: any) => {
        if (!mockData.roles) return null;
        
        return mockData.roles.find(role => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](role[key]);
              }
              return role[key] === where[key];
            });
          }
          return true;
        }) || null;
      }
    },
    permissions: {
      findFirst: async ({ where }: any) => {
        if (!mockData.permissions) return null;
        
        return mockData.permissions.find(permission => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](permission[key]);
              }
              return permission[key] === where[key];
            });
          }
          return true;
        }) || null;
      }
    },
    refreshTokens: {
      findFirst: async ({ where }: any) => {
        if (!mockData.refreshTokens) return null;
        
        return mockData.refreshTokens.find(token => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](token[key]);
              }
              return token[key] === where[key];
            });
          }
          return true;
        }) || null;
      }
    },
    tokenBlacklist: {
      findFirst: async ({ where }: any) => {
        if (!mockData.tokenBlacklist) return null;
        
        return mockData.tokenBlacklist.find(token => {
          // Simple condition matching
          if (where) {
            return Object.keys(where).every(key => {
              if (typeof where[key] === 'function') {
                return where[key](token[key]);
              }
              return token[key] === where[key];
            });
          }
          return true;
        }) || null;
      }
    }
  },
  
  // Mock transaction
  transaction: async (callback: any) => {
    // Create a transaction object that just passes through to the mock DB
    const tx = mockDb;
    return await callback(tx);
  },
  
  // Reset mock data (for testing)
  _reset: () => {
    for (const key in mockData) {
      mockData[key] = [];
    }
  }
};

// Export the mock DB
export default mockDb; 