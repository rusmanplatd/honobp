'use client';

import { useState, useEffect } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { 
  Search, 
  Plus, 
  MoreHorizontal, 
  Edit, 
  Trash2, 
  Eye, 
  Shield, 
  Users,
  Key,
  UserCheck,
  Building2,
  Settings,
  Database,
  FileText,
  Globe,
  Mail,
  ChevronLeft,
  ChevronRight,
  Loader2
} from 'lucide-react';

// Import API hooks
import { useRoles } from '@/lib/api/hooks';

// Mock data for permissions and user roles (these might not have API endpoints yet)
const mockPermissions = [
  { id: 'users.create', name: 'Create Users', category: 'User Management', description: 'Create new user accounts' },
  { id: 'users.read', name: 'View Users', category: 'User Management', description: 'View user information' },
  { id: 'users.update', name: 'Update Users', category: 'User Management', description: 'Modify user accounts' },
  { id: 'users.delete', name: 'Delete Users', category: 'User Management', description: 'Remove user accounts' },
  { id: 'tenants.create', name: 'Create Tenants', category: 'Tenant Management', description: 'Create new tenants' },
  { id: 'tenants.read', name: 'View Tenants', category: 'Tenant Management', description: 'View tenant information' },
  { id: 'tenants.update', name: 'Update Tenants', category: 'Tenant Management', description: 'Modify tenant settings' },
  { id: 'tenants.delete', name: 'Delete Tenants', category: 'Tenant Management', description: 'Remove tenants' },
  { id: 'projects.create', name: 'Create Projects', category: 'Project Management', description: 'Create new projects' },
  { id: 'projects.read', name: 'View Projects', category: 'Project Management', description: 'View project information' },
  { id: 'projects.update', name: 'Update Projects', category: 'Project Management', description: 'Modify projects' },
  { id: 'projects.delete', name: 'Delete Projects', category: 'Project Management', description: 'Remove projects' },
  { id: 'services.create', name: 'Create Services', category: 'Service Management', description: 'Deploy new services' },
  { id: 'services.read', name: 'View Services', category: 'Service Management', description: 'View service information' },
  { id: 'services.update', name: 'Update Services', category: 'Service Management', description: 'Modify services' },
  { id: 'services.delete', name: 'Delete Services', category: 'Service Management', description: 'Remove services' },
  { id: 'roles.create', name: 'Create Roles', category: 'Access Control', description: 'Create new roles' },
  { id: 'roles.read', name: 'View Roles', category: 'Access Control', description: 'View role information' },
  { id: 'roles.update', name: 'Update Roles', category: 'Access Control', description: 'Modify roles' },
  { id: 'roles.delete', name: 'Delete Roles', category: 'Access Control', description: 'Remove roles' },
  { id: 'files.create', name: 'Upload Files', category: 'File Management', description: 'Upload new files' },
  { id: 'files.read', name: 'View Files', category: 'File Management', description: 'View and download files' },
  { id: 'files.update', name: 'Update Files', category: 'File Management', description: 'Modify file metadata' },
  { id: 'files.delete', name: 'Delete Files', category: 'File Management', description: 'Remove files' },
  { id: 'system.settings', name: 'System Settings', category: 'System', description: 'Modify system configuration' },
  { id: 'system.logs', name: 'View Logs', category: 'System', description: 'Access system logs' },
  { id: 'system.metrics', name: 'View Metrics', category: 'System', description: 'Access system metrics' },
  { id: 'tenant.settings', name: 'Tenant Settings', category: 'Tenant Management', description: 'Modify tenant configuration' },
];

const mockUserRoles = [
  { id: '1', user: { id: '1', name: 'John Doe', email: 'john@example.com', avatar: '/avatars/john.png' }, role: 'Super Admin', tenant: 'System', assignedAt: '2024-01-01T00:00:00Z' },
  { id: '2', user: { id: '2', name: 'Jane Smith', email: 'jane@example.com', avatar: '/avatars/jane.png' }, role: 'Tenant Admin', tenant: 'Acme Corporation', assignedAt: '2024-01-02T00:00:00Z' },
  { id: '3', user: { id: '3', name: 'Mike Johnson', email: 'mike@example.com', avatar: '/avatars/mike.png' }, role: 'Project Manager', tenant: 'TechStart Inc', assignedAt: '2024-01-03T00:00:00Z' },
  { id: '4', user: { id: '4', name: 'Sarah Lee', email: 'sarah@example.com', avatar: '/avatars/sarah.png' }, role: 'Developer', tenant: 'Acme Corporation', assignedAt: '2024-01-04T00:00:00Z' },
  { id: '5', user: { id: '5', name: 'Tom Wilson', email: 'tom@example.com', avatar: '/avatars/tom.png' }, role: 'Viewer', tenant: 'Local Business', assignedAt: '2024-01-05T00:00:00Z' },
];

export default function RolesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [activeTab, setActiveTab] = useState('roles');

  // Fetch roles data
  const { data: rolesData, loading: rolesLoading, error: rolesError, refetch } = useRoles();

  const roles = rolesData?.status === 200 ? rolesData.data.roles || [] : [];

  // Refetch when filters change
  useEffect(() => {
    setCurrentPage(1); // Reset to first page when filters change
  }, [searchQuery, selectedType]);

  useEffect(() => {
    refetch();
  }, [currentPage, pageSize, searchQuery, refetch]);

  // Filter roles (client-side filtering)
  const filteredRoles = roles.filter((role: any) => {
    const matchesSearch = role.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (role.description && role.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesType = selectedType === 'all' || role.type === selectedType;
    
    return matchesSearch && matchesType;
  });

  const totalPages = Math.ceil(filteredRoles.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedRoles = filteredRoles.slice(startIndex, startIndex + pageSize);

  const getRoleTypeBadge = (type: string) => {
    switch (type) {
      case 'system':
        return <Badge className="bg-red-100 text-red-800">System</Badge>;
      case 'tenant':
        return <Badge className="bg-blue-100 text-blue-800">Tenant</Badge>;
      case 'custom':
        return <Badge className="bg-green-100 text-green-800">Custom</Badge>;
      default:
        return <Badge variant="outline">{type || 'Custom'}</Badge>;
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  // Calculate stats from real data
  const totalRoles = roles.length;
  const systemRoles = roles.filter((r: any) => r.type === 'system').length;
  const customRoles = roles.filter((r: any) => r.type === 'custom').length;
  const totalUsers = roles.reduce((sum: number, role: any) => sum + (role.userCount || 0), 0);

  const permissionCategories = [...new Set(mockPermissions.map(p => p.category))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Roles & Permissions</h1>
          <p className="text-muted-foreground">
            Manage user roles and access permissions
          </p>
        </div>
        <Button asChild>
          <Link href="/roles/create">
            <Plus className="mr-2 h-4 w-4" />
            Create Role
          </Link>
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Roles</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {rolesLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{totalRoles}</div>
                <p className="text-xs text-muted-foreground">
                  {systemRoles} system, {customRoles} custom
                </p>
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {rolesLoading ? (
              <div className="flex items-center space-x-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm text-muted-foreground">Loading...</span>
              </div>
            ) : (
              <>
                <div className="text-2xl font-bold">{totalUsers}</div>
                <p className="text-xs text-muted-foreground">
                  Users with assigned roles
                </p>
              </>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Permissions</CardTitle>
            <Key className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{mockPermissions.length}</div>
            <p className="text-xs text-muted-foreground">
              Available permissions
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Categories</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{permissionCategories.length}</div>
            <p className="text-xs text-muted-foreground">
              Permission categories
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="roles">Roles</TabsTrigger>
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
          <TabsTrigger value="assignments">Role Assignments</TabsTrigger>
        </TabsList>

        {/* Roles Tab */}
        <TabsContent value="roles" className="space-y-4">
          {/* Filters */}
          <Card>
            <CardHeader>
              <CardTitle>Filter Roles</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col space-y-4 md:flex-row md:space-y-0 md:space-x-4">
                <div className="flex-1">
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search roles..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10"
                    />
                  </div>
                </div>
                <Select value={selectedType} onValueChange={setSelectedType}>
                  <SelectTrigger className="w-full md:w-[180px]">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                    <SelectItem value="tenant">Tenant</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Roles Table */}
          <Card>
            <CardHeader>
              <CardTitle>Roles ({filteredRoles.length})</CardTitle>
              <CardDescription>
                Manage user roles and their permissions
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Role</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Users</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Updated</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rolesLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6">
                        <div className="flex items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin mr-2" />
                          Loading roles...
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : rolesError ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-red-600">
                        Error loading roles: {rolesError.message}
                      </TableCell>
                    </TableRow>
                  ) : filteredRoles.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-6 text-muted-foreground">
                        No roles found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedRoles.map((role: any) => (
                      <TableRow key={role.id}>
                        <TableCell>
                          <div className="space-y-1">
                            <div className="font-medium">{role.name}</div>
                            <div className="text-sm text-muted-foreground">
                              {role.description || 'No description'}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {getRoleTypeBadge(role.type)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            <span>{role.userCount || 0}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Key className="h-4 w-4 text-muted-foreground" />
                            <span>{role.permissions ? role.permissions.length : 0}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm text-muted-foreground">
                            {formatDate(role.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm text-muted-foreground">
                            {formatDate(role.updatedAt)}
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
                                <Edit className="mr-2 h-4 w-4" />
                                Edit Role
                              </DropdownMenuItem>
                              <DropdownMenuItem>
                                <UserCheck className="mr-2 h-4 w-4" />
                                Manage Users
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-red-600">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete Role
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Permissions Tab */}
        <TabsContent value="permissions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Permission Matrix</CardTitle>
              <CardDescription>
                View all available permissions organized by category
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {permissionCategories.map((category) => (
                  <div key={category} className="space-y-2">
                    <h3 className="font-medium text-lg">{category}</h3>
                    <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
                      {mockPermissions
                        .filter(p => p.category === category)
                        .map((permission) => (
                          <div key={permission.id} className="flex items-center space-x-2 p-3 border rounded-lg">
                            <Key className="h-4 w-4 text-muted-foreground" />
                            <div className="flex-1">
                              <div className="font-medium text-sm">{permission.name}</div>
                              <div className="text-xs text-muted-foreground">{permission.description}</div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Role Assignments Tab */}
        <TabsContent value="assignments" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Role Assignments</CardTitle>
              <CardDescription>
                Manage user role assignments across tenants
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Tenant</TableHead>
                    <TableHead>Assigned Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mockUserRoles.map((assignment) => (
                    <TableRow key={assignment.id}>
                      <TableCell>
                        <div className="flex items-center space-x-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={assignment.user.avatar} alt={assignment.user.name} />
                            <AvatarFallback>
                              {assignment.user.name.split(' ').map(n => n[0]).join('')}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-medium">{assignment.user.name}</div>
                            <div className="text-sm text-muted-foreground">{assignment.user.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{assignment.role}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                          <span>{assignment.tenant}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm text-muted-foreground">
                          {formatDate(assignment.assignedAt)}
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
                              <Edit className="mr-2 h-4 w-4" />
                              Change Role
                            </DropdownMenuItem>
                            <DropdownMenuItem>
                              <Eye className="mr-2 h-4 w-4" />
                              View Permissions
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-red-600">
                              <Trash2 className="mr-2 h-4 w-4" />
                              Remove Assignment
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
} 