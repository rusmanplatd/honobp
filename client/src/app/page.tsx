'use client';

import { useAuth, useUsers, useTenants, useProjects, useServices, useUserAnalytics } from '@/lib/api/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Users, 
  Building2, 
  FolderOpen, 
  Settings, 
  TrendingUp, 
  Activity,
  AlertCircle,
  CheckCircle
} from 'lucide-react';

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: usersData, loading: usersLoading, error: usersError } = useUsers({ page: 1, limit: 5 });
  const { data: tenantsData, loading: tenantsLoading } = useTenants();
  const { data: projectsData, loading: projectsLoading } = useProjects();
  const { data: servicesData, loading: servicesLoading } = useServices();
  const { data: analyticsData, loading: analyticsLoading } = useUserAnalytics();

  const stats = [
    {
      title: 'Total Users',
      value: usersData?.status === 200 ? usersData.data.pagination?.totalItems || 0 : 0,
      icon: Users,
      loading: usersLoading,
      color: 'text-blue-600',
      bgColor: 'bg-blue-100',
    },
    {
      title: 'Tenants',
      value: tenantsData?.status === 200 ? tenantsData.data?.data?.length || 0 : 0,
      icon: Building2,
      loading: tenantsLoading,
      color: 'text-green-600',
      bgColor: 'bg-green-100',
    },
    {
      title: 'Projects',
      value: projectsData?.status === 200 ? projectsData.data?.data?.length || 0 : 0,
      icon: FolderOpen,
      loading: projectsLoading,
      color: 'text-purple-600',
      bgColor: 'bg-purple-100',
    },
    {
      title: 'Services',
      value: servicesData?.status === 200 ? servicesData.data?.data?.length || 0 : 0,
      icon: Settings,
      loading: servicesLoading,
      color: 'text-orange-600',
      bgColor: 'bg-orange-100',
    },
  ];

  const recentUsers = usersData?.status === 200 ? usersData.data.users || [] : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600">
          Welcome back, {user?.name || 'User'}! Here's what's happening with your platform.
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.title}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">{stat.title}</p>
                    {stat.loading ? (
                      <Skeleton className="h-8 w-16 mt-2" />
                    ) : (
                      <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                    )}
                  </div>
                  <div className={`p-3 rounded-full ${stat.bgColor}`}>
                    <Icon className={`h-6 w-6 ${stat.color}`} />
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Users */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Recent Users
            </CardTitle>
            <CardDescription>
              Latest users who joined your platform
            </CardDescription>
          </CardHeader>
          <CardContent>
            {usersLoading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                  </div>
                ))}
              </div>
            ) : usersError ? (
              <div className="flex items-center gap-2 text-red-600">
                <AlertCircle className="h-4 w-4" />
                <span className="text-sm">Failed to load users</span>
              </div>
            ) : recentUsers.length > 0 ? (
              <div className="space-y-4">
                {recentUsers.map((user: any) => (
                  <div key={user.id} className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center">
                        <span className="text-sm font-medium text-gray-600">
                          {user.name?.charAt(0).toUpperCase() || 'U'}
                        </span>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-900">{user.name}</p>
                        <p className="text-xs text-gray-500">{user.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {user.emailVerified && (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      )}
                      <Badge variant={user.active ? "default" : "secondary"}>
                        {user.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No users found</p>
            )}
          </CardContent>
        </Card>

        {/* System Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              System Status
            </CardTitle>
            <CardDescription>
              Current system health and performance
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium">API Service</span>
                </div>
                <Badge variant="outline" className="text-green-600 border-green-200">
                  Healthy
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium">Database</span>
                </div>
                <Badge variant="outline" className="text-green-600 border-green-200">
                  Connected
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-yellow-500 rounded-full"></div>
                  <span className="text-sm font-medium">Cache</span>
                </div>
                <Badge variant="outline" className="text-yellow-600 border-yellow-200">
                  Warming
                </Badge>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-2 w-2 bg-green-500 rounded-full"></div>
                  <span className="text-sm font-medium">Authentication</span>
                </div>
                <Badge variant="outline" className="text-green-600 border-green-200">
                  Active
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Analytics Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Analytics Overview
          </CardTitle>
          <CardDescription>
            User activity and platform metrics
          </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="text-center">
                <p className="text-2xl font-bold text-gray-900">
                  {analyticsData?.status === 200 ? (analyticsData.data as any)?.overview?.totalUsers || 0 : 0}
                </p>
                <p className="text-sm text-gray-600">Total Users</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-gray-900">
                  {analyticsData?.status === 200 ? (analyticsData.data as any)?.overview?.activeUsers || 0 : 0}
                </p>
                <p className="text-sm text-gray-600">Active Users</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-gray-900">
                  {analyticsData?.status === 200 ? (analyticsData.data as any)?.registrations?.last24Hours || 0 : 0}
                </p>
                <p className="text-sm text-gray-600">New Users (24h)</p>
              </div>
            </div>
          </CardContent>
        </Card>
    </div>
  );
} 