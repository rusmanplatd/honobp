'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { 
  Home, 
  Users, 
  Building2, 
  FolderOpen, 
  Settings, 
  Shield, 
  Bell, 
  BarChart3, 
  FileText, 
  Zap,
  ChevronDown,
  ChevronRight,
  Server,
  Database,
  Key,
  UserCheck,
  Globe,
  Palette,
  Mail,
  Smartphone,
  HardDrive,
  Activity,
  Lock,
  Webhook,
  Cloud,
  MonitorSpeaker
} from 'lucide-react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

interface SidebarProps {
  className?: string;
}

interface NavItem {
  title: string;
  href?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  children?: NavItem[];
}

const navigationItems: NavItem[] = [
  {
    title: 'Dashboard',
    href: '/dashboard',
    icon: Home,
  },
  {
    title: 'Users',
    icon: Users,
    children: [
      { title: 'All Users', href: '/users', icon: Users },
      { title: 'Create User', href: '/users/create', icon: Users },
      { title: 'User Activity', href: '/users/activity', icon: Activity },
      { title: 'User Analytics', href: '/users/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Tenants',
    icon: Building2,
    children: [
      { title: 'All Tenants', href: '/tenants', icon: Building2 },
      { title: 'Create Tenant', href: '/tenants/create', icon: Building2 },
      { title: 'Tenant Features', href: '/tenants/features', icon: Zap },
      { title: 'Tenant Analytics', href: '/tenants/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Projects',
    icon: FolderOpen,
    children: [
      { title: 'All Projects', href: '/projects', icon: FolderOpen },
      { title: 'Create Project', href: '/projects/create', icon: FolderOpen },
      { title: 'Project Status', href: '/projects/status', icon: Activity },
    ],
  },
  {
    title: 'Services',
    icon: Server,
    children: [
      { title: 'All Services', href: '/services', icon: Server },
      { title: 'Create Service', href: '/services/create', icon: Server },
      { title: 'Service Categories', href: '/services/categories', icon: Database },
    ],
  },
  {
    title: 'Access Control',
    icon: Shield,
    children: [
      { title: 'Roles', href: '/roles', icon: UserCheck },
      { title: 'Permissions', href: '/permissions', icon: Key },
      { title: 'Role Assignments', href: '/roles/assignments', icon: Shield },
    ],
  },
  {
    title: 'Authentication',
    icon: Lock,
    children: [
      { title: 'SSO Providers', href: '/auth/sso', icon: Globe },
      { title: 'MFA Settings', href: '/auth/mfa', icon: Smartphone },
      { title: 'WebAuthn', href: '/auth/webauthn', icon: Key },
      { title: 'Password Policy', href: '/auth/password-policy', icon: Lock },
    ],
  },
  {
    title: 'Notifications',
    icon: Bell,
    children: [
      { title: 'All Notifications', href: '/notifications', icon: Bell },
      { title: 'Templates', href: '/notifications/templates', icon: FileText },
      { title: 'Preferences', href: '/notifications/preferences', icon: Settings },
      { title: 'Web Push', href: '/notifications/web-push', icon: MonitorSpeaker },
    ],
  },
  {
    title: 'System',
    icon: Settings,
    children: [
      { title: 'Cache Management', href: '/system/cache', icon: Database },
      { title: 'File Storage', href: '/system/files', icon: HardDrive },
      { title: 'Job Queue', href: '/system/jobs', icon: Activity },
      { title: 'Metrics', href: '/system/metrics', icon: BarChart3 },
      { title: 'Health Check', href: '/system/health', icon: Activity },
      { title: 'Observability', href: '/system/observability', icon: Activity },
    ],
  },
  {
    title: 'Integrations',
    icon: Webhook,
    children: [
      { title: 'Webhooks', href: '/integrations/webhooks', icon: Webhook },
      { title: 'API Keys', href: '/integrations/api-keys', icon: Key },
      { title: 'Email Settings', href: '/integrations/email', icon: Mail },
      { title: 'SMS Settings', href: '/integrations/sms', icon: Smartphone },
    ],
  },
  {
    title: 'Settings',
    icon: Settings,
    children: [
      { title: 'General', href: '/settings/general', icon: Settings },
      { title: 'Appearance', href: '/settings/appearance', icon: Palette },
      { title: 'Security', href: '/settings/security', icon: Shield },
      { title: 'Backup', href: '/settings/backup', icon: Cloud },
    ],
  },
];

export function Sidebar({ className }: SidebarProps) {
  const pathname = usePathname();
  const [openItems, setOpenItems] = useState<string[]>(['Dashboard']);

  const toggleItem = (title: string) => {
    setOpenItems(prev => 
      prev.includes(title) 
        ? prev.filter(item => item !== title)
        : [...prev, title]
    );
  };

  const renderNavItem = (item: NavItem, level = 0) => {
    const isActive = item.href && pathname === item.href;
    const isOpen = openItems.includes(item.title);
    const hasChildren = item.children && item.children.length > 0;

    if (hasChildren) {
      return (
        <Collapsible key={item.title} open={isOpen} onOpenChange={() => toggleItem(item.title)}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                "w-full justify-start gap-2 font-normal",
                level > 0 && "pl-8",
                isActive && "bg-accent text-accent-foreground"
              )}
            >
              <item.icon className="h-4 w-4" />
              <span className="flex-1 text-left">{item.title}</span>
              {item.badge && (
                <Badge variant="secondary" className="ml-auto">
                  {item.badge}
                </Badge>
              )}
              {isOpen ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="space-y-1">
            {item.children?.map(child => renderNavItem(child, level + 1))}
          </CollapsibleContent>
        </Collapsible>
      );
    }

    return (
      <Button
        key={item.title}
        variant="ghost"
        className={cn(
          "w-full justify-start gap-2 font-normal",
          level > 0 && "pl-8",
          isActive && "bg-accent text-accent-foreground"
        )}
        asChild
      >
        <Link href={item.href || '#'}>
          <item.icon className="h-4 w-4" />
          <span className="flex-1 text-left">{item.title}</span>
          {item.badge && (
            <Badge variant="secondary" className="ml-auto">
              {item.badge}
            </Badge>
          )}
        </Link>
      </Button>
    );
  };

  return (
    <div className={cn("pb-12", className)}>
      <div className="space-y-4 py-4">
        <div className="px-3 py-2">
          <h2 className="mb-2 px-4 text-lg font-semibold tracking-tight">
            HonoBP Admin
          </h2>
          <ScrollArea className="h-[calc(100vh-8rem)]">
            <div className="space-y-1">
              {navigationItems.map(item => renderNavItem(item))}
            </div>
          </ScrollArea>
        </div>
      </div>
    </div>
  );
} 