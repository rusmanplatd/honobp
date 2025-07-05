'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Search, 
  Plus, 
  MoreHorizontal, 
  Edit, 
  Trash2, 
  Eye, 
  Server, 
  Database,
  Globe,
  Shield,
  Zap,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Play,
  Pause,
  Settings,
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

// Mock data - replace with actual API calls
const mockServices = [
  {
    id: '1',
    name: 'User Authentication API',
    description: 'JWT-based authentication service with multi-factor authentication',
    category: 'Authentication',
    status: 'active',
    version: '2.1.0',
    health: 'healthy',
    uptime: 99.9,
    responseTime: 45, // ms
    requestsPerMinute: 1250,
    tenant: { id: '1', name: 'Acme Corporation', logo: '/logos/acme.png' },
    endpoint: 'https://api.acme.com/auth',
    lastDeployed: '2024-01-15T10:30:00Z',
    dependencies: ['Redis Cache', 'PostgreSQL'],
    tags: ['auth', 'jwt', 'mfa'],
    resources: {
      cpu: 35, // percentage
      memory: 512, // MB
      storage: 2.1, // GB
    },
  },
  {
    id: '2',
    name: 'Payment Processing',
    description: 'Secure payment processing with multiple payment providers',
    category: 'Financial',
    status: 'active',
    version: '1.8.2',
    health: 'healthy',
    uptime: 99.8,
    responseTime: 120,
    requestsPerMinute: 850,
    tenant: { id: '2', name: 'TechStart Inc', logo: '/logos/techstart.png' },
    endpoint: 'https://api.techstart.io/payments',
    lastDeployed: '2024-01-14T15:45:00Z',
    dependencies: ['Stripe API', 'PayPal SDK'],
    tags: ['payment', 'stripe', 'paypal'],
    resources: {
      cpu: 28,
      memory: 768,
      storage: 1.5,
    },
  },
  {
    id: '3',
    name: 'Email Service',
    description: 'Transactional email service with template management',
    category: 'Communication',
    status: 'maintenance',
    version: '1.5.1',
    health: 'warning',
    uptime: 98.5,
    responseTime: 200,
    requestsPerMinute: 320,
    tenant: { id: '3', name: 'Local Business', logo: '/logos/localbiz.png' },
    endpoint: 'https://api.localbiz.com/email',
    lastDeployed: '2024-01-10T09:15:00Z',
    dependencies: ['SendGrid API', 'Template Engine'],
    tags: ['email', 'sendgrid', 'templates'],
    resources: {
      cpu: 15,
      memory: 256,
      storage: 0.8,
    },
  },
  {
    id: '4',
    name: 'File Storage API',
    description: 'Secure file upload and management service',
    category: 'Storage',
    status: 'inactive',
    version: '1.2.0',
    health: 'critical',
    uptime: 95.2,
    responseTime: 0,
    requestsPerMinute: 0,
    tenant: { id: '1', name: 'Acme Corporation', logo: '/logos/acme.png' },
    endpoint: 'https://api.acme.com/files',
    lastDeployed: '2024-01-05T14:20:00Z',
    dependencies: ['AWS S3', 'CDN'],
    tags: ['storage', 'aws', 's3'],
    resources: {
      cpu: 0,
      memory: 0,
      storage: 15.2,
    },
  },
];

const categories = [
  'All Categories',
  'Authentication',
  'Financial',
  'Communication',
  'Storage',
  'Analytics',
  'Integration',
  'Monitoring',
];

export default function ServicesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedHealth, setSelectedHealth] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filteredServices = mockServices.filter(service => {
    const matchesSearch = service.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         service.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         service.tenant.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All Categories' || service.category === selectedCategory;
    const matchesStatus = selectedStatus === 'all' || service.status === selectedStatus;
    const matchesHealth = selectedHealth === 'all' || service.health === selectedHealth;
    
    return matchesSearch && matchesCategory && matchesStatus && matchesHealth;
  });

  const totalPages = Math.ceil(filteredServices.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedServices = filteredServices.slice(startIndex, startIndex + pageSize);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800"><Play className="w-3 h-3 mr-1" />Active</Badge>;
      case 'inactive':
        return <Badge className="bg-red-100 text-red-800"><Pause className="w-3 h-3 mr-1" />Inactive</Badge>;
      case 'maintenance':
        return <Badge className="bg-yellow-100 text-yellow-800"><Settings className="w-3 h-3 mr-1" />Maintenance</Badge>;
      case 'deploying':
        return <Badge className="bg-blue-100 text-blue-800"><Activity className="w-3 h-3 mr-1" />Deploying</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getHealthBadge = (health: string) => {
    switch (health) {
      case 'healthy':
        return <Badge className="bg-green-100 text-green-800"><CheckCircle className="w-3 h-3 mr-1" />Healthy</Badge>;
      case 'warning':
        return <Badge className="bg-yellow-100 text-yellow-800"><AlertCircle className="w-3 h-3 mr-1" />Warning</Badge>;
      case 'critical':
        return <Badge className="bg-red-100 text-red-800"><XCircle className="w-3 h-3 mr-1" />Critical</Badge>;
      default:
        return <Badge variant="outline">{health}</Badge>;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const totalServices = mockServices.length;
  const activeServices = mockServices.filter(s => s.status === 'active').length;
  const healthyServices = mockServices.filter(s => s.health === 'healthy').length;
  const avgResponseTime = mockServices.reduce((sum, service) => sum + service.responseTime, 0) / mockServices.length;
  const totalRequests = mockServices.reduce((sum, service) => sum + service.requestsPerMinute, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Services</h1>
          <p className="text-muted-foreground">
            Monitor and manage microservices across all tenants
          </p>
        </div>
        <Button asChild>
          <Link href="/services/create">
            <Plus className="mr-2 h-4 w-4" />
            Deploy Service
          </Link>
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Services</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalServices}</div>
            <p className="text-xs text-muted-foreground">
              {activeServices} active
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Health Status</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{healthyServices}/{totalServices}</div>
            <p className="text-xs text-muted-foreground">
              {Math.round((healthyServices / totalServices) * 100)}% healthy
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Response</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Math.round(avgResponseTime)}ms</div>
            <p className="text-xs text-muted-foreground">
              Average response time
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Requests</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRequests.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground">
              Requests per minute
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Uptime</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(mockServices.reduce((sum, s) => sum + s.uptime, 0) / mockServices.length).toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground">
              Average uptime
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle>Filter Services</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col space-y-4 md:flex-row md:space-y-0 md:space-x-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search services..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-full md:w-[180px]">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category} value={category}>
                    {category}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedStatus} onValueChange={setSelectedStatus}>
              <SelectTrigger className="w-full md:w-[180px]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="maintenance">Maintenance</SelectItem>
                <SelectItem value="deploying">Deploying</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedHealth} onValueChange={setSelectedHealth}>
              <SelectTrigger className="w-full md:w-[180px]">
                <SelectValue placeholder="Health" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Health</SelectItem>
                <SelectItem value="healthy">Healthy</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Services Table */}
      <Card>
        <CardHeader>
          <CardTitle>Services ({filteredServices.length})</CardTitle>
          <CardDescription>
            Monitor and manage your microservices
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Health</TableHead>
                <TableHead>Performance</TableHead>
                <TableHead>Resources</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Last Deployed</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedServices.map((service) => (
                <TableRow key={service.id}>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="font-medium">{service.name}</div>
                      <div className="text-sm text-muted-foreground line-clamp-2">
                        {service.description}
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge variant="outline" className="text-xs">
                          {service.category}
                        </Badge>
                        <div className="flex flex-wrap gap-1">
                          {service.tags.map((tag) => (
                            <Badge key={tag} variant="outline" className="text-xs">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {getStatusBadge(service.status)}
                  </TableCell>
                  <TableCell>
                    {getHealthBadge(service.health)}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="text-sm">
                        <span className="font-medium">{service.responseTime}ms</span>
                        <span className="text-muted-foreground"> avg</span>
                      </div>
                      <div className="text-sm">
                        <span className="font-medium">{service.requestsPerMinute}</span>
                        <span className="text-muted-foreground"> req/min</span>
                      </div>
                      <div className="text-sm">
                        <span className="font-medium">{service.uptime}%</span>
                        <span className="text-muted-foreground"> uptime</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      <div className="text-sm">
                        <span className="text-muted-foreground">CPU:</span> {service.resources.cpu}%
                      </div>
                      <div className="text-sm">
                        <span className="text-muted-foreground">Memory:</span> {service.resources.memory}MB
                      </div>
                      <div className="text-sm">
                        <span className="text-muted-foreground">Storage:</span> {service.resources.storage}GB
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      <Avatar className="h-6 w-6">
                        <AvatarImage src={service.tenant.logo} alt={service.tenant.name} />
                        <AvatarFallback>
                          <Building2 className="h-3 w-3" />
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm">{service.tenant.name}</span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-mono">{service.version}</div>
                  </TableCell>
                  <TableCell>
                    <div className="text-sm text-muted-foreground">
                      {formatDate(service.lastDeployed)}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem>
                          <Eye className="mr-2 h-4 w-4" />
                          View Details
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Settings className="mr-2 h-4 w-4" />
                          Configure
                        </DropdownMenuItem>
                        <DropdownMenuItem>
                          <Activity className="mr-2 h-4 w-4" />
                          View Logs
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {service.status === 'active' ? (
                          <DropdownMenuItem>
                            <Pause className="mr-2 h-4 w-4" />
                            Stop Service
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem>
                            <Play className="mr-2 h-4 w-4" />
                            Start Service
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600">
                          <Trash2 className="mr-2 h-4 w-4" />
                          Delete Service
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-4">
            <div className="text-sm text-muted-foreground">
              Showing {startIndex + 1} to {Math.min(startIndex + pageSize, filteredServices.length)} of {filteredServices.length} services
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <div className="flex items-center space-x-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const page = i + 1;
                  return (
                    <Button
                      key={page}
                      variant={currentPage === page ? "primary" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className="w-8"
                    >
                      {page}
                    </Button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
} 