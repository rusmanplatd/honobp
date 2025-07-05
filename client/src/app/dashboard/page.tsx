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
  ArrowDownRight,
  Loader2
} from 'lucide-react';

// Import API hooks
import { useUsers, useTenants, useProjects, useServices, useUserAnalytics } from '@/lib/api/hooks';

export default function DashboardPage() {
  const [selectedPeriod, setSelectedPeriod] = useState('7d');

  // Fetch data from API
  const { data: usersData, loading: usersLoading, error: usersError } = useUsers();
  const { data: tenantsData, loading: tenantsLoading, error: tenantsError } = useTenants();
  const { data: projectsData, loading: projectsLoading, error: projectsError } = useProjects();
  const { data: servicesData, loading: servicesLoading, error: servicesError } = useServices();
  const { data: analyticsData, loading: analyticsLoading, error: analyticsError } = useUserAnalytics();

  // Extract stats from API data
  const stats = {
    users: {
      total: usersData?.status === 200 ? usersData.data.pagination?.totalItems || 0 : 0,
      change: 12, // TODO: Get from analytics when available
      trend: 'up'
    },
    tenants: {
      total: tenantsData?.status === 200 ? tenantsData.data.data?.length || 0 : 0,
      change: 2, // TODO: Get from analytics when available
      trend: 'up'
    },
    projects: {
      total: projectsData?.status === 200 ? projectsData.data.data?.length || 0 : 0,
      change: -3, // TODO: Get from analytics when available
      trend: 'down'
    },
    services: {
      total: servicesData?.status === 200 ? servicesData.data.data?.length || 0 : 0,
      change: 7, // TODO: Get from analytics when available
      trend: 'up'
    },
  };

  // Mock data for features not yet implemented in API
  const mockRecentActivity = [
    {
      id: '1',
      type: 'user_created',
      message: 'New user account created',
      timestamp: '2 minutes ago',
      icon: Users,
      color: 'text-blue-500',
    },
    {
      id: '2',
      type: 'project_updated',
      message: 'Project status updated',
      timestamp: '15 minutes ago',
      icon: FolderOpen,
      color: 'text-green-500',
    },
    {
      id: '3',
      type: 'tenant_created',
      message: 'New tenant was added',
      timestamp: '1 hour ago',
      icon: Building2,
      color: 'text-purple-500',
    },
    {
      id: '4',
      type: 'service_deployed',
      message: 'Service deployed successfully',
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

  // Extract user data for active users section
  const activeUsers = usersData?.status === 200 ? 
    usersData.data.users?.slice(0, 4).map(user => ({
      id: user.id,
      name: user.name,
      email: user.email,
      lastActive: new Date(user.updatedAt).toLocaleString(),
      avatar: user.avatarUrl || `/avatars/0${Math.floor(Math.random() * 5) + 1}.png`
    })) : [];

  // Extract project data
  const projects = projectsData?.status === 200 ? 
    projectsData.data.data?.slice(0, 4).map((project, index) => ({
      id: `project-${index}`,
      name: project.name,
      status: project.status || 'planning',
      progress: Math.floor(Math.random() * 100),
      dueDate: project.endDate || new Date(Date.now() + Math.random() * 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    })) : [];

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

  const isLoading = usersLoading || tenantsLoading || projectsLoading || servicesLoading;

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
            {isLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.users.total.toLocaleString()}</div>
                <div className="flex items-center text-xs text-muted-foreground">
                  {stats.users.trend === 'up' ? (
                    <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
                  ) : (
                    <ArrowDownRight className="mr-1 h-3 w-3 text-red-500" />
                  )}
                  <span className={stats.users.trend === 'up' ? 'text-green-500' : 'text-red-500'}>
                    {Math.abs(stats.users.change)}%
                  </span>
                  <span className="ml-1">from last month</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Tenants</CardTitle>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.tenants.total}</div>
                <div className="flex items-center text-xs text-muted-foreground">
                  <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
                  <span className="text-green-500">{stats.tenants.change}%</span>
                  <span className="ml-1">from last month</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Projects</CardTitle>
            <FolderOpen className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.projects.total}</div>
                <div className="flex items-center text-xs text-muted-foreground">
                  <ArrowDownRight className="mr-1 h-3 w-3 text-red-500" />
                  <span className="text-red-500">{Math.abs(stats.projects.change)}%</span>
                  <span className="ml-1">from last month</span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Services</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{stats.services.total}</div>
                <div className="flex items-center text-xs text-muted-foreground">
                  <ArrowUpRight className="mr-1 h-3 w-3 text-green-500" />
                  <span className="text-green-500">{stats.services.change}%</span>
                  <span className="ml-1">from last month</span>
                </div>
              </>
            )}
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
            {isLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : (
              <div className="space-y-3">
                {activeUsers.map((user) => (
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
            )}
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
            {isLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : (
              <div className="space-y-4">
                {projects.map((project) => (
                  <div key={project.id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{project.name}</span>
                        <Badge className={getProjectStatusColor(project.status)}>
                          {project.status?.replace('_', ' ') || 'Unknown'}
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
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
} 