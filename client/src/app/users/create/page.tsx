'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Textarea } from '@/components/ui/textarea';
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Building2, 
  Shield, 
  ArrowLeft,
  AlertCircle,
  Plus,
  X,
  Loader2
} from 'lucide-react';

// Import API hooks
import { useTenants, useRoles, useCreateUser } from '@/lib/api/hooks';

interface FormData {
  name: string;
  email: string;
  phone: string;
  title: string;
  bio: string;
  location: string;
  tenantIds: string[];
  primaryTenantId: string;
  roleIds: string[];
  skills: string[];
  sendWelcomeEmail: boolean;
  requirePasswordChange: boolean;
  active: boolean;
}

export default function CreateUserPage() {
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    phone: '',
    title: '',
    bio: '',
    location: '',
    tenantIds: [],
    primaryTenantId: '',
    roleIds: [],
    skills: [],
    sendWelcomeEmail: true,
    requirePasswordChange: true,
    active: true,
  });
  const [error, setError] = useState('');
  const [newSkill, setNewSkill] = useState('');

  const router = useRouter();

  // Fetch data from API
  const { data: tenantsData, loading: tenantsLoading } = useTenants();
  const { data: rolesData, loading: rolesLoading } = useRoles();
  const { mutate: createUser, loading: createLoading } = useCreateUser();

  // Extract data from API responses
  const tenants = tenantsData?.status === 200 ? tenantsData.data.data || [] : [];
  const roles = rolesData?.status === 200 ? rolesData.data.roles || [] : [];

  const handleInputChange = (field: keyof FormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleTenantToggle = (tenantId: string) => {
    const newTenantIds = formData.tenantIds.includes(tenantId)
      ? formData.tenantIds.filter(id => id !== tenantId)
      : [...formData.tenantIds, tenantId];
    
    setFormData(prev => ({ 
      ...prev, 
      tenantIds: newTenantIds,
      // Reset primary tenant if it's no longer selected
      primaryTenantId: newTenantIds.includes(prev.primaryTenantId) ? prev.primaryTenantId : ''
    }));
  };

  const handleRoleToggle = (roleId: string) => {
    const newRoleIds = formData.roleIds.includes(roleId)
      ? formData.roleIds.filter(id => id !== roleId)
      : [...formData.roleIds, roleId];
    
    setFormData(prev => ({ ...prev, roleIds: newRoleIds }));
  };

  const addSkill = () => {
    if (newSkill.trim() && !formData.skills.includes(newSkill.trim())) {
      setFormData(prev => ({ 
        ...prev, 
        skills: [...prev.skills, newSkill.trim()] 
      }));
      setNewSkill('');
    }
  };

  const removeSkill = (skill: string) => {
    setFormData(prev => ({ 
      ...prev, 
      skills: prev.skills.filter(s => s !== skill) 
    }));
  };

  const validateForm = () => {
    if (!formData.name.trim()) return 'Name is required';
    if (!formData.email.trim()) return 'Email is required';
    if (formData.tenantIds.length === 0) return 'At least one tenant must be selected';
    if (!formData.primaryTenantId) return 'Primary tenant must be selected';
    
    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) return 'Invalid email format';
    
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');

    try {
      // Prepare data for API
      const userData = {
        name: formData.name,
        email: formData.email,
        password: 'TempPassword123!', // TODO: Generate secure password or let user set it
        tenantIds: formData.tenantIds,
        primaryTenantId: formData.primaryTenantId,
        roles: formData.roleIds,
      };

      await createUser(userData);
      router.push('/users?message=User created successfully');
    } catch (err: any) {
      setError(err.message || 'An error occurred while creating the user. Please try again.');
    }
  };

  const isLoading = tenantsLoading || rolesLoading;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="outline" size="sm" asChild>
          <Link href="/users">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Users
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Create User</h1>
          <p className="text-muted-foreground">
            Add a new user to the system
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Basic Information */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Basic Information
                </CardTitle>
                <CardDescription>
                  Enter the user's basic details and contact information
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full Name *</Label>
                    <Input
                      id="name"
                      placeholder="Enter full name"
                      value={formData.name}
                      onChange={(e) => handleInputChange('name', e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address *</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="Enter email address"
                      value={formData.email}
                      onChange={(e) => handleInputChange('email', e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone Number</Label>
                    <Input
                      id="phone"
                      placeholder="Enter phone number"
                      value={formData.phone}
                      onChange={(e) => handleInputChange('phone', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="title">Job Title</Label>
                    <Input
                      id="title"
                      placeholder="Enter job title"
                      value={formData.title}
                      onChange={(e) => handleInputChange('title', e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="location">Location</Label>
                  <Input
                    id="location"
                    placeholder="Enter location (city, state, country)"
                    value={formData.location}
                    onChange={(e) => handleInputChange('location', e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea
                    id="bio"
                    placeholder="Enter a brief bio or description"
                    value={formData.bio}
                    onChange={(e) => handleInputChange('bio', e.target.value)}
                    rows={3}
                  />
                </div>

                {/* Skills */}
                <div className="space-y-2">
                  <Label>Skills</Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Add a skill"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addSkill())}
                    />
                    <Button type="button" onClick={addSkill} size="sm">
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  {formData.skills.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {formData.skills.map((skill) => (
                        <Badge key={skill} variant="secondary" className="flex items-center gap-1">
                          {skill}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-4 w-4 p-0 hover:bg-transparent"
                            onClick={() => removeSkill(skill)}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Access & Permissions */}
          <div className="space-y-6">
            {/* Tenant Assignment */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  Tenant Access
                </CardTitle>
                <CardDescription>
                  Select which tenants this user can access
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {isLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tenants.map((tenant: any) => (
                      <div key={tenant.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`tenant-${tenant.id}`}
                          checked={formData.tenantIds.includes(tenant.id)}
                          onCheckedChange={() => handleTenantToggle(tenant.id)}
                        />
                        <Label htmlFor={`tenant-${tenant.id}`} className="flex-1">
                          <div className="font-medium">{tenant.name}</div>
                          <div className="text-sm text-muted-foreground">{tenant.domain || 'No domain'}</div>
                        </Label>
                      </div>
                    ))}
                    {tenants.length === 0 && (
                      <p className="text-sm text-muted-foreground">No tenants available</p>
                    )}
                  </div>
                )}

                {formData.tenantIds.length > 0 && (
                  <div className="space-y-2">
                    <Label htmlFor="primaryTenant">Primary Tenant *</Label>
                    <Select 
                      value={formData.primaryTenantId} 
                      onValueChange={(value) => handleInputChange('primaryTenantId', value)}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select primary tenant" />
                      </SelectTrigger>
                      <SelectContent>
                        {tenants
                          .filter((tenant: any) => formData.tenantIds.includes(tenant.id))
                          .map((tenant: any) => (
                            <SelectItem key={tenant.id} value={tenant.id}>
                              {tenant.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Role Assignment */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Roles & Permissions
                </CardTitle>
                <CardDescription>
                  Assign roles to define user permissions
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {roles.map((role: any) => (
                      <div key={role.id} className="flex items-center space-x-2">
                        <Checkbox
                          id={`role-${role.id}`}
                          checked={formData.roleIds.includes(role.id)}
                          onCheckedChange={() => handleRoleToggle(role.id)}
                        />
                        <Label htmlFor={`role-${role.id}`} className="flex-1">
                          <div className="font-medium">{role.name}</div>
                          <div className="text-sm text-muted-foreground">{role.description || 'No description'}</div>
                        </Label>
                      </div>
                    ))}
                    {roles.length === 0 && (
                      <p className="text-sm text-muted-foreground">No roles available</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Account Settings */}
            <Card>
              <CardHeader>
                <CardTitle>Account Settings</CardTitle>
                <CardDescription>
                  Configure account options and notifications
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="sendWelcomeEmail"
                    checked={formData.sendWelcomeEmail}
                    onCheckedChange={(checked) => handleInputChange('sendWelcomeEmail', checked)}
                  />
                  <Label htmlFor="sendWelcomeEmail">Send welcome email</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="requirePasswordChange"
                    checked={formData.requirePasswordChange}
                    onCheckedChange={(checked) => handleInputChange('requirePasswordChange', checked)}
                  />
                  <Label htmlFor="requirePasswordChange">Require password change on first login</Label>
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="active"
                    checked={formData.active}
                    onCheckedChange={(checked) => handleInputChange('active', checked)}
                  />
                  <Label htmlFor="active">Account active</Label>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Form Actions */}
        <div className="flex items-center justify-end gap-4">
          <Button type="button" variant="outline" asChild>
            <Link href="/users">Cancel</Link>
          </Button>
          <Button type="submit" disabled={createLoading || isLoading}>
            {createLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating User...
              </>
            ) : (
              'Create User'
            )}
          </Button>
        </div>
      </form>
    </div>
  );
} 