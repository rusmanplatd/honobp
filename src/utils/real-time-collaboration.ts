/**
 * Real-time Collaboration System
 * 
 * Enables live document editing, presence awareness, conflict resolution,
 * and collaborative features using WebSocket connections and operational transforms.
 */

import { logger } from './observability';
import { getCache } from './cache';
import { websocketScalingManager } from './websocket-scaling-manager';

export enum CollaborationEventType {
  USER_JOINED = 'user_joined',
  USER_LEFT = 'user_left',
  CURSOR_MOVED = 'cursor_moved',
  SELECTION_CHANGED = 'selection_changed',
  CONTENT_CHANGED = 'content_changed',
  COMMENT_ADDED = 'comment_added',
  COMMENT_RESOLVED = 'comment_resolved',
  DOCUMENT_LOCKED = 'document_locked',
  DOCUMENT_UNLOCKED = 'document_unlocked',
  PERMISSION_CHANGED = 'permission_changed',
  TYPING_STARTED = 'typing_started',
  TYPING_STOPPED = 'typing_stopped'
}

export enum OperationType {
  INSERT = 'insert',
  DELETE = 'delete',
  REPLACE = 'replace',
  FORMAT = 'format',
  MOVE = 'move',
  ATTRIBUTE = 'attribute'
}

export enum ConflictResolution {
  LAST_WRITER_WINS = 'last_writer_wins',
  FIRST_WRITER_WINS = 'first_writer_wins',
  MERGE = 'merge',
  MANUAL = 'manual'
}

export enum DocumentStatus {
  ACTIVE = 'active',
  LOCKED = 'locked',
  ARCHIVED = 'archived',
  DELETED = 'deleted'
}

export enum UserRole {
  OWNER = 'owner',
  EDITOR = 'editor',
  COMMENTER = 'commenter',
  VIEWER = 'viewer'
}

interface CollaborativeDocument {
  id: string;
  tenantId: string;
  title: string;
  content: any; // Document content (could be JSON, text, etc.)
  version: number;
  status: DocumentStatus;
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  lastModifiedBy: string;
  permissions: DocumentPermissions;
  metadata: {
    type: string; // 'text', 'json', 'markdown', etc.
    size: number;
    checksum: string;
    tags: string[];
  };
  collaboration: {
    enabled: boolean;
    maxConcurrentUsers: number;
    conflictResolution: ConflictResolution;
    autoSave: boolean;
    autoSaveInterval: number; // seconds
  };
}

interface DocumentPermissions {
  [userId: string]: {
    role: UserRole;
    grantedAt: Date;
    grantedBy: string;
    expiresAt?: Date;
  };
}

interface Operation {
  id: string;
  documentId: string;
  userId: string;
  type: OperationType;
  position: number;
  length?: number;
  content?: any;
  attributes?: Record<string, any>;
  timestamp: Date;
  version: number;
  dependencies: string[]; // Operation IDs this depends on
}

interface TransformedOperation {
  original: Operation;
  transformed: Operation;
  conflicts: Conflict[];
}

interface Conflict {
  id: string;
  documentId: string;
  operations: Operation[];
  type: 'concurrent_edit' | 'permission_conflict' | 'version_mismatch';
  severity: 'low' | 'medium' | 'high' | 'critical';
  detectedAt: Date;
  resolution?: {
    strategy: ConflictResolution;
    resolvedAt: Date;
    resolvedBy: string;
    result: Operation;
  };
}

interface UserPresence {
  userId: string;
  userName: string;
  documentId: string;
  cursor: {
    position: number;
    selection?: { start: number; end: number };
  };
  status: 'active' | 'idle' | 'away';
  lastSeen: Date;
  permissions: UserRole;
  metadata: {
    color: string; // For cursor/selection highlighting
    avatar?: string;
    sessionId: string;
  };
}

interface Comment {
  id: string;
  documentId: string;
  userId: string;
  userName: string;
  content: string;
  position: {
    start: number;
    end: number;
  };
  thread: Comment[];
  status: 'open' | 'resolved' | 'deleted';
  createdAt: Date;
  updatedAt: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
  metadata: {
    mentions: string[];
    attachments: string[];
    reactions: Record<string, string[]>; // emoji -> userIds
  };
}

interface CollaborationSession {
  id: string;
  documentId: string;
  users: Map<string, UserPresence>;
  operations: Operation[];
  conflicts: Conflict[];
  startedAt: Date;
  lastActivity: Date;
  metadata: {
    totalOperations: number;
    conflictsResolved: number;
    averageResponseTime: number;
  };
}

export class RealTimeCollaborationSystem {
  private cache = getCache();
  private documents: Map<string, CollaborativeDocument> = new Map();
  private sessions: Map<string, CollaborationSession> = new Map();
  private userPresence: Map<string, UserPresence> = new Map();
  private comments: Map<string, Comment> = new Map();
  private operationQueue: Map<string, Operation[]> = new Map(); // documentId -> operations
  private conflictResolver: ConflictResolver;

  constructor() {
    this.conflictResolver = new ConflictResolver();
    this.startOperationProcessor();
    this.startPresenceCleanup();
    this.startAutoSave();
    
    logger.info('Real-time collaboration system initialized');
  }

  /**
   * Create a new collaborative document
   */
  async createDocument(request: {
    tenantId: string;
    title: string;
    content: any;
    type: string;
    userId: string;
    permissions?: DocumentPermissions;
    collaboration?: Partial<CollaborativeDocument['collaboration']>;
  }): Promise<string> {
    const documentId = `doc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const document: CollaborativeDocument = {
      id: documentId,
      tenantId: request.tenantId,
      title: request.title,
      content: request.content,
      version: 1,
      status: DocumentStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: request.userId,
      lastModifiedBy: request.userId,
      permissions: request.permissions || {
        [request.userId]: {
          role: UserRole.OWNER,
          grantedAt: new Date(),
          grantedBy: request.userId
        }
      },
      metadata: {
        type: request.type,
        size: JSON.stringify(request.content).length,
        checksum: this.calculateChecksum(request.content),
        tags: []
      },
      collaboration: {
        enabled: true,
        maxConcurrentUsers: 50,
        conflictResolution: ConflictResolution.LAST_WRITER_WINS,
        autoSave: true,
        autoSaveInterval: 30,
        ...request.collaboration
      }
    };

    this.documents.set(documentId, document);
    
    // Cache document
    await this.cache.set(`document:${documentId}`, document, 3600);

    // Create initial session
    const session: CollaborationSession = {
      id: `session_${Date.now()}`,
      documentId,
      users: new Map(),
      operations: [],
      conflicts: [],
      startedAt: new Date(),
      lastActivity: new Date(),
      metadata: {
        totalOperations: 0,
        conflictsResolved: 0,
        averageResponseTime: 0
      }
    };

    this.sessions.set(documentId, session);

    logger.info('Collaborative document created', {
      documentId,
      tenantId: request.tenantId,
      title: request.title,
      type: request.type,
      userId: request.userId
    });

    return documentId;
  }

  /**
   * Join a collaborative session
   */
  async joinSession(request: {
    documentId: string;
    userId: string;
    userName: string;
    sessionId: string;
  }): Promise<{
    success: boolean;
    document?: CollaborativeDocument;
    presence: UserPresence[];
    comments: Comment[];
    error?: string;
  }> {
    const document = this.documents.get(request.documentId);
    if (!document) {
      return { success: false, error: 'Document not found', presence: [], comments: [] };
    }

    // Check permissions
    const userPermission = document.permissions[request.userId];
    if (!userPermission) {
      return { success: false, error: 'Access denied', presence: [], comments: [] };
    }

    // Check concurrent user limit
    const session = this.sessions.get(request.documentId);
    if (session && session.users.size >= document.collaboration.maxConcurrentUsers) {
      return { success: false, error: 'Maximum concurrent users reached', presence: [], comments: [] };
    }

    // Create user presence
    const presence: UserPresence = {
      userId: request.userId,
      userName: request.userName,
      documentId: request.documentId,
      cursor: { position: 0 },
      status: 'active',
      lastSeen: new Date(),
      permissions: userPermission.role,
      metadata: {
        color: this.generateUserColor(request.userId),
        sessionId: request.sessionId
      }
    };

    // Add to session
    if (session) {
      session.users.set(request.userId, presence);
      session.lastActivity = new Date();
    }

    this.userPresence.set(`${request.documentId}:${request.userId}`, presence);

    // Get document comments
    const documentComments = Array.from(this.comments.values())
      .filter(c => c.documentId === request.documentId && c.status !== 'deleted');

    // Broadcast user joined event
    await this.broadcastEvent(request.documentId, {
      type: CollaborationEventType.USER_JOINED,
      userId: request.userId,
      userName: request.userName,
      presence,
      timestamp: new Date()
    });

    logger.info('User joined collaboration session', {
      documentId: request.documentId,
      userId: request.userId,
      sessionId: request.sessionId,
      activeUsers: session?.users.size || 0
    });

    return {
      success: true,
      document,
      presence: Array.from(session?.users.values() || []),
      comments: documentComments
    };
  }

  /**
   * Leave a collaborative session
   */
  async leaveSession(documentId: string, userId: string): Promise<void> {
    const session = this.sessions.get(documentId);
    if (session) {
      session.users.delete(userId);
      session.lastActivity = new Date();
    }

    this.userPresence.delete(`${documentId}:${userId}`);

    // Broadcast user left event
    await this.broadcastEvent(documentId, {
      type: CollaborationEventType.USER_LEFT,
      userId,
      timestamp: new Date()
    });

    logger.info('User left collaboration session', {
      documentId,
      userId,
      remainingUsers: session?.users.size || 0
    });
  }

  /**
   * Apply an operation to a document
   */
  async applyOperation(operation: Operation): Promise<{
    success: boolean;
    transformedOperation?: Operation;
    conflicts?: Conflict[];
    newVersion: number;
    error?: string;
  }> {
    const document = this.documents.get(operation.documentId);
    if (!document) {
      return { success: false, error: 'Document not found', newVersion: 0 };
    }

    // Check permissions
    const userPermission = document.permissions[operation.userId];
    if (!userPermission || !this.canEdit(userPermission.role)) {
      return { success: false, error: 'Insufficient permissions', newVersion: document.version };
    }

    // Add to operation queue for processing
    if (!this.operationQueue.has(operation.documentId)) {
      this.operationQueue.set(operation.documentId, []);
    }
    this.operationQueue.get(operation.documentId)!.push(operation);

    // Process immediately for real-time feedback
    const result = await this.processOperation(operation);

    // Update session
    const session = this.sessions.get(operation.documentId);
    if (session) {
      session.operations.push(operation);
      session.lastActivity = new Date();
      session.metadata.totalOperations++;
    }

    // Broadcast operation to other users
    await this.broadcastEvent(operation.documentId, {
      type: CollaborationEventType.CONTENT_CHANGED,
      operation: result.transformedOperation || operation,
      userId: operation.userId,
      timestamp: new Date()
    });

    logger.debug('Operation applied', {
      documentId: operation.documentId,
      operationId: operation.id,
      type: operation.type,
      userId: operation.userId,
      version: result.newVersion,
      conflicts: result.conflicts?.length || 0
    });

    return result;
  }

  /**
   * Update user presence (cursor, selection, typing status)
   */
  async updatePresence(request: {
    documentId: string;
    userId: string;
    cursor?: { position: number; selection?: { start: number; end: number } };
    status?: 'active' | 'idle' | 'away';
    typing?: boolean;
  }): Promise<void> {
    const presenceKey = `${request.documentId}:${request.userId}`;
    const presence = this.userPresence.get(presenceKey);
    
    if (!presence) return;

    // Update presence data
    if (request.cursor) {
      presence.cursor = request.cursor;
    }
    if (request.status) {
      presence.status = request.status;
    }
    presence.lastSeen = new Date();

    this.userPresence.set(presenceKey, presence);

    // Broadcast presence update
    const eventType = request.cursor 
      ? CollaborationEventType.CURSOR_MOVED 
      : request.typing 
        ? CollaborationEventType.TYPING_STARTED 
        : CollaborationEventType.SELECTION_CHANGED;

    await this.broadcastEvent(request.documentId, {
      type: eventType,
      userId: request.userId,
      presence,
      timestamp: new Date()
    });
  }

  /**
   * Add a comment to a document
   */
  async addComment(request: {
    documentId: string;
    userId: string;
    userName: string;
    content: string;
    position: { start: number; end: number };
    parentId?: string; // For threaded comments
  }): Promise<string> {
    const commentId = `comment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const comment: Comment = {
      id: commentId,
      documentId: request.documentId,
      userId: request.userId,
      userName: request.userName,
      content: request.content,
      position: request.position,
      thread: [],
      status: 'open',
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {
        mentions: this.extractMentions(request.content),
        attachments: [],
        reactions: {}
      }
    };

    // Handle threaded comments
    if (request.parentId) {
      const parentComment = this.comments.get(request.parentId);
      if (parentComment) {
        parentComment.thread.push(comment);
        parentComment.updatedAt = new Date();
      }
    }

    this.comments.set(commentId, comment);

    // Broadcast comment added event
    await this.broadcastEvent(request.documentId, {
      type: CollaborationEventType.COMMENT_ADDED,
      comment,
      userId: request.userId,
      timestamp: new Date()
    });

    logger.info('Comment added', {
      documentId: request.documentId,
      commentId,
      userId: request.userId,
      parentId: request.parentId
    });

    return commentId;
  }

  /**
   * Resolve a comment
   */
  async resolveComment(commentId: string, userId: string): Promise<void> {
    const comment = this.comments.get(commentId);
    if (!comment) return;

    comment.status = 'resolved';
    comment.resolvedAt = new Date();
    comment.resolvedBy = userId;

    // Broadcast comment resolved event
    await this.broadcastEvent(comment.documentId, {
      type: CollaborationEventType.COMMENT_RESOLVED,
      commentId,
      userId,
      timestamp: new Date()
    });

    logger.info('Comment resolved', {
      documentId: comment.documentId,
      commentId,
      resolvedBy: userId
    });
  }

  /**
   * Get document collaboration statistics
   */
  async getCollaborationStats(documentId: string): Promise<{
    activeUsers: number;
    totalOperations: number;
    conflictsResolved: number;
    averageResponseTime: number;
    comments: {
      total: number;
      open: number;
      resolved: number;
    };
    activity: Array<{
      timestamp: Date;
      type: string;
      userId: string;
      details: any;
    }>;
  }> {
    const session = this.sessions.get(documentId);
    const documentComments = Array.from(this.comments.values())
      .filter(c => c.documentId === documentId);

    return {
      activeUsers: session?.users.size || 0,
      totalOperations: session?.metadata.totalOperations || 0,
      conflictsResolved: session?.metadata.conflictsResolved || 0,
      averageResponseTime: session?.metadata.averageResponseTime || 0,
      comments: {
        total: documentComments.length,
        open: documentComments.filter(c => c.status === 'open').length,
        resolved: documentComments.filter(c => c.status === 'resolved').length
      },
      activity: this.getRecentActivity(documentId)
    };
  }

  /**
   * Get document version history
   */
  async getVersionHistory(documentId: string): Promise<Array<{
    version: number;
    timestamp: Date;
    userId: string;
    operations: Operation[];
    summary: string;
  }>> {
    const session = this.sessions.get(documentId);
    if (!session) return [];

    // Group operations by version
    const versionMap = new Map<number, Operation[]>();
    
    for (const operation of session.operations) {
      if (!versionMap.has(operation.version)) {
        versionMap.set(operation.version, []);
      }
      versionMap.get(operation.version)!.push(operation);
    }

    const history = [];
    for (const [version, operations] of versionMap) {
      const firstOp = operations[0];
      history.push({
        version,
        timestamp: firstOp.timestamp,
        userId: firstOp.userId,
        operations,
        summary: this.generateVersionSummary(operations)
      });
    }

    return history.sort((a, b) => b.version - a.version);
  }

  /**
   * Private helper methods
   */
  private async processOperation(operation: Operation): Promise<{
    success: boolean;
    transformedOperation?: Operation;
    conflicts?: Conflict[];
    newVersion: number;
    error?: string;
  }> {
    const document = this.documents.get(operation.documentId);
    if (!document) {
      return { success: false, error: 'Document not found', newVersion: 0 };
    }

    try {
      // Get concurrent operations
      const session = this.sessions.get(operation.documentId);
      const concurrentOps = session?.operations.filter(op => 
        op.version === operation.version && op.id !== operation.id
      ) || [];

      // Transform operation if there are conflicts
      let transformedOperation = operation;
      const conflicts: Conflict[] = [];

      if (concurrentOps.length > 0) {
        const result = await this.conflictResolver.resolveConflicts(
          operation,
          concurrentOps,
          document.collaboration.conflictResolution
        );
        
        transformedOperation = result.transformed;
        conflicts.push(...result.conflicts);
      }

      // Apply operation to document
      const newContent = this.applyOperationToContent(
        document.content,
        transformedOperation
      );

      // Update document
      document.content = newContent;
      document.version++;
      document.updatedAt = new Date();
      document.lastModifiedBy = operation.userId;
      document.metadata.size = JSON.stringify(newContent).length;
      document.metadata.checksum = this.calculateChecksum(newContent);

      // Update cache
      await this.cache.set(`document:${operation.documentId}`, document, 3600);

      // Update session metadata
      if (session && conflicts.length > 0) {
        session.conflicts.push(...conflicts);
        session.metadata.conflictsResolved += conflicts.length;
      }

      return {
        success: true,
        transformedOperation,
        conflicts: conflicts.length > 0 ? conflicts : undefined,
        newVersion: document.version
      };

    } catch (error) {
      logger.error('Operation processing failed', {
        documentId: operation.documentId,
        operationId: operation.id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Processing failed',
        newVersion: document.version
      };
    }
  }

  private applyOperationToContent(content: any, operation: Operation): any {
    // This would implement the actual content transformation
    // For now, return a mock transformation
    return content;
  }

  private async broadcastEvent(documentId: string, event: any): Promise<void> {
    const session = this.sessions.get(documentId);
    if (!session) return;

    // Get all active users in the session
    const userIds = Array.from(session.users.keys());
    
    // Use WebSocket scaling manager to broadcast
    await websocketScalingManager.broadcastToUsers(userIds, {
      type: 'collaboration_event',
      documentId,
      event
    });
  }

  private canEdit(role: UserRole): boolean {
    return role === UserRole.OWNER || role === UserRole.EDITOR;
  }

  private generateUserColor(userId: string): string {
    // Generate a consistent color for the user
    const colors = [
      '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
      '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9'
    ];
    
    const hash = userId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[hash % colors.length];
  }

  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\w+)/g;
    const mentions = [];
    let match;
    
    while ((match = mentionRegex.exec(content)) !== null) {
      mentions.push(match[1]);
    }
    
    return mentions;
  }

  private calculateChecksum(content: any): string {
    return JSON.stringify(content).length.toString(); // Simple checksum
  }

  private getRecentActivity(documentId: string): Array<{
    timestamp: Date;
    type: string;
    userId: string;
    details: any;
  }> {
    // Mock recent activity - would implement actual activity tracking
    return [];
  }

  private generateVersionSummary(operations: Operation[]): string {
    const types = operations.map(op => op.type);
    const uniqueTypes = [...new Set(types)];
    
    if (uniqueTypes.length === 1) {
      return `${operations.length} ${uniqueTypes[0]} operation${operations.length > 1 ? 's' : ''}`;
    }
    
    return `${operations.length} mixed operations`;
  }

  private startOperationProcessor(): void {
    setInterval(async () => {
      for (const [documentId, operations] of this.operationQueue) {
        if (operations.length === 0) continue;

        // Process operations in batches
        const batch = operations.splice(0, 10);
        
        for (const operation of batch) {
          try {
            await this.processOperation(operation);
          } catch (error) {
            logger.error('Operation processing error', {
              documentId,
              operationId: operation.id,
              error
            });
          }
        }
      }
    }, 100); // Process every 100ms for real-time feel
  }

  private startPresenceCleanup(): void {
    setInterval(() => {
      const now = new Date();
      const timeout = 30 * 1000; // 30 seconds

      for (const [key, presence] of this.userPresence) {
        if (now.getTime() - presence.lastSeen.getTime() > timeout) {
          this.userPresence.delete(key);
          
          // Remove from session
          const session = this.sessions.get(presence.documentId);
          if (session) {
            session.users.delete(presence.userId);
          }

          // Broadcast user left event
          this.broadcastEvent(presence.documentId, {
            type: CollaborationEventType.USER_LEFT,
            userId: presence.userId,
            reason: 'timeout',
            timestamp: now
          });
        }
      }
    }, 10000); // Check every 10 seconds
  }

  private startAutoSave(): void {
    setInterval(async () => {
      for (const [documentId, document] of this.documents) {
        if (!document.collaboration.autoSave) continue;

        const session = this.sessions.get(documentId);
        if (!session || session.operations.length === 0) continue;

        // Check if document needs saving
        const lastSave = document.updatedAt;
        const now = new Date();
        const timeSinceLastSave = (now.getTime() - lastSave.getTime()) / 1000;

        if (timeSinceLastSave >= document.collaboration.autoSaveInterval) {
          try {
            // Save document (mock implementation)
            await this.saveDocument(document);
            
            logger.debug('Document auto-saved', {
              documentId,
              version: document.version,
              operations: session.operations.length
            });
          } catch (error) {
            logger.error('Auto-save failed', {
              documentId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
        }
      }
    }, 5000); // Check every 5 seconds
  }

  private async saveDocument(document: CollaborativeDocument): Promise<void> {
    // Mock save implementation - would save to database
    await this.cache.set(`document:${document.id}`, document, 3600);
  }
}

/**
 * Conflict Resolution System
 */
class ConflictResolver {
  async resolveConflicts(
    operation: Operation,
    concurrentOps: Operation[],
    strategy: ConflictResolution
  ): Promise<{
    transformed: Operation;
    conflicts: Conflict[];
  }> {
    const conflicts: Conflict[] = [];
    let transformed = { ...operation };

    for (const concurrentOp of concurrentOps) {
      const conflict = this.detectConflict(operation, concurrentOp);
      
      if (conflict) {
        conflicts.push(conflict);
        
        // Apply resolution strategy
        switch (strategy) {
          case ConflictResolution.LAST_WRITER_WINS:
            transformed = this.applyLastWriterWins(transformed, concurrentOp);
            break;
          case ConflictResolution.FIRST_WRITER_WINS:
            transformed = this.applyFirstWriterWins(transformed, concurrentOp);
            break;
          case ConflictResolution.MERGE:
            transformed = await this.applyMergeStrategy(transformed, concurrentOp);
            break;
          case ConflictResolution.MANUAL:
            // Mark for manual resolution
            conflict.resolution = undefined;
            break;
        }
      }
    }

    return { transformed, conflicts };
  }

  private detectConflict(op1: Operation, op2: Operation): Conflict | null {
    // Simple conflict detection based on position overlap
    if (this.operationsOverlap(op1, op2)) {
      return {
        id: `conflict_${Date.now()}`,
        documentId: op1.documentId,
        operations: [op1, op2],
        type: 'concurrent_edit',
        severity: 'medium',
        detectedAt: new Date()
      };
    }
    
    return null;
  }

  private operationsOverlap(op1: Operation, op2: Operation): boolean {
    // Check if operations affect overlapping positions
    const op1End = op1.position + (op1.length || 0);
    const op2End = op2.position + (op2.length || 0);
    
    return !(op1End <= op2.position || op2End <= op1.position);
  }

  private applyLastWriterWins(operation: Operation, concurrentOp: Operation): Operation {
    // Keep the operation with the later timestamp
    return operation.timestamp > concurrentOp.timestamp ? operation : concurrentOp;
  }

  private applyFirstWriterWins(operation: Operation, concurrentOp: Operation): Operation {
    // Keep the operation with the earlier timestamp
    return operation.timestamp < concurrentOp.timestamp ? operation : concurrentOp;
  }

  private async applyMergeStrategy(operation: Operation, concurrentOp: Operation): Promise<Operation> {
    // Implement operational transformation for merging
    // This is a simplified version - real OT is more complex
    if (operation.position <= concurrentOp.position) {
      return operation;
    } else {
      // Adjust position based on concurrent operation
      const adjusted = { ...operation };
      if (concurrentOp.type === OperationType.INSERT && concurrentOp.content) {
        adjusted.position += concurrentOp.content.length;
      } else if (concurrentOp.type === OperationType.DELETE && concurrentOp.length) {
        adjusted.position -= concurrentOp.length;
      }
      return adjusted;
    }
  }
}

// Global instance
export const realTimeCollaborationSystem = new RealTimeCollaborationSystem(); 