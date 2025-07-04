import { config } from "dotenv";
import { z } from "zod";

// Load environment variables from .env file
config();

// Helper schemas for common validation patterns
const booleanString = z.string().transform((val) => val === "true");
const positiveInteger = z
  .string()
  .regex(/^\d+$/)
  .transform((val) => parseInt(val, 10));
const nonEmptyString = z.string().min(1);
const urlString = z.string().url();
const emailString = z.string().email();
const portNumber = z
  .string()
  .regex(/^\d+$/)
  .transform((val) => {
    const port = parseInt(val, 10);
    if (port < 1 || port > 65535) {
      throw new Error("Port must be between 1 and 65535");
    }
    return port;
  });

const percentage = z
  .string()
  .regex(/^(100|[1-9]?\d)$/)
  .transform((val) => parseInt(val, 10));
const duration = z.string().regex(/^\d+[smhd]$/);

// Define environment schema with enhanced validation
const envSchema = z
  .object({
    // Server Configuration
    PORT: portNumber.default("3000"),
    HOST: z.string().default("0.0.0.0"),
    NODE_ENV: z
      .enum(["development", "production", "test", "staging"])
      .default("development"),
    APP_NAME: nonEmptyString.default("Hono BP"),
    APP_URL: urlString.default("http://localhost:3000"),
    APP_VERSION: z.string().default("1.0.0"),
    AUTO_RUN_MIGRATIONS: booleanString.default("false"),
    GRACEFUL_SHUTDOWN_TIMEOUT: positiveInteger.default("30000"), // 30 seconds
    KEEP_ALIVE_TIMEOUT: positiveInteger.default("5000"), // 5 seconds
    BODY_LIMIT: positiveInteger.default("10485760"), // 10MB

    // Database Configuration
    DATABASE_URL: nonEmptyString,
    DATABASE_POOL_SIZE: positiveInteger.default("10"),
    DATABASE_MAX_POOL_SIZE: positiveInteger.default("20"),
    DATABASE_MIN_POOL_SIZE: positiveInteger.default("2"),
    DATABASE_TIMEOUT: positiveInteger.default("30000"), // 30 seconds
    DATABASE_IDLE_TIMEOUT: positiveInteger.default("600000"), // 10 minutes
    DATABASE_SSL: booleanString.default("false"),
    DATABASE_SSL_REJECT_UNAUTHORIZED: booleanString.default("true"),
    DATABASE_DEBUG: booleanString.default("false"),
    DATABASE_RETRY_ATTEMPTS: positiveInteger.default("3"),
    DATABASE_RETRY_DELAY: positiveInteger.default("1000"),
    DATABASE_QUERY_TIMEOUT: positiveInteger.default("60000"), // 1 minute
    DATABASE_STATEMENT_TIMEOUT: positiveInteger.default("30000"), // 30 seconds
    DATABASE_LOCK_TIMEOUT: positiveInteger.default("10000"), // 10 seconds

    // JWT Configuration
    JWT_SECRET: nonEmptyString.min(
      32,
      "JWT secret must be at least 32 characters",
    ),
    JWT_EXPIRES_IN: duration.default("1d"),
    JWT_REFRESH_EXPIRES_IN: duration.default("7d"),
    JWT_ISSUER: nonEmptyString.default("hono-bp"),
    JWT_AUDIENCE: nonEmptyString.default("hono-bp"),
    JWT_ALGORITHM: z
      .enum(["HS256", "HS384", "HS512", "RS256", "RS384", "RS512"])
      .default("HS256"),
    JWT_CLOCK_TOLERANCE: positiveInteger.default("30"), // 30 seconds
    JWT_MAX_AGE: positiveInteger.default("86400"), // 24 hours
    JWT_NOT_BEFORE_TOLERANCE: positiveInteger.default("0"),

    // Redis Configuration
    REDIS_URL: nonEmptyString.default("redis://localhost:6379"),
    REDIS_PASSWORD: z.string().optional(),
    REDIS_DB: z.number().int().min(0).max(15).default(0),
    REDIS_USERNAME: z.string().optional(),
    REDIS_TLS_ENABLED: booleanString.default("false"),
    REDIS_CONNECTION_TIMEOUT: positiveInteger.default("5000"),
    REDIS_COMMAND_TIMEOUT: positiveInteger.default("5000"),
    REDIS_RETRY_DELAY_ON_FAILOVER: positiveInteger.default("100"),
    REDIS_MAX_RETRIES_PER_REQUEST: positiveInteger.default("3"),
    REDIS_TIMEOUT: positiveInteger.default("5000"),
    REDIS_CONNECT_TIMEOUT: positiveInteger.default("10000"),
    REDIS_RETRY_ATTEMPTS: positiveInteger.default("3"),
    REDIS_RETRY_DELAY: positiveInteger.default("1000"),
    REDIS_MAX_RETRY_DELAY: positiveInteger.default("5000"),
    REDIS_KEEP_ALIVE: positiveInteger.default("30000"),
    REDIS_FAMILY: z.enum(["4", "6"]).default("4"),
    REDIS_LAZY_CONNECT: booleanString.default("true"),
    REDIS_MAX_RECONNECT_ATTEMPTS: positiveInteger.default("10"),

    // Cache Configuration
    CACHE_ENABLED: booleanString.default("true"),
    CACHE_TYPE: z.enum(["memory", "redis"]).default("memory"),
    CACHE_TTL: positiveInteger.default("300"), // 5 minutes default TTL
    CACHE_PREFIX: nonEmptyString.default("honobp:"),
    CACHE_MAX_SIZE: positiveInteger.default("1000"), // Maximum number of items in memory cache
    CACHE_MAX_MEMORY: positiveInteger.default("134217728"), // 128MB
    CACHE_COMPRESSION_ENABLED: booleanString.default("true"),
    CACHE_COMPRESSION_THRESHOLD: positiveInteger.default("1024"), // 1KB
    CACHE_METRICS_ENABLED: booleanString.default("true"),
    CACHE_CIRCUIT_BREAKER_ENABLED: booleanString.default("true"),
    CACHE_CIRCUIT_BREAKER_THRESHOLD: positiveInteger.default("5"),
    CACHE_CIRCUIT_BREAKER_TIMEOUT: positiveInteger.default("60000"), // 1 minute
    CACHE_WARMUP_ENABLED: booleanString.default("false"),
    CACHE_CLEANUP_INTERVAL: positiveInteger.default("300000"), // 5 minutes
    CACHE_LRU_ENABLED: booleanString.default("true"),

    // File Storage Configuration
    FILE_STORAGE_PATH: nonEmptyString.default("./uploads"),
    FILE_MAX_SIZE: positiveInteger.default("10485760"), // 10MB default max file size
    FILE_MAX_FILES: positiveInteger.default("10"), // Max files per upload
    FILE_ALLOWED_TYPES: nonEmptyString.default("*"), // * means all types allowed
    FILE_BLOCKED_TYPES: z.string().default("exe,bat,cmd,scr,pif,com"),
    FILE_DEDUPLICATE: booleanString.default("true"),
    FILE_STORAGE_TYPE: z.enum(["local", "s3", "gcs", "azure"]).default("local"),
    FILE_S3_BUCKET: z.string().optional(),
    FILE_S3_REGION: z.string().optional(),
    FILE_S3_ACCESS_KEY: z.string().optional(),
    FILE_S3_SECRET_KEY: z.string().optional(),
    FILE_S3_ENDPOINT: z.string().optional(),
    FILE_S3_FORCE_PATH_STYLE: booleanString.default("false"),
    FILE_VIRUS_SCAN_ENABLED: booleanString.default("false"),
    FILE_THUMBNAIL_GENERATION: booleanString.default("true"),
    FILE_THUMBNAIL_SIZES: z.string().default("150x150,300x300,600x600"),
    FILE_ENCRYPTION_ENABLED: booleanString.default("false"),
    FILE_ENCRYPTION_KEY: z.string().optional(),
    FILE_QUARANTINE_ENABLED: booleanString.default("true"),
    FILE_RETENTION_DAYS: positiveInteger.default("365"),

    // CORS Configuration
    CORS_ORIGIN: nonEmptyString.default("*"),
    CORS_CREDENTIALS: booleanString.default("true"),
    CORS_MAX_AGE: positiveInteger.default("86400"), // 24 hours
    CORS_ALLOWED_HEADERS: z
      .string()
      .default("Content-Type,Authorization,X-API-Key,X-Request-ID,X-Tenant"),
    CORS_EXPOSED_HEADERS: z
      .string()
      .default("Content-Type,Content-Length,X-Request-ID"),
    CORS_ALLOWED_METHODS: z
      .string()
      .default("GET,POST,PUT,DELETE,OPTIONS,PATCH"),
    CORS_PREFLIGHT_CONTINUE: booleanString.default("false"),
    CORS_OPTIONS_SUCCESS_STATUS: positiveInteger.default("204"),

    // Cookie Configuration
    COOKIE_SECRET: nonEmptyString
      .min(32, "Cookie secret must be at least 32 characters")
      .default("cookie-secret-change-in-production-32chars"),
    COOKIE_SECURE: booleanString.default("false"),
    COOKIE_DOMAIN: z.string().optional(),
    COOKIE_PATH: z.string().default("/"),
    COOKIE_SAME_SITE: z.enum(["strict", "lax", "none"]).default("lax"),
    COOKIE_HTTP_ONLY: booleanString.default("true"),
    COOKIE_MAX_AGE: positiveInteger.default("86400"), // 24 hours
    COOKIE_SIGNED: booleanString.default("true"),

    // Session Configuration
    SESSION_SECRET: nonEmptyString
      .min(32, "Session secret must be at least 32 characters")
      .default("session-secret-change-in-production-32chars"),
    SESSION_MAX_AGE: positiveInteger.default("86400"), // 24 hours
    SESSION_ROLLING: booleanString.default("true"),
    SESSION_SAVE_UNINITIALIZED: booleanString.default("false"),
    SESSION_RESAVE: booleanString.default("false"),
    SESSION_STORE_TYPE: z
      .enum(["memory", "redis", "database"])
      .default("memory"),
    SESSION_CLEANUP_INTERVAL: positiveInteger.default("3600000"), // 1 hour

    // Logging Configuration
    LOG_LEVEL: z
      .enum(["debug", "info", "warn", "error", "fatal"])
      .default("info"),
    LOG_COLORS: booleanString.default("true"),
    LOG_STRUCTURED: booleanString.default("true"),
    LOG_TIMESTAMP: booleanString.default("true"),
    LOG_MAX_FILES: positiveInteger.default("10"),
    LOG_MAX_SIZE: nonEmptyString.default("10m"),
    LOG_ROTATE: booleanString.default("true"),
    LOG_COMPRESS: booleanString.default("true"),
    LOG_DATE_PATTERN: z.string().default("YYYY-MM-DD"),
    LOG_AUDIT_ENABLED: booleanString.default("true"),
    LOG_PERFORMANCE_ENABLED: booleanString.default("false"),
    LOG_SQL_ENABLED: booleanString.default("false"),

    // Observability - Loki (Logging)
    LOKI_URL: z.string().optional(),
    LOKI_USERNAME: z.string().optional(),
    LOKI_PASSWORD: z.string().optional(),
    LOKI_BATCH_SIZE: positiveInteger.default("100"),
    LOKI_BATCH_TIMEOUT: positiveInteger.default("5000"),
    LOKI_LABELS: z.string().default("service=honobp"),
    LOKI_MAX_RETRIES: positiveInteger.default("3"),
    LOKI_RETRY_DELAY: positiveInteger.default("1000"),

    // Metrics Configuration
    METRICS_PORT: portNumber.default("9091"),
    METRICS_HOST: z.string().default("0.0.0.0"),
    METRICS_ENABLED: booleanString.default("false"),
    METRICS_EXPORTER: z
      .enum(["prometheus", "mimir", "otlp"])
      .default("prometheus"),
    METRICS_ENDPOINT: z.string().optional(),
    METRICS_PUSH_INTERVAL: positiveInteger.default("15000"),
    METRICS_COLLECT_DEFAULT: booleanString.default("true"),
    METRICS_PREFIX: z.string().default("honobp_"),
    METRICS_HISTOGRAM_BUCKETS: z.string().default("0.1,0.5,1,2.5,5,10"),
    METRICS_SUMMARY_PERCENTILES: z.string().default("0.5,0.9,0.95,0.99"),
    METRICS_GC_ENABLED: booleanString.default("true"),
    METRICS_EVENT_LOOP_ENABLED: booleanString.default("true"),

    // Tracing Configuration
    TRACING_ENABLED: booleanString.default("false"),
    TRACING_EXPORTER: z
      .enum(["console", "jaeger", "zipkin", "otlp"])
      .default("console"),
    TRACING_ENDPOINT: z.string().optional(),
    TRACING_SERVICE_NAME: nonEmptyString.default("honobp"),
    TRACING_SERVICE_VERSION: nonEmptyString.default("1.0.0"),
    TRACING_ENVIRONMENT: z.string().default("development"),
    TRACING_SAMPLE_RATE: z
      .string()
      .regex(/^0(\.\d+)?$|^1(\.0+)?$/)
      .default("1.0"), // 0.0 to 1.0
    TRACING_BATCH_SIZE: positiveInteger.default("512"),
    TRACING_TIMEOUT: positiveInteger.default("30000"),
    TRACING_MAX_EXPORT_BATCH_SIZE: positiveInteger.default("512"),
    TRACING_EXPORT_TIMEOUT: positiveInteger.default("30000"),

    // Health Check Configuration
    HEALTH_CHECK_ENABLED: booleanString.default("true"),
    HEALTH_CHECK_INTERVAL: positiveInteger.default("30000"), // 30 seconds
    HEALTH_CHECK_TIMEOUT: positiveInteger.default("5000"), // 5 seconds
    HEALTH_CHECK_ENDPOINT: z.string().default("/health"),
    HEALTH_CHECK_DETAILED: booleanString.default("false"),
    HEALTH_CHECK_MEMORY_THRESHOLD: percentage.default("90"),
    HEALTH_CHECK_CPU_THRESHOLD: percentage.default("80"),
    HEALTH_CHECK_DISK_THRESHOLD: percentage.default("85"),

    // Rate Limiting Configuration
    API_RATE_LIMIT_WINDOW_MS: positiveInteger.default("60000"), // 1 minute
    API_RATE_LIMIT_MAX: positiveInteger.default("100"), // 100 requests per minute
    API_RATE_LIMIT_BLOCK_THRESHOLD: positiveInteger.default("0"), // 0 means disabled
    API_RATE_LIMIT_BLOCK_DURATION: positiveInteger.default("3600000"), // 1 hour
    API_RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS: booleanString.default("false"),
    API_RATE_LIMIT_SKIP_FAILED_REQUESTS: booleanString.default("false"),
    API_RATE_LIMIT_KEY_GENERATOR: z
      .enum(["ip", "user", "combined"])
      .default("ip"),

    AUTH_RATE_LIMIT_WINDOW_MS: positiveInteger.default("300000"), // 5 minutes
    AUTH_RATE_LIMIT_MAX: positiveInteger.default("10"), // 10 requests per 5 minutes
    AUTH_RATE_LIMIT_BLOCK_THRESHOLD: positiveInteger.default("20"), // Block after 20 attempts
    AUTH_RATE_LIMIT_BLOCK_DURATION: positiveInteger.default("3600000"), // 1 hour

    UPLOAD_RATE_LIMIT_WINDOW_MS: positiveInteger.default("60000"), // 1 minute
    UPLOAD_RATE_LIMIT_MAX: positiveInteger.default("10"), // 10 uploads per minute
    UPLOAD_RATE_LIMIT_SIZE_LIMIT: positiveInteger.default("104857600"), // 100MB per minute

    // Permission Cache Configuration
    PERMISSION_CACHE_TTL: positiveInteger.default("3600"), // 1 hour
    PERMISSION_CACHE_REFRESH_THRESHOLD: positiveInteger.default("300"), // 5 minutes before expiry
    PERMISSION_CACHE_MAX_SIZE: positiveInteger.default("10000"),
    PERMISSION_CACHE_PRELOAD: booleanString.default("true"),

    // Multi-tenancy Configuration
    MULTI_TENANCY_ENABLED: booleanString.default("false"),
    DEFAULT_TENANT_DOMAIN: nonEmptyString.default("localhost"),
    TENANT_ISOLATION_STRICT: booleanString.default("true"),
    TENANT_SUBDOMAIN_ENABLED: booleanString.default("false"),
    TENANT_HEADER_NAME: z.string().default("X-Tenant"),
    TENANT_QUERY_PARAM: z.string().default("tenant"),
    TENANT_PATH_PREFIX: booleanString.default("false"),
    TENANT_DEFAULT_FEATURES: z.string().default("basic,auth,profile"),

    // SSO Configuration
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_REDIRECT_URI: z.string().optional(),
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    GITHUB_REDIRECT_URI: z.string().optional(),
    MICROSOFT_CLIENT_ID: z.string().optional(),
    MICROSOFT_CLIENT_SECRET: z.string().optional(),
    MICROSOFT_TENANT_ID: z.string().optional(),
    MICROSOFT_REDIRECT_URI: z.string().optional(),
    OKTA_DOMAIN: z.string().optional(),
    OKTA_CLIENT_ID: z.string().optional(),
    OKTA_CLIENT_SECRET: z.string().optional(),
    OKTA_REDIRECT_URI: z.string().optional(),
    SSO_CALLBACK_URL: z.string().optional(),
    SSO_STATE_TTL: positiveInteger.default("600"), // 10 minutes
    SSO_PKCE_ENABLED: booleanString.default("true"),

    // MFA Configuration
    MFA_ISSUER: nonEmptyString.default("Hono BP"),
    MFA_ENABLED: booleanString.default("true"),
    MFA_METHODS: nonEmptyString.default("totp,sms,webauthn"),
    MFA_REQUIRED: booleanString.default("false"),
    MFA_REMEMBER_DEVICE_DAYS: positiveInteger.default("30"),
    MFA_RISK_THRESHOLD: positiveInteger.default("50"),
    MFA_BACKUP_CODES_COUNT: positiveInteger.default("10"),
    MFA_TOTP_WINDOW: positiveInteger.default("1"),
    MFA_TOTP_STEP: positiveInteger.default("30"),
    MFA_SMS_RATE_LIMIT: positiveInteger.default("5"), // per hour
    MFA_EMAIL_RATE_LIMIT: positiveInteger.default("3"), // per hour

    // WebAuthn Configuration
    WEBAUTHN_RP_NAME: nonEmptyString.default("Hono BP"),
    WEBAUTHN_RP_ID: z.string().optional(),
    WEBAUTHN_ORIGIN: z.string().optional(),
    WEBAUTHN_TIMEOUT: positiveInteger.default("60000"), // 1 minute
    WEBAUTHN_USER_VERIFICATION: z
      .enum(["required", "preferred", "discouraged"])
      .default("preferred"),
    WEBAUTHN_ATTESTATION: z
      .enum(["none", "indirect", "direct"])
      .default("none"),

    // Email Configuration
    SMTP_HOST: nonEmptyString.default("smtp.example.com"),
    SMTP_PORT: portNumber.default("587"),
    SMTP_SECURE: booleanString.default("false"),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: emailString.default("noreply@example.com"),
    SMTP_FROM_NAME: z.string().default("Hono BP"),
    SMTP_REPLY_TO: emailString.optional(),
    SMTP_POOL: booleanString.default("true"),
    SMTP_MAX_CONNECTIONS: positiveInteger.default("5"),
    SMTP_MAX_MESSAGES: positiveInteger.default("100"),
    SMTP_RATE_LIMIT: positiveInteger.default("14"), // per second
    SMTP_AUTH_METHOD: z
      .enum(["PLAIN", "LOGIN", "CRAM-MD5", "XOAUTH2"])
      .default("PLAIN"),
    SMTP_TLS_CIPHERS: z.string().default("SSLv3"),
    SMTP_DEBUG: booleanString.default("false"),

    // Password Policy Configuration
    PASSWORD_MIN_LENGTH: positiveInteger.default("8"),
    PASSWORD_MAX_LENGTH: positiveInteger.default("128"),
    PASSWORD_REQUIRE_UPPERCASE: booleanString.default("true"),
    PASSWORD_REQUIRE_LOWERCASE: booleanString.default("true"),
    PASSWORD_REQUIRE_NUMBERS: booleanString.default("true"),
    PASSWORD_REQUIRE_SPECIAL: booleanString.default("true"),
    PASSWORD_SPECIAL_CHARS: z.string().default("!@#$%^&*()_+-=[]{}|;:,.<>?"),
    PASSWORD_MAX_AGE: positiveInteger.default("90"), // days
    PASSWORD_PREVENT_REUSE: positiveInteger.default("5"), // previous passwords
    PASSWORD_LOCKOUT_THRESHOLD: positiveInteger.default("5"), // attempts
    PASSWORD_LOCKOUT_DURATION: positiveInteger.default("15"), // minutes
    PASSWORD_CHECK_BREACHED: booleanString.default("true"),
    PASSWORD_MIN_ENTROPY: positiveInteger.default("50"),
    PASSWORD_DICTIONARY_CHECK: booleanString.default("true"),
    PASSWORD_SIMILARITY_THRESHOLD: percentage.default("80"),
    PASSWORD_COMMON_PATTERNS_CHECK: booleanString.default("true"),

    // Email Verification Configuration
    REQUIRE_EMAIL_VERIFICATION: booleanString.default("false"),
    EMAIL_VERIFICATION_EXPIRY: duration.default("24h"),
    EMAIL_VERIFICATION_RESEND_LIMIT: positiveInteger.default("3"),
    EMAIL_VERIFICATION_RESEND_WINDOW: positiveInteger.default("300000"), // 5 minutes
    EMAIL_VERIFICATION_TOKEN_LENGTH: positiveInteger.default("32"),
    EMAIL_VERIFICATION_TEMPLATE: z.string().default("email-verification"),

    // SMS Configuration
    SMS_PROVIDER: z
      .enum([
        "none",
        "twilio",
        "aws-sns",
        "vonage",
        "nexmo",
        "messagebird",
        "test",
      ])
      .default("test"),
    SMS_FROM: z.string().default(""),
    SMS_TWILIO_ACCOUNT_SID: z.string().default(""),
    SMS_TWILIO_AUTH_TOKEN: z.string().default(""),
    SMS_TWILIO_MESSAGING_SERVICE_SID: z.string().optional(),
    SMS_AWS_REGION: z.string().optional(),
    SMS_AWS_ACCESS_KEY: z.string().optional(),
    SMS_AWS_SECRET_KEY: z.string().optional(),
    SMS_VONAGE_API_KEY: z.string().optional(),
    SMS_VONAGE_API_SECRET: z.string().optional(),
    SMS_MESSAGEBIRD_ACCESS_KEY: z.string().optional(),
    SMS_RATE_LIMIT: positiveInteger.default("10"), // per hour
    SMS_TEMPLATE_PREFIX: z.string().default("sms-"),

    // Push Notification Configuration
    PUSH_ENABLED: booleanString.default("false"),
    PUSH_VAPID_PUBLIC_KEY: z.string().optional(),
    PUSH_VAPID_PRIVATE_KEY: z.string().optional(),
    PUSH_VAPID_SUBJECT: z.string().optional(),
    PUSH_GCM_API_KEY: z.string().optional(),
    PUSH_TTL: positiveInteger.default("2419200"), // 4 weeks
    PUSH_URGENCY: z
      .enum(["very-low", "low", "normal", "high"])
      .default("normal"),
    PUSH_BATCH_SIZE: positiveInteger.default("100"),
    PUSH_RETRY_ATTEMPTS: positiveInteger.default("3"),
    PUSH_RETRY_DELAY: positiveInteger.default("1000"),

    // APNS Configuration
    APNS_KEY_ID: z.string().optional(),
    APNS_TEAM_ID: z.string().optional(),
    APNS_KEY_PATH: z.string().optional(),
    APNS_BUNDLE_ID: z.string().optional(),
    APNS_PRODUCTION: booleanString.default("false"),

    // Firebase Configuration
    FIREBASE_SERVER_KEY: z.string().optional(),
    FIREBASE_PROJECT_ID: z.string().optional(),
    FIREBASE_CLIENT_EMAIL: z.string().optional(),
    FIREBASE_PRIVATE_KEY: z.string().optional(),

    // Web Push Configuration (specific to web push service)
    WEB_PUSH_PUBLIC_KEY: z.string().optional(),
    WEB_PUSH_PRIVATE_KEY: z.string().optional(),
    WEB_PUSH_CONTACT_EMAIL: emailString.optional(),

    // WebSocket Configuration
    WEBSOCKET_ENABLED: booleanString.default("true"),
    WEBSOCKET_PORT: portNumber.optional(),
    WEBSOCKET_PATH: z.string().default("/ws"),
    WEBSOCKET_HEARTBEAT_INTERVAL: positiveInteger.default("30000"), // 30 seconds
    WEBSOCKET_MAX_CONNECTIONS: positiveInteger.default("1000"),
    WEBSOCKET_MAX_MESSAGE_SIZE: positiveInteger.default("1048576"), // 1MB
    WEBSOCKET_COMPRESSION: booleanString.default("true"),
    WEBSOCKET_TIMEOUT: positiveInteger.default("60000"), // 1 minute
    WEBSOCKET_PING_INTERVAL: positiveInteger.default("25000"), // 25 seconds
    WEBSOCKET_PONG_TIMEOUT: positiveInteger.default("5000"), // 5 seconds

    // Background Jobs Configuration
    JOBS_ENABLED: booleanString.default("true"),
    JOBS_CONCURRENCY: positiveInteger.default("5"),
    JOBS_MAX_ATTEMPTS: positiveInteger.default("3"),
    JOBS_BACKOFF_TYPE: z.enum(["fixed", "exponential"]).default("exponential"),
    JOBS_BACKOFF_DELAY: positiveInteger.default("1000"),
    JOBS_CLEANUP_INTERVAL: positiveInteger.default("3600000"), // 1 hour
    JOBS_RETENTION_DAYS: positiveInteger.default("7"),
    JOBS_QUEUE_NAME: z.string().default("default"),
    JOBS_PRIORITY_LEVELS: positiveInteger.default("10"),

    // API Documentation Configuration
    API_DOCS_ENABLED: booleanString.default("true"),
    API_DOCS_PATH: z.string().default("/docs"),
    API_DOCS_TITLE: z.string().default("Hono BP API"),
    API_DOCS_VERSION: z.string().default("1.0.0"),
    API_DOCS_DESCRIPTION: z
      .string()
      .default("Hono Backend Project API Documentation"),
    API_DOCS_CONTACT_NAME: z.string().optional(),
    API_DOCS_CONTACT_EMAIL: emailString.optional(),
    API_DOCS_CONTACT_URL: urlString.optional(),
    API_DOCS_LICENSE_NAME: z.string().default("MIT"),
    API_DOCS_LICENSE_URL: urlString.optional(),
    API_DOCS_SERVERS: z.string().optional(), // JSON array as string

    // Security Headers Configuration
    SECURITY_HSTS_ENABLED: booleanString.default("true"),
    SECURITY_HSTS_MAX_AGE: positiveInteger.default("31536000"), // 1 year
    SECURITY_HSTS_INCLUDE_SUBDOMAINS: booleanString.default("true"),
    SECURITY_HSTS_PRELOAD: booleanString.default("false"),
    SECURITY_CSP_ENABLED: booleanString.default("true"),
    SECURITY_CSP_POLICY: z.string().default("default-src 'self'"),
    SECURITY_REFERRER_POLICY: z
      .enum([
        "no-referrer",
        "no-referrer-when-downgrade",
        "origin",
        "origin-when-cross-origin",
        "same-origin",
        "strict-origin",
        "strict-origin-when-cross-origin",
        "unsafe-url",
      ])
      .default("strict-origin-when-cross-origin"),
    SECURITY_X_FRAME_OPTIONS: z.enum(["DENY", "SAMEORIGIN"]).default("DENY"),
    SECURITY_X_CONTENT_TYPE_OPTIONS: booleanString.default("true"),
    SECURITY_X_XSS_PROTECTION: booleanString.default("true"),

    // Audit Logging Configuration
    AUDIT_ENABLED: booleanString.default("true"),
    AUDIT_LOG_ALL_REQUESTS: booleanString.default("false"),
    AUDIT_LOG_SENSITIVE_DATA: booleanString.default("false"),
    AUDIT_RETENTION_DAYS: positiveInteger.default("90"),
    AUDIT_EXPORT_ENABLED: booleanString.default("false"),
    AUDIT_EXPORT_FORMAT: z.enum(["json", "csv", "xml"]).default("json"),
    AUDIT_ANONYMIZE_PII: booleanString.default("true"),

    // Performance Configuration
    PERFORMANCE_MONITORING_ENABLED: booleanString.default("false"),
    PERFORMANCE_SLOW_QUERY_THRESHOLD: positiveInteger.default("1000"), // ms
    PERFORMANCE_MEMORY_LIMIT: positiveInteger.default("536870912"), // 512MB
    PERFORMANCE_CPU_LIMIT: percentage.default("80"),
    PERFORMANCE_GC_ENABLED: booleanString.default("true"),
    PERFORMANCE_PROFILING_ENABLED: booleanString.default("false"),

    // Backup Configuration
    BACKUP_ENABLED: booleanString.default("false"),
    BACKUP_SCHEDULE: z.string().default("0 2 * * *"), // Daily at 2 AM
    BACKUP_RETENTION_DAYS: positiveInteger.default("30"),
    BACKUP_COMPRESSION: booleanString.default("true"),
    BACKUP_ENCRYPTION: booleanString.default("false"),
    BACKUP_STORAGE_PATH: z.string().default("./backups"),
    BACKUP_S3_BUCKET: z.string().optional(),
    BACKUP_S3_REGION: z.string().optional(),

    // Feature Flags Configuration
    FEATURE_FLAGS_ENABLED: booleanString.default("true"),
    FEATURE_FLAGS_CACHE_TTL: positiveInteger.default("300"), // 5 minutes
    FEATURE_FLAGS_DEFAULT_VALUE: booleanString.default("false"),
    FEATURE_FLAGS_REMOTE_CONFIG: booleanString.default("false"),
    FEATURE_FLAGS_REMOTE_URL: urlString.optional(),

    // Development Configuration
    DEV_MOCK_EXTERNAL_SERVICES: booleanString.default("false"),
    DEV_SEED_DATA: booleanString.default("false"),
    DEV_RESET_DB: booleanString.default("false"),
    DEV_HOT_RELOAD: booleanString.default("true"),
    DEV_DEBUG_SQL: booleanString.default("false"),
    DEV_EXPOSE_INTERNAL_APIS: booleanString.default("false"),
  })
  .refine((data) => {
    // Production-specific validations
    if (data.NODE_ENV === "production") {
      const warnings: string[] = [];
      const errors: string[] = [];

      // Security validations for production
      if (data.JWT_SECRET === "your-super-secret-jwt-key-here") {
        errors.push(
          "JWT_SECRET must be changed from default value in production",
        );
      }

      if (data.COOKIE_SECRET === "cookie-secret-change-in-production-32chars") {
        errors.push(
          "COOKIE_SECRET must be changed from default value in production",
        );
      }

      if (
        data.SESSION_SECRET === "session-secret-change-in-production-32chars"
      ) {
        errors.push(
          "SESSION_SECRET must be changed from default value in production",
        );
      }

      if (!data.DATABASE_SSL) {
        warnings.push("DATABASE_SSL should be enabled in production");
      }

      if (!data.COOKIE_SECURE) {
        warnings.push("COOKIE_SECURE should be enabled in production");
      }

      if (data.CORS_ORIGIN === "*") {
        warnings.push("CORS_ORIGIN should not be wildcard (*) in production");
      }

      if (!data.CACHE_ENABLED) {
        warnings.push(
          "CACHE_ENABLED should be true in production for better performance",
        );
      }

      if (!data.METRICS_ENABLED) {
        warnings.push(
          "METRICS_ENABLED should be true in production for monitoring",
        );
      }

      if (!data.TRACING_ENABLED) {
        warnings.push(
          "TRACING_ENABLED should be true in production for debugging",
        );
      }

      if (data.LOG_LEVEL === "debug") {
        warnings.push("LOG_LEVEL should not be debug in production");
      }

      if (data.API_RATE_LIMIT_MAX > 1000) {
        warnings.push("API_RATE_LIMIT_MAX is very high for production");
      }

      if (errors.length > 0) {
        throw new Error(
          `Production configuration errors:\n${errors.join("\n")}`,
        );
      }

      if (warnings.length > 0) {
        console.warn(
          `Production configuration warnings:\n${warnings.join("\n")}`,
        );
      }
    }

    // Cross-field validations
    if (data.DATABASE_MAX_POOL_SIZE < data.DATABASE_MIN_POOL_SIZE) {
      throw new Error(
        "DATABASE_MAX_POOL_SIZE must be greater than DATABASE_MIN_POOL_SIZE",
      );
    }

    if (data.PASSWORD_MIN_LENGTH > data.PASSWORD_MAX_LENGTH) {
      throw new Error(
        "PASSWORD_MIN_LENGTH must be less than PASSWORD_MAX_LENGTH",
      );
    }

    if (data.CACHE_MAX_SIZE < 100) {
      throw new Error(
        "CACHE_MAX_SIZE should be at least 100 for reasonable performance",
      );
    }

    return true;
  });

// Parse and validate environment variables
let env: z.infer<typeof envSchema>;

try {
  env = envSchema.parse(process.env);
} catch (error) {
  if (error instanceof z.ZodError) {
    const errorMessages = error.errors.map((err) => {
      const path = err.path.join(".");
      return `${path}: ${err.message}`;
    });

    console.error("Environment validation failed:");
    console.error(errorMessages.join("\n"));
    process.exit(1);
  } else {
    console.error("Environment validation failed:", error);
    process.exit(1);
  }
}

// Export the validated environment
export { env };
export type Env = z.infer<typeof envSchema>;

// Export helper functions
export const isDevelopment = () => env.NODE_ENV === "development";
export const isProduction = () => env.NODE_ENV === "production";
export const isTest = () => env.NODE_ENV === "test";
export const isStaging = () => env.NODE_ENV === "staging";

// Export configuration groups for easier access
export const dbConfig = {
  url: env.DATABASE_URL,
  poolSize: env.DATABASE_POOL_SIZE,
  maxPoolSize: env.DATABASE_MAX_POOL_SIZE,
  minPoolSize: env.DATABASE_MIN_POOL_SIZE,
  timeout: env.DATABASE_TIMEOUT,
  idleTimeout: env.DATABASE_IDLE_TIMEOUT,
  ssl: env.DATABASE_SSL,
  sslRejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED,
  debug: env.DATABASE_DEBUG,
  retryAttempts: env.DATABASE_RETRY_ATTEMPTS,
  retryDelay: env.DATABASE_RETRY_DELAY,
  queryTimeout: env.DATABASE_QUERY_TIMEOUT,
  statementTimeout: env.DATABASE_STATEMENT_TIMEOUT,
  lockTimeout: env.DATABASE_LOCK_TIMEOUT,
};

export const cacheConfig = {
  enabled: env.CACHE_ENABLED,
  ttl: env.CACHE_TTL,
  prefix: env.CACHE_PREFIX,
  maxSize: env.CACHE_MAX_SIZE,
  maxMemory: env.CACHE_MAX_MEMORY,
  compression: env.CACHE_COMPRESSION_ENABLED,
  compressionThreshold: env.CACHE_COMPRESSION_THRESHOLD,
  metricsEnabled: env.CACHE_METRICS_ENABLED,
  circuitBreakerEnabled: env.CACHE_CIRCUIT_BREAKER_ENABLED,
  circuitBreakerThreshold: env.CACHE_CIRCUIT_BREAKER_THRESHOLD,
  circuitBreakerTimeout: env.CACHE_CIRCUIT_BREAKER_TIMEOUT,
  warmupEnabled: env.CACHE_WARMUP_ENABLED,
  cleanupInterval: env.CACHE_CLEANUP_INTERVAL,
  lruEnabled: env.CACHE_LRU_ENABLED,
};

export const redisConfig = {
  url: env.REDIS_URL,
  password: env.REDIS_PASSWORD,
  db: env.REDIS_DB,
  timeout: env.REDIS_TIMEOUT,
  connectTimeout: env.REDIS_CONNECT_TIMEOUT,
  commandTimeout: env.REDIS_COMMAND_TIMEOUT,
  retryAttempts: env.REDIS_RETRY_ATTEMPTS,
  retryDelay: env.REDIS_RETRY_DELAY,
  maxRetryDelay: env.REDIS_MAX_RETRY_DELAY,
  keepAlive: env.REDIS_KEEP_ALIVE,
  family: parseInt(env.REDIS_FAMILY),
  lazyConnect: env.REDIS_LAZY_CONNECT,
  maxReconnectAttempts: env.REDIS_MAX_RECONNECT_ATTEMPTS,
};

export const jwtConfig = {
  secret: env.JWT_SECRET,
  expiresIn: env.JWT_EXPIRES_IN,
  refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  issuer: env.JWT_ISSUER,
  audience: env.JWT_AUDIENCE,
  algorithm: env.JWT_ALGORITHM,
  clockTolerance: env.JWT_CLOCK_TOLERANCE,
  maxAge: env.JWT_MAX_AGE,
  notBeforeTolerance: env.JWT_NOT_BEFORE_TOLERANCE,
};

export const securityConfig = {
  hstsEnabled: env.SECURITY_HSTS_ENABLED,
  hstsMaxAge: env.SECURITY_HSTS_MAX_AGE,
  hstsIncludeSubdomains: env.SECURITY_HSTS_INCLUDE_SUBDOMAINS,
  hstsPreload: env.SECURITY_HSTS_PRELOAD,
  cspEnabled: env.SECURITY_CSP_ENABLED,
  cspPolicy: env.SECURITY_CSP_POLICY,
  referrerPolicy: env.SECURITY_REFERRER_POLICY,
  xFrameOptions: env.SECURITY_X_FRAME_OPTIONS,
  xContentTypeOptions: env.SECURITY_X_CONTENT_TYPE_OPTIONS,
  xXssProtection: env.SECURITY_X_XSS_PROTECTION,
};
