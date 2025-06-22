import { Hono } from 'hono';
import { jobController } from '../controllers/job.controller';
import { authMiddleware } from '../middlewares/auth';
import { permissionMiddleware, anyPermissionMiddleware } from '../middlewares/permission';

// Create router
const jobRouter = new Hono();

// Apply auth middleware to all routes
jobRouter.use('*', authMiddleware);

// Queue management routes (admin only)
jobRouter.get(
  '/', 
  anyPermissionMiddleware(['admin.jobs.view']), 
  jobController.getQueues.bind(jobController)
);

jobRouter.get(
  '/:queueName', 
  anyPermissionMiddleware(['admin.jobs.view']), 
  jobController.getQueueDetails.bind(jobController)
);

jobRouter.get(
  '/:queueName/jobs/:status', 
  anyPermissionMiddleware(['admin.jobs.view']), 
  jobController.getJobsByStatus.bind(jobController)
);

jobRouter.get(
  '/:queueName/jobs/:jobId/details', 
  anyPermissionMiddleware(['admin.jobs.view']), 
  jobController.getJobDetails.bind(jobController)
);

jobRouter.post(
  '/:queueName/jobs/:jobId/retry', 
  anyPermissionMiddleware(['admin.jobs.manage']), 
  jobController.retryJob.bind(jobController)
);

jobRouter.delete(
  '/:queueName/jobs/:jobId', 
  anyPermissionMiddleware(['admin.jobs.manage']), 
  jobController.deleteJob.bind(jobController)
);

export default jobRouter; 