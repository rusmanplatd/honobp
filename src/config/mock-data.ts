// Mock data for testing the integration without a database

export const mockUsers = [
  {
    id: "user_1",
    name: "John Doe",
    email: "john@example.com",
    role: "admin",
    tenantId: "tenant_1",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    id: "user_2",
    name: "Jane Smith",
    email: "jane@example.com",
    role: "user",
    tenantId: "tenant_1",
    createdAt: "2024-01-02T00:00:00Z",
    updatedAt: "2024-01-02T00:00:00Z",
  },
  {
    id: "user_3",
    name: "Bob Wilson",
    email: "bob@example.com",
    role: "moderator",
    tenantId: "tenant_1",
    createdAt: "2024-01-03T00:00:00Z",
    updatedAt: "2024-01-03T00:00:00Z",
  },
];

export const mockServices = [
  {
    id: "service_1",
    name: "Authentication Service",
    description: "Handles user authentication and authorization",
    category: "Security",
    status: "active" as const,
    version: "v1.2.0",
    url: "https://auth.example.com",
    healthCheck: "https://auth.example.com/health",
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    id: "service_2",
    name: "User Management Service",
    description: "Manages user accounts and profiles",
    category: "Core",
    status: "active" as const,
    version: "v2.1.0",
    url: "https://users.example.com",
    healthCheck: "https://users.example.com/health",
    createdAt: "2024-01-02T00:00:00Z",
    updatedAt: "2024-01-02T00:00:00Z",
  },
  {
    id: "service_3",
    name: "Notification Service",
    description: "Sends notifications via email, SMS, and push",
    category: "Communication",
    status: "maintenance" as const,
    version: "v1.0.5",
    url: "https://notifications.example.com",
    healthCheck: "https://notifications.example.com/health",
    createdAt: "2024-01-03T00:00:00Z",
    updatedAt: "2024-01-03T00:00:00Z",
  },
];

export const mockProjects = [
  {
    id: "project_1",
    name: "E-commerce Platform",
    description: "Complete e-commerce solution with payment integration",
    status: "active" as const,
    tenantId: "tenant_1",
    services: [mockServices[0], mockServices[1]],
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
  {
    id: "project_2",
    name: "Mobile App Backend",
    description: "Backend services for mobile application",
    status: "active" as const,
    tenantId: "tenant_1",
    services: [mockServices[1], mockServices[2]],
    createdAt: "2024-01-02T00:00:00Z",
    updatedAt: "2024-01-02T00:00:00Z",
  },
];

export const mockJobs = [
  {
    id: "job_1",
    name: "Daily User Report",
    status: "completed" as const,
    progress: 100,
    data: { reportType: "daily", users: 150 },
    createdAt: "2024-01-06T08:00:00Z",
    processedAt: "2024-01-06T08:01:00Z",
    completedAt: "2024-01-06T08:05:00Z",
  },
  {
    id: "job_2",
    name: "Database Backup",
    status: "active" as const,
    progress: 75,
    data: { backupType: "full", size: "2.5GB" },
    createdAt: "2024-01-06T09:00:00Z",
    processedAt: "2024-01-06T09:01:00Z",
  },
  {
    id: "job_3",
    name: "Email Campaign",
    status: "pending" as const,
    progress: 0,
    data: { recipients: 500, template: "newsletter" },
    createdAt: "2024-01-06T10:00:00Z",
  },
];

export const mockSystemHealth = {
  status: "healthy",
  timestamp: new Date().toISOString(),
  uptime: 86400, // 24 hours in seconds
  version: "1.0.0",
  environment: "development",
  database: {
    status: "healthy",
    connections: 5,
  },
  cache: {
    status: "healthy",
    hitRate: 85,
  },
  memory: {
    used: 512 * 1024 * 1024, // 512MB
    total: 2 * 1024 * 1024 * 1024, // 2GB
    percentage: 25,
  },
  cpu: {
    usage: 15,
    cores: 4,
  },
};

export const mockNotifications = [
  {
    id: "notif_1",
    title: "System Update",
    message: "System maintenance scheduled for tonight at 2 AM",
    type: "info" as const,
    read: false,
    createdAt: "2024-01-06T10:00:00Z",
  },
  {
    id: "notif_2",
    title: "New User Registration",
    message: "A new user has registered: jane@example.com",
    type: "success" as const,
    read: true,
    createdAt: "2024-01-06T09:30:00Z",
  },
];

export const mockTenants = [
  {
    id: "tenant_1",
    name: "Default Tenant",
    domain: "localhost",
    status: "active" as const,
    settings: { theme: "light", language: "en" },
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  },
];

// Mock authentication response
export const mockAuthResponse = {
  success: true,
  data: {
    user: mockUsers[0],
    accessToken: "mock-access-token-12345",
    token: "mock-access-token-12345",
    refreshToken: "mock-refresh-token-67890",
  },
  message: "Login successful",
}; 