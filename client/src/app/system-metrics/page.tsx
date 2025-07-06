'use client';

import { useState, useEffect } from 'react';
import { useSystemMetrics, useHealthCheck, useObservabilityMetrics } from '@/lib/api/hooks';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Activity, 
  Server, 
  Database, 
  Cpu, 
  HardDrive, 
  Zap,
  Clock,
  Users,
  Globe,
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  BarChart3,
  LineChart,
  PieChart,
  Monitor,
  Wifi,
  Shield,
  Eye
} from 'lucide-react';

interface SystemMetric {
  id: string;
  name: string;
  value: number;
  unit: string;
  status: 'healthy' | 'warning' | 'critical';
  timestamp: string;
  trend?: 'up' | 'down' | 'stable';
}

interface HealthStatus {
  service: string;
  status: 'healthy' | 'unhealthy' | 'degraded';
  responseTime: number;
  lastCheck: string;
  uptime: number;
  details?: string;
}

export default function SystemMetricsPage() {
  const [refreshInterval, setRefreshInterval] = useState(30000); // 30 seconds
  const [isAutoRefresh, setIsAutoRefresh] = useState(true);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  const { data: metricsData, loading: metricsLoading, error: metricsError, refetch: refetchMetrics } = useSystemMetrics();
  const { data: healthData, loading: healthLoading, error: healthError, refetch: refetchHealth } = useHealthCheck();
  const { mutate: fetchObservabilityMetrics, loading: observabilityLoading, error: observabilityError } = useObservabilityMetrics();

  // Auto-refresh functionality
  useEffect(() => {
    if (!isAutoRefresh) return;

    const interval = setInterval(() => {
      refetchMetrics();
      refetchHealth();
      // fetchObservabilityMetrics(); // Would need to implement proper data fetching
      setLastRefresh(new Date());
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [isAutoRefresh, refreshInterval, refetchMetrics, refetchHealth]);

  const handleManualRefresh = () => {
    refetchMetrics();
    refetchHealth();
    // fetchObservabilityMetrics(); // Would need to implement proper data fetching
    setLastRefresh(new Date());
  };

  // Mock data for demonstration (replace with real API data)
  const systemMetrics: SystemMetric[] = [
    { id: '1', name: 'CPU Usage', value: 65, unit: '%', status: 'healthy', timestamp: new Date().toISOString(), trend: 'stable' },
    { id: '2', name: 'Memory Usage', value: 78, unit: '%', status: 'warning', timestamp: new Date().toISOString(), trend: 'up' },
    { id: '3', name: 'Disk Usage', value: 45, unit: '%', status: 'healthy', timestamp: new Date().toISOString(), trend: 'stable' },
    { id: '4', name: 'Network I/O', value: 23, unit: 'MB/s', status: 'healthy', timestamp: new Date().toISOString(), trend: 'down' },
    { id: '5', name: 'Active Connections', value: 1247, unit: 'connections', status: 'healthy', timestamp: new Date().toISOString(), trend: 'up' },
    { id: '6', name: 'Response Time', value: 125, unit: 'ms', status: 'healthy', timestamp: new Date().toISOString(), trend: 'stable' }
  ];

  const healthStatuses: HealthStatus[] = [
    { service: 'API Server', status: 'healthy', responseTime: 45, lastCheck: new Date().toISOString(), uptime: 99.9 },
    { service: 'Database', status: 'healthy', responseTime: 12, lastCheck: new Date().toISOString(), uptime: 99.8 },
    { service: 'Cache (Redis)', status: 'healthy', responseTime: 3, lastCheck: new Date().toISOString(), uptime: 99.9 },
    { service: 'Message Queue', status: 'degraded', responseTime: 156, lastCheck: new Date().toISOString(), uptime: 98.5, details: 'High latency detected' },
    { service: 'File Storage', status: 'healthy', responseTime: 23, lastCheck: new Date().toISOString(), uptime: 99.7 },
    { service: 'Authentication', status: 'healthy', responseTime: 67, lastCheck: new Date().toISOString(), uptime: 99.9 }
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-600 bg-green-100';
      case 'warning': return 'text-yellow-600 bg-yellow-100';
      case 'critical': return 'text-red-600 bg-red-100';
      case 'degraded': return 'text-orange-600 bg-orange-100';
      case 'unhealthy': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy': return <CheckCircle className="h-4 w-4" />;
      case 'warning': return <AlertTriangle className="h-4 w-4" />;
      case 'critical': return <XCircle className="h-4 w-4" />;
      case 'degraded': return <AlertTriangle className="h-4 w-4" />;
      case 'unhealthy': return <XCircle className="h-4 w-4" />;
      default: return <Activity className="h-4 w-4" />;
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'up': return <TrendingUp className="h-3 w-3 text-red-500" />;
      case 'down': return <TrendingDown className="h-3 w-3 text-green-500" />;
      default: return <Activity className="h-3 w-3 text-gray-500" />;
    }
  };

  const getProgressColor = (value: number, status: string) => {
    if (status === 'critical') return 'bg-red-500';
    if (status === 'warning') return 'bg-yellow-500';
    return 'bg-green-500';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">System Metrics & Observability</h1>
          <p className="text-gray-600">
            Monitor system performance, health status, and observability metrics
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-sm text-gray-500">
            Last updated: {lastRefresh.toLocaleTimeString()}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleManualRefresh}
            disabled={metricsLoading || healthLoading || observabilityLoading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${metricsLoading || healthLoading || observabilityLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* System Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">System Status</p>
                <div className="flex items-center gap-2 mt-1">
                  <CheckCircle className="h-4 w-4 text-green-500" />
                  <span className="text-sm font-medium text-green-600">Operational</span>
                </div>
              </div>
              <Activity className="h-8 w-8 text-green-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Uptime</p>
                <p className="text-2xl font-bold text-gray-900">99.9%</p>
              </div>
              <Clock className="h-8 w-8 text-blue-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Users</p>
                <p className="text-2xl font-bold text-gray-900">1,247</p>
              </div>
              <Users className="h-8 w-8 text-purple-600" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Requests/min</p>
                <p className="text-2xl font-bold text-gray-900">3,456</p>
              </div>
              <Globe className="h-8 w-8 text-orange-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="metrics" className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="metrics">System Metrics</TabsTrigger>
          <TabsTrigger value="health">Health Status</TabsTrigger>
          <TabsTrigger value="performance">Performance</TabsTrigger>
          <TabsTrigger value="logs">Logs & Traces</TabsTrigger>
        </TabsList>

        {/* System Metrics Tab */}
        <TabsContent value="metrics" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {systemMetrics.map((metric) => (
              <Card key={metric.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center justify-between">
                    <span>{metric.name}</span>
                    <div className="flex items-center gap-1">
                      {getTrendIcon(metric.trend || 'stable')}
                      <Badge className={getStatusColor(metric.status)}>
                        {getStatusIcon(metric.status)}
                        <span className="ml-1 capitalize">{metric.status}</span>
                      </Badge>
                    </div>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-bold text-gray-900">
                        {metric.value}
                      </span>
                      <span className="text-sm text-gray-500">{metric.unit}</span>
                    </div>
                    <Progress 
                      value={metric.name.includes('Usage') ? metric.value : Math.min(metric.value / 10, 100)} 
                      className="h-2"
                    />
                    <div className="text-xs text-gray-500">
                      Last updated: {new Date(metric.timestamp).toLocaleTimeString()}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Health Status Tab */}
        <TabsContent value="health" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-5 w-5" />
                Service Health Status
              </CardTitle>
              <CardDescription>
                Real-time health monitoring of all system components
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {healthStatuses.map((service, index) => (
                  <div key={index} className="flex items-center justify-between p-4 border rounded-lg">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-full ${getStatusColor(service.status)}`}>
                        {getStatusIcon(service.status)}
                      </div>
                      <div>
                        <p className="font-medium">{service.service}</p>
                        {service.details && (
                          <p className="text-sm text-gray-500">{service.details}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm text-gray-600">
                      <div className="text-center">
                        <p className="font-medium">{service.responseTime}ms</p>
                        <p className="text-xs text-gray-500">Response Time</p>
                      </div>
                      <div className="text-center">
                        <p className="font-medium">{service.uptime}%</p>
                        <p className="text-xs text-gray-500">Uptime</p>
                      </div>
                      <div className="text-center">
                        <p className="font-medium">{new Date(service.lastCheck).toLocaleTimeString()}</p>
                        <p className="text-xs text-gray-500">Last Check</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Performance Tab */}
        <TabsContent value="performance" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Resource Usage
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 text-blue-600" />
                      <span className="text-sm font-medium">CPU</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">65%</span>
                      <Progress value={65} className="w-24 h-2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <HardDrive className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium">Memory</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">78%</span>
                      <Progress value={78} className="w-24 h-2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-purple-600" />
                      <span className="text-sm font-medium">Disk</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">45%</span>
                      <Progress value={45} className="w-24 h-2" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Wifi className="h-4 w-4 text-orange-600" />
                      <span className="text-sm font-medium">Network</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">23 MB/s</span>
                      <Progress value={23} className="w-24 h-2" />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <LineChart className="h-5 w-5" />
                  Request Metrics
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Total Requests</span>
                    <span className="text-lg font-bold">156,789</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Success Rate</span>
                    <span className="text-lg font-bold text-green-600">99.7%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Error Rate</span>
                    <span className="text-lg font-bold text-red-600">0.3%</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Avg Response Time</span>
                    <span className="text-lg font-bold">125ms</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">P95 Response Time</span>
                    <span className="text-lg font-bold">245ms</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <PieChart className="h-5 w-5" />
                Database Performance
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="text-center">
                  <p className="text-2xl font-bold text-gray-900">1,247</p>
                  <p className="text-sm text-gray-600">Active Connections</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-gray-900">12ms</p>
                  <p className="text-sm text-gray-600">Query Time</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-gray-900">99.8%</p>
                  <p className="text-sm text-gray-600">Uptime</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Logs & Traces Tab */}
        <TabsContent value="logs" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  Recent Logs
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { level: 'info', message: 'User authentication successful', timestamp: '2024-01-15 10:30:45' },
                    { level: 'warning', message: 'High memory usage detected', timestamp: '2024-01-15 10:28:12' },
                    { level: 'error', message: 'Database connection timeout', timestamp: '2024-01-15 10:25:33' },
                    { level: 'info', message: 'Cache invalidation completed', timestamp: '2024-01-15 10:22:18' },
                    { level: 'info', message: 'Scheduled job executed successfully', timestamp: '2024-01-15 10:20:00' }
                  ].map((log, index) => (
                    <div key={index} className="flex items-start gap-3 p-3 border rounded-lg">
                      <Badge className={
                        log.level === 'error' ? 'bg-red-100 text-red-800' :
                        log.level === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-blue-100 text-blue-800'
                      }>
                        {log.level.toUpperCase()}
                      </Badge>
                      <div className="flex-1">
                        <p className="text-sm font-medium">{log.message}</p>
                        <p className="text-xs text-gray-500">{log.timestamp}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Security Events
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[
                    { type: 'login', message: 'Successful login from new device', timestamp: '2024-01-15 10:32:15', severity: 'info' },
                    { type: 'access', message: 'Unauthorized access attempt blocked', timestamp: '2024-01-15 10:29:45', severity: 'warning' },
                    { type: 'auth', message: 'Password reset requested', timestamp: '2024-01-15 10:27:30', severity: 'info' },
                    { type: 'permission', message: 'Permission denied for user action', timestamp: '2024-01-15 10:24:12', severity: 'warning' }
                  ].map((event, index) => (
                    <div key={index} className="flex items-start gap-3 p-3 border rounded-lg">
                      <Badge className={
                        event.severity === 'warning' ? 'bg-yellow-100 text-yellow-800' :
                        'bg-blue-100 text-blue-800'
                      }>
                        {event.type.toUpperCase()}
                      </Badge>
                      <div className="flex-1">
                        <p className="text-sm font-medium">{event.message}</p>
                        <p className="text-xs text-gray-500">{event.timestamp}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
} 