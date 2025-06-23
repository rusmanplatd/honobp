# File Storage System

The file storage system provides a secure and efficient way to store and manage files in your application. It leverages Bun's native file system capabilities and integrates with the existing authentication, authorization, and caching systems.

## Features

- **Secure file uploads and downloads**: Files are stored securely with metadata and access control.
- **Content-based deduplication**: Files with identical content are stored only once to save space.
- **Tenant and user isolation**: Files are associated with tenants and users for proper isolation.
- **Tag-based organization**: Files can be tagged for easy organization and searching.
- **Metadata storage**: Store and retrieve file metadata with cache integration.
- **MIME type detection and validation**: Automatically detect and validate file types.
- **File size validation**: Enforce maximum file size limits.
- **Permission-based access control**: Control access to files using the permission system.
- **Multiple storage backends**: Support for local file system and S3-compatible storage.
- **Presigned URLs**: Generate temporary URLs for direct access to files in S3 storage.
- **RESTful API**: Simple API for file operations.

## Configuration

File storage configuration is managed through environment variables:

```
# File Storage
FILE_STORAGE_PATH=./uploads
FILE_MAX_SIZE=10485760
FILE_ALLOWED_TYPES=*
FILE_DEDUPLICATE=true
FILE_STORAGE_TYPE=local
```

For S3 storage:

```
FILE_STORAGE_TYPE=s3
FILE_S3_BUCKET=your-bucket
FILE_S3_REGION=us-east-1
FILE_S3_ACCESS_KEY=your-access-key
FILE_S3_SECRET_KEY=your-secret-key
FILE_S3_ENDPOINT=https://s3.amazonaws.com
```

The S3 endpoint can be customized for compatibility with S3-compatible services like MinIO, DigitalOcean Spaces, etc.

## API Endpoints

### Upload a File

```
POST /api/files
```

**Request**:
- Content-Type: multipart/form-data
- Body:
  - file: The file to upload
  - options: JSON string with upload options

**Options**:
- `tags`: Array of tags to associate with the file
- `metadata`: Object with custom metadata
- `ttl`: Time-to-live in seconds
- `deduplicateByHash`: Whether to deduplicate by content hash
- `maxSizeBytes`: Maximum file size in bytes
- `validateMimeType`: Array of allowed MIME types

**Response**:
```json
{
  "success": true,
  "file": {
    "id": "abc123",
    "originalName": "example.jpg",
    "mimeType": "image/jpeg",
    "size": 12345,
    "hash": "sha256-hash",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "tenantId": "tenant-id",
    "userId": "user-id",
    "tags": ["profile", "avatar"],
    "metadata": {
      "description": "User profile picture"
    }
  }
}
```

### Get a File

```
GET /api/files/:id
```

**Query Parameters**:
- `inline`: If "true", the file will be displayed inline rather than downloaded

**Response**:
- The file content with appropriate Content-Type and Content-Disposition headers

### Get File Metadata

```
GET /api/files/:id/metadata
```

**Response**:
```json
{
  "success": true,
  "metadata": {
    "id": "abc123",
    "originalName": "example.jpg",
    "mimeType": "image/jpeg",
    "size": 12345,
    "hash": "sha256-hash",
    "createdAt": "2023-01-01T00:00:00.000Z",
    "tenantId": "tenant-id",
    "userId": "user-id",
    "tags": ["profile", "avatar"],
    "metadata": {
      "description": "User profile picture"
    },
    "storageType": "s3"
  }
}
```

### Get Presigned URL (S3 only)

```
POST /api/files/:id/presigned-url
```

**Request**:
```json
{
  "expiresIn": 3600
}
```

**Response**:
```json
{
  "success": true,
  "url": "https://your-bucket.s3.amazonaws.com/abc123?AWSAccessKeyId=...",
  "expiresIn": 3600
}
```

### Delete a File

```
DELETE /api/files/:id
```

**Response**:
```json
{
  "success": true
}
```

### Search Files by Tags

```
POST /api/files/search/tags
```

**Request**:
```json
{
  "tags": ["profile", "avatar"]
}
```

**Response**:
```json
{
  "success": true,
  "files": [
    {
      "id": "abc123",
      "originalName": "example.jpg",
      "mimeType": "image/jpeg",
      "size": 12345,
      "hash": "sha256-hash",
      "createdAt": "2023-01-01T00:00:00.000Z",
      "tenantId": "tenant-id",
      "userId": "user-id",
      "tags": ["profile", "avatar"],
      "metadata": {
        "description": "User profile picture"
      }
    }
  ]
}
```

## Usage Example

```typescript
import { fileService } from '../services/file.service';

// Upload a file
const metadata = await fileService.uploadFile(
  file,
  'example.jpg',
  {
    tags: ['profile', 'avatar'],
    metadata: { description: 'User profile picture' },
    deduplicateByHash: true,
    maxSizeBytes: 1024 * 1024 // 1MB
  }
);

// Get a file
const file = await fileService.getFile('abc123');

// Generate a presigned URL (S3 only)
const url = await fileService.getPresignedUrl('abc123', 3600); // Expires in 1 hour

// Delete a file
await fileService.deleteFile('abc123');

// Find files by tags
const files = await fileService.findFilesByTags(['profile', 'avatar']);
```

## Demo

A demo page is available at `/file-upload-demo` to test the file storage system.

## Future Improvements

- ~~Implement S3 storage support~~ ✅
- Add file versioning
- Implement file streaming for large files
- Add image processing capabilities
- Implement file sharing with expiring links
- Add virus scanning integration 