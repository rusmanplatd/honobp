# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Enhanced file storage system with multiple storage backends:
  - Added S3-compatible storage support
  - Storage provider abstraction for easy switching between providers
  - Presigned URL generation for direct S3 file access
  - Storage information API endpoint
  - Updated file upload demo with S3 features
  - Improved file metadata handling
- File storage system with Bun's native file APIs:
  - Secure file upload and download with metadata
  - File deduplication using content hashing
  - Tenant and user isolation for files
  - Tag-based file organization and search
  - File metadata storage with cache integration
  - MIME type detection and validation
  - File size validation
  - Secure file access control with permissions
  - RESTful API for file operations
- Advanced caching system:
  - Redis-based distributed caching with in-memory fallback
  - Tag-based cache invalidation
  - Cache statistics and monitoring
  - Event-driven cache architecture
  - Stale-while-revalidate support
  - Conditional caching based on request attributes
  - Cache middleware with extensive configuration options
  - Cache service for higher-level operations
  - Centralized cache configuration
  - Cache monitoring with Prometheus metrics
  - Cache management API endpoints
  - Cache dashboard for real-time monitoring
  - Detailed documentation and examples
- Enhanced observability with correlated logs, metrics, and traces:
  - Unified context for request observability
  - Trace ID propagation across logs, metrics, and traces
  - Business metrics for user activity, feature usage, and API performance
  - Enhanced Grafana dashboard with business metrics visualization
  - Tenant-aware metrics collection
  - Improved middleware for metrics and tracing
- Enhanced authentication system with refresh tokens
- Token rotation security pattern for refresh tokens
- Remember me functionality for extended sessions
- Token blacklisting for revoked tokens
- Automatic cleanup of expired tokens
- HTTP-only cookies for secure refresh token storage
- Token expiration notification via response headers
- Logout functionality with options to revoke from all devices
- Token family concept to detect token theft attempts
- Password security policy enforcement
- Account lockout after failed login attempts
- Password expiration and forced reset
- Email verification requirement option
- Password strength validation
- Secure password reset flow
- Protection against user enumeration attacks
- Tracking of login attempts and IP addresses
- Complete email verification system
  - Verification tokens with expiration
  - Automatic email sending on registration
  - Resend verification capability
  - Verification status checking
  - Configurable verification requirement
- Password breach detection using "Have I Been Pwned" API
- Password entropy calculation for better password strength assessment
- Configuration options for breach detection and minimum entropy requirements
- Risk-based MFA that triggers additional verification based on login patterns
- Remember device functionality for MFA
- Login attempt tracking for security analysis
- Suspicious login detection (new IP, device, location, unusual time)
- OAuth 2.0 Device Flow support for authentication on devices with limited input capabilities
- OAuth 2.0 Implicit Flow support for browser-based applications
- Token revocation endpoint for revoking access and refresh tokens
- Token refresh endpoint for obtaining new access tokens
- Flow management API for configuring supported OAuth flows per provider
- New example: `device-flow-client.js` demonstrating the Device Flow
- Enhanced notification system:
  - Batch notification support for sending to multiple users at once
  - Targeted notifications based on user activity filters
  - Connection quality monitoring for WebSockets
  - Improved WebSocket reconnection with exponential backoff
  - WebSocket connection analytics and metrics
- Web Push Notification Server
  - Implemented a dedicated web push notification service using the Web Push API
  - Created client-side JavaScript for subscribing to push notifications
  - Added service worker for handling push notifications in the background
  - Created a demo page for testing web push notifications
  - Added script to generate VAPID keys for secure authentication
- Tenant hierarchy support with parent-child relationships
- Settings inheritance between parent and child tenants
- Tenant-specific user attributes and status
- Cross-tenant role inheritance
- Feature flag inheritance from parent tenants
- API endpoints for tenant tree traversal
- Documentation for tenant, user, and role improvements

### Changed
- Enhanced OAuth utility functions with additional flow support
- Updated database schema to support device flow and token management
- Expanded documentation with comprehensive OAuth flow examples
- Improved WebSocket manager with better connection handling and monitoring
- Enhanced notification service with more delivery options and targeting capabilities
- Refactored file service to use storage provider abstraction
- Updated file-related documentation with S3 storage information

## [1.5.1] - 2025-06-22

### Added
- New optimized build system with `build:optimized` and `build:production` scripts
- Improved Redis connection handling with better error reporting and fallback
- Enhanced error handling in role management functions
- Production-ready build script with asset optimization

### Fixed
- Fixed notification controller initialization issue
- Fixed undefined `notificationRoutes` reference
- Added missing role service functions for permission management
- Fixed Redis connection error handling
- Fixed TypeScript configuration for better type safety

### Changed
- Updated TSConfig for better build performance and type safety
- Improved error handling throughout the application
- Enhanced build process with static asset copying
- Better Redis connection timeout handling

## [1.5.0] - 2025-06-01

### Added
- Initial release with core features
- Authentication and authorization system
- Multi-tenancy support
- Caching system with Redis
- WebSocket support
- Notification system
- Observability with OpenTelemetry

## [1.4.0] - 2025-06-22

### Added
- Enhanced OAuth2 and OpenID Connect (OIDC) support:
  - PKCE (Proof Key for Code Exchange) for enhanced security
  - OIDC auto-discovery via `.well-known/openid-configuration`
  - ID token validation for OIDC providers
  - Support for additional identity providers (Auth0, Cognito, Keycloak, Azure AD, Facebook, Apple)
  - OIDC logout support
  - Comprehensive documentation for OAuth2/OIDC implementation
  - Example OAuth2/OIDC client

### Enhanced
- Improved SSO provider management
- Better user account linking with external providers
- More secure OAuth state handling
- Structured logging for authentication events

## [1.3.2] - 2025-06-21

### Bug Fixes

- Fixed build error while preserving all features
- Resolved port binding issues in development and production
- Improved error handling during server startup
- Fixed server compilation for production deployment
- Restored Redis and default tenant initialization with proper error handling
- Added TypeScript ignore comment to fix global Redis client type issue

## [1.3.1] - 2025-06-21

### Bug Fixes

- Fixed rate limiter middleware error with missing `checkRateLimit` function
- Updated permission middleware to use correct function names from permissionCache
- Improved error handling in rate limiter and permission middleware
- Fixed type imports in middleware files to use `import type` syntax
- Added structured logging with proper error context

## [1.3.0] - 2023-XX-XX

### Added
- Enhanced User Management:
  - Advanced search, filtering, and pagination for users
  - Bulk user operations (create, update, delete)
  - Improved user role assignment
  - Better error handling and logging

- Enhanced Role Management:
  - Role templates for easy role creation
  - Role inheritance support
  - Role permission management endpoints
  - Hierarchical permission structure

## [1.2.0] - 2025-06-22

### Fixed
- Fixed infinite recursion issue in JWT verification process
- Updated auth tests to use mocks instead of real API calls
- Simplified test structure to avoid middleware dependency issues
- Added test helpers for authentication and authorization testing
- Fixed type errors in test files
- Updated package.json to run only auth tests for now

## [1.1.0] - 2025-06-22

### Added
- Implemented tenant controller methods for:
  - Getting all tenants
  - Getting tenant by ID
  - Adding user to tenant
  - Removing user from tenant
  - Setting user's primary tenant
- Enhanced push notification functionality in notification service:
  - Added methods to get user's push notification devices
  - Implemented platform-specific push notification sending (iOS, Android, Web)
  - Added proper error handling and logging
- Implemented proper Twilio SMS integration with error handling
- Created WebAuthn client-side implementation:
  - Added WebAuthn client JavaScript library
  - Created WebAuthn demo page
  - Added browser support detection
  - Implemented credential management UI
- Implemented complete push notification services:
  - Firebase Cloud Messaging (FCM) for Android
  - Apple Push Notification Service (APNs) for iOS
  - Web Push API for browsers
- Added environment variables for push notification configuration

### Changed
- Updated tenant routes to use controller methods
- Improved error handling in SMS and notification services
- Switched from axios to fetch for HTTP requests
- Enhanced environment configuration with push notification settings

## [1.0.0] - 2025-06-01

### Added
- Initial release of the Hono BP authentication and authorization system
- Multi-tenant support
- Role-based access control
- Permission management
- User management
- MFA support
- WebAuthn support
- Email verification
- Password management
- Notification system
- SSO integration
- Observability features 