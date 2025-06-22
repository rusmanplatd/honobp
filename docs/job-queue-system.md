# Job Queue System

The job queue system provides a robust way to handle background processing tasks in the application. It leverages Redis for persistence and offers features like job prioritization, retries, and delayed execution.

## Architecture

The job queue system consists of the following components:

1. **Queue Manager**: Central registry for all queues
2. **Queue**: Individual queues for different types of jobs
3. **Job Service**: Service layer for interacting with queues
4. **Job Controller**: API endpoints for managing jobs
5. **Job Dashboard**: Web UI for monitoring and managing jobs

## Features

- **Persistent Jobs**: All jobs are stored in Redis for durability
- **Job Priorities**: Support for different priority levels (LOW, NORMAL, HIGH, CRITICAL)
- **Delayed Jobs**: Schedule jobs to run at a later time
- **Automatic Retries**: Failed jobs are automatically retried with exponential backoff
- **Job Monitoring**: Dashboard to monitor job status and performance
- **Job Management**: API endpoints to manage jobs (retry, delete, etc.)

## Usage

### Creating a Job

```typescript
import { jobService } from '../services/job.service';
import { JobPriority } from '../utils/queue';

// Create a job
await jobService.createJob(
  'email', // queue name
  'send',  // job name
  {
    to: 'user@example.com',
    subject: 'Welcome!',
    body: 'Welcome to our application!'
  },
  {
    priority: JobPriority.HIGH,
    delay: 5000, // 5 seconds
    maxAttempts: 3
  }
);
```

### Processing Jobs

```typescript
import { jobService } from '../services/job.service';

// Register a job processor
jobService.registerJobProcessor('email', 'send', async (data) => {
  // Process the job
  await sendEmail(data.to, data.subject, data.body);
  return true;
});
```

### Job Dashboard

A web-based dashboard is available at `/jobs-dashboard` for monitoring and managing jobs. The dashboard provides:

- Overview of all queues and their stats
- Detailed view of jobs by status (pending, active, completed, failed, delayed)
- Ability to retry failed jobs
- Ability to delete jobs
- Job details inspection

## API Endpoints

The following API endpoints are available for managing jobs:

- `GET /api/jobs`: Get all queues
- `GET /api/jobs/:queueName`: Get queue details
- `GET /api/jobs/:queueName/jobs/:status`: Get jobs by status
- `GET /api/jobs/:queueName/jobs/:jobId/details`: Get job details
- `POST /api/jobs/:queueName/jobs/:jobId/retry`: Retry a failed job
- `DELETE /api/jobs/:queueName/jobs/:jobId`: Delete a job

## Configuration

The job queue system uses Redis for persistence. Make sure Redis is properly configured in your environment variables:

```
REDIS_URL=redis://localhost:6379
```

## Example Jobs

The system comes with example job implementations:

1. **Email Job**: Demonstrates sending emails asynchronously
2. **Data Processing Job**: Demonstrates processing data in the background

These examples can be found in `src/jobs/example-job.ts`.

## Integration with Existing Job Scheduler

The job queue system integrates with the existing job scheduler, which is used for recurring tasks. The job scheduler continues to handle scheduled tasks, while the queue system handles asynchronous background jobs.

## Best Practices

1. **Use Appropriate Queue Names**: Organize jobs into logical queues (e.g., 'email', 'data-processing', etc.)
2. **Set Proper Priorities**: Use priorities appropriately to ensure critical jobs are processed first
3. **Handle Errors**: Ensure job processors handle errors properly to trigger the retry mechanism
4. **Monitor Job Performance**: Use the dashboard to monitor job performance and identify bottlenecks
5. **Clean Up Old Jobs**: Completed jobs are automatically removed after 24 hours, but consider implementing additional cleanup for specific use cases 