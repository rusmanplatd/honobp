# Changelog

## [0.2.0] - 2023-11-15

### Changed
- Migrated from raw SQL to Drizzle ORM for all database operations
- Converted ID fields from number to string (char(26)) types using ULID
- Updated all service files to work with the new schema
- Improved error handling and logging throughout the codebase

### Added
- New scripts for managing database schema:
  - `db:generate-migration` - Generate a new Drizzle migration
  - `db:migrate` - Apply all pending Drizzle migrations
  - `db:update-schema` - Update the schema definitions
  - `db:verify-schema` - Verify the schema is working correctly
  - `db:backup` - Create a backup of the database
  - `db:restore` - Restore the database from a backup
  - `db:analyze` - Analyze database performance and suggest optimizations
  - `db:maintenance` - Perform database maintenance tasks (vacuum, analyze, reindex)
- Documentation for working with the new Drizzle schema (DRIZZLE-MIGRATION.md)
- Type definitions for notification channels and types
- Batch processing for large dataset operations

### Fixed
- Fixed MFA verification code schema to use varchar instead of text for method field
- Fixed notification service to properly handle batch inserts
- Fixed webauthn service to work with string IDs
- Improved error handling in all database operations

## [0.1.0] - 2023-10-01

### Added
- Initial release of Hono Backend Project
- Basic authentication and authorization
- User management
- Multi-tenancy support
- Notification system
- File upload and management
- WebAuthn support
- Web Push notifications
- Job scheduling
- Observability with Prometheus, Grafana, and OpenTelemetry 