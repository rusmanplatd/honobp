'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  Users, 
  Building2, 
  FolderOpen, 
  Server, 
  TrendingUp, 
  TrendingDown,
  Activity,
  Bell,
  Shield,
  Database,
  Clock,
  CheckCircle,
  AlertCircle,
  XCircle,
  BarChart3,
  Eye,
  Calendar,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';

// Mock data - replace with actual API calls
const mockStats = {
  users: { total: 1247, change: 12, trend: 'up' },
  tenants: { total: 23, change: 2, trend: 'up' },
  projects: { total: 156, change: -3, trend: 'down' },
  services: { total: 89, change: 7, trend: 'up' },
};

const mockRecentActivity = [
  {
    id: '1',
    type: 'user_created',
    message: 'John Doe created a new user account',
    timestamp: '2 minutes ago',
    icon: Users,
    color: 'text-blue-500',
  },
  {
    id: '2',
    type: 'project_updated',
    message: 'Website Redesign project status updated',
    timestamp: '15 minutes ago',
    icon: FolderOpen,
    color: 'text-green-500',
  },
  {
    id: '3',
    type: 'tenant_created',
    message: 'New tenant "TechCorp" was added',
    timestamp: '1 hour ago',
    icon: Building2,
    color: 'text-purple-500',
  },
  {
    id: '4',
    type: 'service_deployed',
    message: 'API Gateway service deployed successfully',
    timestamp: '2 hours ago',
    icon: Server,
    color: 'text-orange-500',
  },
];

const mockSystemHealth = {
  database: { status: 'healthy', uptime: '99.9%', responseTime: '12ms' },
  cache: { status: 'healthy', uptime: '100%', responseTime: '2ms' },
  api: { status: 'warning', uptime: '98.5%', responseTime: '45ms' },
  storage: { status: 'healthy', uptime: '99.8%', responseTime: '8ms' },
};

const mockTopUsers = [
  { id: '1', name: 'Alice Johnson', email: 'alice@example.com', lastActive: '2 min ago', avatar: '/avatars/01.png' },
  { id: '2', name: 'Bob Smith', email: 'bob@example.com', lastActive: '15 min ago', avatar: '/avatars/02.png' },
  { id: '3', name: 'Carol Wilson', email: 'carol@example.com', lastActive: '1 hour ago', avatar: '/avatars/03.png' },
  { id: '4', name: 'David Brown', email: 'david@example.com', lastActive: '2 hours ago', avatar: '/avatars/04.png' },
];

const mockProjects = [
  { id: '1', name: 'Website Redesign', status: 'in_progress', progress: 75, dueDate: '2024-02-15' },
  { id: '2', name: 'Mobile App', status: 'completed', progress: 100, dueDate: '2024-01-30' },
  { id: '3', name: 'API Integration', status: 'planning', progress: 25, dueDate: '2024-03-01' },
  { id: '4', name: 'Database Migration', status: 'in_progress', progress: 60, dueDate: '2024-02-20' },
];

export default function DashboardPage() {
  const [selectedPeriod, setSelectedPeriod] = useState('7d');

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'text-green-500';
      case 'warning':
        return 'text-yellow-500';
      case 'error':
        return 'text-red-500';
      default:
        return 'text-gray-500';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return CheckCircle;
      case 'warning':
        return AlertCircle;
      case 'error':
        return XCircle;
      default:
        return Activity;
    }
  };

  const getProjectStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800';
      case 'in_progress':
        return 'bg-blue-100 text-blue-800';
      case 'planning':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome back! Here's what's happening with your system.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm">
            <Calendar className="mr-2 h-4 w-4" />
            Last 7 days
          </Button>
          <Button variant="outline" size="sm">
            <BarChart3 className="mr-2 h-4 w-4" />
            View Reports
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockStats.users.total.toLocaleString()}</div>
            <div className="flex items-center text-xs text-muted-foreground">
              {mockStats.users.trend === 'up' ? (
                <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
              ) : (
                <ArrowDownRight className="mr-1 h-3 w-3 text-red-500" />
              )}
              <span className={mockStats.users.trend === 'up' ? 'text-green-500' : 'text-red-500'}>
                {mockStats.users.change}%
              </span>
              <span className="ml-1">from last month</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Tenants</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockStats.tenants.total}</div>
            <div className="flex items-center text-xs text-muted-foreground">
              <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
              <span className="text-green-500">{mockStats.tenants.change}%</span>
              <span className="ml-1">from last month</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Projects</CardTitle>
            <FolderOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockStats.projects.total}</div>
            <div className="flex items-center text-xs text-muted-foreground">
              <ArrowDownRight className="mr-1 h-3 w-3 text-red-500" />
              <span className="text-red-500">{Math.abs(mockStats.projects.change)}%</span>
              <span className="ml-1">from last month</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Services</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockStats.services.total}</div>
            <div className="flex items-center text-xs text-muted-foreground">
              <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
              <span className="text-green-500">{mockStats.services.change}%</span>
              <span className="ml-1">from last month</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Recent Activity */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <CardDescription>Latest system activities and updates</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {mockRecentActivity.map((activity) => {
                const Icon = activity.icon;
                return (
                  <div key={activity.id} className="flex items-start gap-3">
                    <div className={`rounded-full p-2 bg-muted ${activity.color}`}>
                      <Icon className="h-3 w-3" />
                    </div>
                    <div className="flex-1 space-y-1">
                      <p className="text-sm">{activity.message}</p>
                      <p className="text-xs text-muted-foreground">{activity.timestamp}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* System Health */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              System Health
            </CardTitle>
            <CardDescription>Current system status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(mockSystemHealth).map(([service, health]) => {
                const Icon = getStatusIcon(health.status);
                return (
                  <div key={service} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${getStatusColor(health.status)}`} />
                      <span className="capitalize text-sm font-medium">{service}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-muted-foreground">{health.uptime}</div>
                      <div className="text-xs text-muted-foreground">{health.responseTime}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Top Active Users */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Active Users
            </CardTitle>
            <CardDescription>Recently active users</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {mockTopUsers.map((user) => (
                <div key={user.id} className="flex items-center gap-3">
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={user.avatar} />
                    <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 space-y-1">
                    <p className="text-sm font-medium">{user.name}</p>
                    <p className="text-xs text-muted-foreground">{user.lastActive}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Project Status */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5" />
              Project Status
            </CardTitle>
            <CardDescription>Current project progress</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {mockProjects.map((project) => (
                <div key={project.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{project.name}</span>
                      <Badge className={getProjectStatusColor(project.status)}>
                        {project.status.replace('_', ' ')}
                      </Badge>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      Due {new Date(project.dueDate).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span>Progress</span>
                      <span>{project.progress}%</span>
                    </div>
                    <Progress value={project.progress} className="h-2" />
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
} 