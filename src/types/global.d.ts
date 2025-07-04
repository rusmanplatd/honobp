import { RedisClientType } from "redis";

declare global {
  // Global Redis client instance
  var redisClient: RedisClientType | null;

  // Current tenant ID
  var tenantId: string | undefined;

  // Add any other global variables here
  namespace NodeJS {
    interface ProcessEnv {
      PORT?: string;
      NODE_ENV?: "development" | "production" | "test";
      DATABASE_URL: string;
      JWT_SECRET: string;
      JWT_EXPIRES_IN?: string;
      REDIS_URL?: string;
      REDIS_TOKEN?: string;
      PERMISSION_CACHE_TTL?: string;
      LOG_LEVEL?: "DEBUG" | "INFO" | "WARN" | "ERROR" | "FATAL";
      LOG_COLORS?: string;
      METRICS_ENABLED?: string;
      METRICS_PORT?: string;
      TRACING_ENABLED?: string;
      TRACING_EXPORTER?: "console" | "jaeger" | "zipkin" | "otlp";
      TRACING_ENDPOINT?: string;
      HEALTH_CHECK_ENABLED?: string;
      ALLOWED_ORIGINS?: string;
      DEFAULT_TENANT_DOMAIN?: string;
      COOKIE_SECRET?: string;
      COOKIE_DOMAIN?: string;
      COOKIE_SECURE?: string;
      APP_NAME?: string;
      APP_URL?: string;
      MFA_ENABLED?: string;
      MFA_ISSUER?: string;
    }
  }

  var metricsRegistry: {
    metrics: () => Promise<string>;
    register: (name: string, help: string, labelNames?: string[]) => any;
    increment: (name: string, labels?: Record<string, string | number>) => void;
    decrement: (name: string, labels?: Record<string, string | number>) => void;
    set: (
      name: string,
      value: number,
      labels?: Record<string, string | number>,
    ) => void;
    observe: (
      name: string,
      value: number,
      labels?: Record<string, string | number>,
    ) => void;
  } | null;
}

export {};
