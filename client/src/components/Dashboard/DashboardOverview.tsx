'use client';

import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Activity, 
  Users, 
  Server, 
  Database, 
  AlertCircle, 
  CheckCircle, 
  Clock, 
  TrendingUp,
  TrendingDown,
  Zap,
  HardDrive,
  Cpu
} from 'lucide-react';
import { useApi } from '@/hooks/useApi';
import { apiClient, SystemHealth } from '@/lib/api';

interface MetricCardProps {
  title: string;
  value: string | number;
  change?: string;
  changeType?: 'increase' | 'decrease' | 'neutral';
  icon: React.ReactNode;
  description?: string;
}

const MetricCard: React.FC<MetricCardProps> = ({ 
  title, 
  value, 
  change, 
  changeType = 'neutral', 
  icon, 
  description 
}) => {
  const getChangeColor = () => {
    switch (changeType) {
      case 'increase': return 'text-green-600';
      case 'decrease': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const getChangeIcon = () => {
    switch (changeType) {
      case 'increase': return <TrendingUp className="h-3 w-3" />;
      case 'decrease': return <TrendingDown className="h-3 w-3" />;
      default: return null;
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {change && (
          <div className={`text-xs ${getChangeColor()} flex items-center mt-1`}>
            {getChangeIcon()}
            <span className="ml-1">{change}</span>
          </div>
        )}
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
      </CardContent>
    </Card>
  );
};

interface SystemHealthCardProps {
  health: SystemHealth | null;
  loading: boolean;
}

const SystemHealthCard: React.FC<SystemHealthCardProps> = ({ health, loading }) => {
  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>System Health</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!health) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>System Health</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center space-x-2 text-red-600">
            <AlertCircle className="h-4 w-4" />
            <span>Unable to fetch system health</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'healthy':
      case 'active':
        return <Badge variant="default" className="bg-green-100 text-green-800">Healthy</Badge>;
      case 'warning':
        return <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">Warning</Badge>;
      case 'error':
      case 'unhealthy':
        return <Badge variant="destructive">Unhealthy</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          System Health
          {getStatusBadge(health.status)}
        </CardTitle>
        <CardDescription>
          Uptime: {Math.floor(health.uptime / 3600)}h {Math.floor((health.uptime % 3600) / 60)}m
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Database</span>
              {getStatusBadge(health.database.status)}
            </div>
            <div className="text-xs text-muted-foreground">
              {health.database.connections} connections
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Cache</span>
              {getStatusBadge(health.cache.status)}
            </div>
            <div className="text-xs text-muted-foreground">
              {health.cache.hitRate}% hit rate
            </div>
          </div>
        </div>
        
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium">Memory Usage</span>
              <span className="text-sm text-muted-foreground">{health.memory.percentage}%</span>
            </div>
            <Progress value={health.memory.percentage} className="h-2" />
            <div className="text-xs text-muted-foreground mt-1">
              {Math.round(health.memory.used / 1024 / 1024)} MB / {Math.round(health.memory.total / 1024 / 1024)} MB
            </div>
          </div>
          
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium">CPU Usage</span>
              <span className="text-sm text-muted-foreground">{health.cpu.usage}%</span>
            </div>
            <Progress value={health.cpu.usage} className="h-2" />
            <div className="text-xs text-muted-foreground mt-1">
              {health.cpu.cores} cores
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default function DashboardOverview() {
  const { data: health, loading: healthLoading, error: healthError } = useApi(
    () => apiClient.getSystemHealth(),
    { refreshInterval: 30000 } // Refresh every 30 seconds
  );

  const { data: users, loading: usersLoading } = useApi(
    () => apiClient.getUsers(),
    { refreshInterval: 60000 } // Refresh every minute
  );

  const { data: services, loading: servicesLoading } = useApi(
    () => apiClient.getServices(),
    { refreshInterval: 60000 }
  );

  const { data: projects, loading: projectsLoading } = useApi(
    () => apiClient.getProjects(),
    { refreshInterval: 60000 }
  );

  const { data: jobs, loading: jobsLoading } = useApi(
    () => apiClient.getJobs(),
    { refreshInterval: 30000 }
  );

  // Calculate metrics
  const activeUsers = users?.filter(user => user.role !== 'inactive').length || 0;
  const activeServices = services?.filter(service => service.status === 'active').length || 0;
  const activeProjects = projects?.filter(project => project.status === 'active').length || 0;
  const runningJobs = jobs?.filter(job => job.status === 'active').length || 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
        <p className="text-muted-foreground">
          Welcome back! Here's what's happening with your system.
        </p>
      </div>

      {/* Metrics Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Total Users"
          value={usersLoading ? '...' : users?.length || 0}
          change={usersLoading ? undefined : "+2 from last week"}
          changeType="increase"
          icon={<Users className="h-4 w-4 text-muted-foreground" />}
          description={`${activeUsers} active users`}
        />
        <MetricCard
          title="Active Services"
          value={servicesLoading ? '...' : activeServices}
          change={servicesLoading ? undefined : "All systems operational"}
          changeType="neutral"
          icon={<Server className="h-4 w-4 text-muted-foreground" />}
          description={`${services?.length || 0} total services`}
        />
        <MetricCard
          title="Active Projects"
          value={projectsLoading ? '...' : activeProjects}
          change={projectsLoading ? undefined : "+1 this month"}
          changeType="increase"
          icon={<Activity className="h-4 w-4 text-muted-foreground" />}
          description={`${projects?.length || 0} total projects`}
        />
        <MetricCard
          title="Running Jobs"
          value={jobsLoading ? '...' : runningJobs}
          change={jobsLoading ? undefined : "Processing normally"}
          changeType="neutral"
          icon={<Zap className="h-4 w-4 text-muted-foreground" />}
          description={`${jobs?.length || 0} total jobs`}
        />
      </div>

      {/* System Health and Recent Activity */}
      <div className="grid gap-4 md:grid-cols-2">
        <SystemHealthCard health={health} loading={healthLoading} />
        
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest system events and updates</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center space-x-4">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <div className="flex-1">
                  <p className="text-sm font-medium">System health check completed</p>
                  <p className="text-xs text-muted-foreground">2 minutes ago</p>
                </div>
              </div>
              <div className="flex items-center space-x-4">
                <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                <div className="flex-1">
                  <p className="text-sm font-medium">New user registered</p>
                  <p className="text-xs text-muted-foreground">5 minutes ago</p>
                </div>
              </div>
              <div className="flex items-center space-x-4">
                <div className="w-2 h-2 bg-yellow-500 rounded-full"></div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Service deployment started</p>
                  <p className="text-xs text-muted-foreground">10 minutes ago</p>
                </div>
              </div>
              <div className="flex items-center space-x-4">
                <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Database backup completed</p>
                  <p className="text-xs text-muted-foreground">1 hour ago</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
          <CardDescription>Common tasks and shortcuts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="flex items-center space-x-4 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
              <Users className="h-8 w-8 text-blue-500" />
              <div>
                <p className="font-medium">Manage Users</p>
                <p className="text-sm text-muted-foreground">Add, edit, or remove users</p>
              </div>
            </div>
            <div className="flex items-center space-x-4 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
              <Server className="h-8 w-8 text-green-500" />
              <div>
                <p className="font-medium">Deploy Service</p>
                <p className="text-sm text-muted-foreground">Deploy new services</p>
              </div>
            </div>
            <div className="flex items-center space-x-4 p-4 border rounded-lg hover:bg-gray-50 cursor-pointer">
              <Database className="h-8 w-8 text-purple-500" />
              <div>
                <p className="font-medium">View Logs</p>
                <p className="text-sm text-muted-foreground">Check system logs</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
} 