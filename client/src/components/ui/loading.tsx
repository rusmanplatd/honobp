import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

interface LoadingProps {
  variant?: 'spinner' | 'dots' | 'pulse' | 'skeleton';
  size?: 'sm' | 'md' | 'lg';
  text?: string;
  className?: string;
  fullScreen?: boolean;
}

export function Loading({ 
  variant = 'spinner', 
  size = 'md', 
  text, 
  className,
  fullScreen = false 
}: LoadingProps) {
  const sizeClasses = {
    sm: 'h-4 w-4',
    md: 'h-6 w-6',
    lg: 'h-8 w-8'
  };

  const textSizeClasses = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-lg'
  };

  const LoadingContent = () => {
    switch (variant) {
      case 'spinner':
        return (
          <div className="flex flex-col items-center space-y-2">
            <Loader2 className={cn('animate-spin text-primary', sizeClasses[size])} />
            {text && (
              <p className={cn('text-muted-foreground', textSizeClasses[size])}>
                {text}
              </p>
            )}
          </div>
        );

      case 'dots':
        return (
          <div className="flex flex-col items-center space-y-2">
            <div className="flex space-x-1">
              <div className={cn('bg-primary rounded-full animate-pulse', sizeClasses[size])} 
                   style={{ animationDelay: '0ms' }} />
              <div className={cn('bg-primary rounded-full animate-pulse', sizeClasses[size])} 
                   style={{ animationDelay: '150ms' }} />
              <div className={cn('bg-primary rounded-full animate-pulse', sizeClasses[size])} 
                   style={{ animationDelay: '300ms' }} />
            </div>
            {text && (
              <p className={cn('text-muted-foreground', textSizeClasses[size])}>
                {text}
              </p>
            )}
          </div>
        );

      case 'pulse':
        return (
          <div className="flex flex-col items-center space-y-2">
            <div className={cn('bg-primary rounded-full animate-pulse', sizeClasses[size])} />
            {text && (
              <p className={cn('text-muted-foreground animate-pulse', textSizeClasses[size])}>
                {text}
              </p>
            )}
          </div>
        );

      case 'skeleton':
        return (
          <div className="space-y-2">
            <div className="h-4 bg-muted rounded animate-pulse" />
            <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
            <div className="h-4 bg-muted rounded animate-pulse w-1/2" />
            {text && (
              <p className={cn('text-muted-foreground', textSizeClasses[size])}>
                {text}
              </p>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  if (fullScreen) {
    return (
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
        <Card className="p-6">
          <CardContent className="p-0">
            <LoadingContent />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className={cn('flex items-center justify-center p-4', className)}>
      <LoadingContent />
    </div>
  );
}

// Skeleton components for specific use cases
export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex space-x-4">
          {Array.from({ length: columns }).map((_, j) => (
            <div key={j} className="h-4 bg-muted rounded animate-pulse flex-1" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-3">
          <div className="h-6 bg-muted rounded animate-pulse w-1/4" />
          <div className="h-4 bg-muted rounded animate-pulse" />
          <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
          <div className="h-4 bg-muted rounded animate-pulse w-1/2" />
        </div>
      </CardContent>
    </Card>
  );
}

export function AvatarSkeleton() {
  return <div className="h-8 w-8 bg-muted rounded-full animate-pulse" />;
}

export function ButtonSkeleton() {
  return <div className="h-10 bg-muted rounded animate-pulse w-24" />;
}

// Loading overlay for forms
export function LoadingOverlay({ children, loading }: { children: React.ReactNode; loading: boolean }) {
  return (
    <div className="relative">
      {children}
      {loading && (
        <div className="absolute inset-0 bg-background/50 backdrop-blur-sm flex items-center justify-center z-10">
          <Loading variant="spinner" size="lg" text="Processing..." />
        </div>
      )}
    </div>
  );
} 