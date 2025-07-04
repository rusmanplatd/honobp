/**
 * Advanced Audit and Compliance System
 *
 * Comprehensive audit logging, compliance monitoring, and regulatory
 * reporting for enterprise-grade security and compliance requirements.
 */

import { logger } from "./observability";
import { getCache } from "./cache";
import { db } from "../db";
import { permissionAuditLog, users, tenants } from "../db/schema";
import { eq, and, gte, lte, desc, sql } from "drizzle-orm";

export enum AuditEventType {
  AUTH_LOGIN = "auth.login",
  AUTH_LOGOUT = "auth.logout",
  AUTH_FAILED_LOGIN = "auth.failed_login",
  AUTH_PASSWORD_CHANGE = "auth.password_change",
  AUTH_MFA_ENABLE = "auth.mfa_enable",
  AUTH_MFA_DISABLE = "auth.mfa_disable",
  PERMISSION_GRANT = "permission.grant",
  PERMISSION_REVOKE = "permission.revoke",
  PERMISSION_CHECK = "permission.check",
  ROLE_ASSIGN = "role.assign",
  ROLE_REMOVE = "role.remove",
  DATA_ACCESS = "data.access",
  DATA_MODIFY = "data.modify",
  DATA_DELETE = "data.delete",
  DATA_EXPORT = "data.export",
  ADMIN_CONFIG_CHANGE = "admin.config_change",
  SYSTEM_BACKUP = "system.backup",
  SYSTEM_RESTORE = "system.restore",
  COMPLIANCE_VIOLATION = "compliance.violation",
  SECURITY_INCIDENT = "security.incident",
}

export enum ComplianceFramework {
  GDPR = "gdpr",
  SOX = "sox",
  HIPAA = "hipaa",
  SOC2 = "soc2",
  ISO27001 = "iso27001",
  PCI_DSS = "pci_dss",
  CCPA = "ccpa",
}

export enum AuditSeverity {
  LOW = "low",
  MEDIUM = "medium",
  HIGH = "high",
  CRITICAL = "critical",
}

interface AuditEvent {
  id: string;
  tenantId?: string;
  userId?: string;
  eventType: AuditEventType;
  severity: AuditSeverity;
  resource: {
    type: string;
    id: string;
    name?: string;
  };
  action: string;
  outcome: "success" | "failure" | "partial";
  details: Record<string, any>;
  context: {
    ipAddress?: string;
    userAgent?: string;
    sessionId?: string;
    requestId?: string;
    deviceId?: string;
    geolocation?: {
      country: string;
      region: string;
      city: string;
    };
  };
  compliance: {
    frameworks: ComplianceFramework[];
    retentionPeriod: number; // days
    encrypted: boolean;
    piiData: boolean;
  };
  timestamp: Date;
  correlationId?: string;
}

interface ComplianceReport {
  framework: ComplianceFramework;
  period: {
    start: Date;
    end: Date;
  };
  summary: {
    totalEvents: number;
    criticalEvents: number;
    violations: number;
    complianceScore: number;
  };
  violations: ComplianceViolation[];
  recommendations: string[];
  attestation: {
    officer: string;
    date: Date;
    signature: string;
  };
}

interface ComplianceViolation {
  id: string;
  type: string;
  severity: AuditSeverity;
  description: string;
  affectedUsers: number;
  remediationStatus: "open" | "in_progress" | "resolved";
  discoveredAt: Date;
  remediatedAt?: Date;
}

export class AuditComplianceSystem {
  private cache = getCache();
  private eventBuffer: AuditEvent[] = [];
  private bufferSize = 1000;
  private flushInterval = 30000; // 30 seconds
  private retentionPolicies: Map<ComplianceFramework, number> = new Map();
  private complianceRules: Map<ComplianceFramework, ComplianceRule[]> =
    new Map();

  constructor() {
    this.initializeRetentionPolicies();
    this.initializeComplianceRules();
    this.startPeriodicFlush();

    logger.info("Audit compliance system initialized");
  }

  /**
   * Log an audit event
   */
  async logEvent(event: Partial<AuditEvent>): Promise<string> {
    const auditEvent: AuditEvent = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      eventType: event.eventType!,
      severity: event.severity || AuditSeverity.MEDIUM,
      resource: event.resource!,
      action: event.action!,
      outcome: event.outcome || "success",
      details: event.details || {},
      context: event.context || {},
      compliance: {
        frameworks: event.compliance?.frameworks || [ComplianceFramework.SOC2],
        retentionPeriod: event.compliance?.retentionPeriod || 2555, // 7 years default
        encrypted: event.compliance?.encrypted ?? true,
        piiData: event.compliance?.piiData ?? false,
        ...event.compliance,
      },
      timestamp: new Date(),
      correlationId: event.correlationId,
      tenantId: event.tenantId,
      userId: event.userId,
    };

    // Add to buffer
    this.eventBuffer.push(auditEvent);

    // Check for compliance violations
    await this.checkComplianceViolations(auditEvent);

    // Flush if buffer is full
    if (this.eventBuffer.length >= this.bufferSize) {
      await this.flushEventBuffer();
    }

    // Real-time alerts for critical events
    if (auditEvent.severity === AuditSeverity.CRITICAL) {
      await this.sendCriticalAlert(auditEvent);
    }

    logger.debug("Audit event logged", {
      eventId: auditEvent.id,
      eventType: auditEvent.eventType,
      severity: auditEvent.severity,
    });

    return auditEvent.id;
  }

  /**
   * Generate compliance report
   */
  async generateComplianceReport(
    framework: ComplianceFramework,
    startDate: Date,
    endDate: Date,
    tenantId?: string,
  ): Promise<ComplianceReport> {
    const events = await this.getAuditEvents({
      startDate,
      endDate,
      tenantId,
      frameworks: [framework],
    });

    const violations = await this.getComplianceViolations(
      framework,
      startDate,
      endDate,
      tenantId,
    );
    const complianceScore = this.calculateComplianceScore(
      events,
      violations,
      framework,
    );

    const report: ComplianceReport = {
      framework,
      period: { start: startDate, end: endDate },
      summary: {
        totalEvents: events.length,
        criticalEvents: events.filter(
          (e) => e.severity === AuditSeverity.CRITICAL,
        ).length,
        violations: violations.length,
        complianceScore,
      },
      violations,
      recommendations: this.generateComplianceRecommendations(
        framework,
        events,
        violations,
      ),
      attestation: {
        officer: "System Generated",
        date: new Date(),
        signature: this.generateAttestationSignature(
          framework,
          startDate,
          endDate,
        ),
      },
    };

    // Cache the report
    await this.cache.set(
      `compliance_report:${framework}:${startDate.toISOString()}:${endDate.toISOString()}`,
      report,
      86400, // 24 hours
    );

    return report;
  }

  /**
   * Check GDPR compliance for data operations
   */
  async checkGDPRCompliance(operation: {
    type: "access" | "modify" | "delete" | "export";
    userId: string;
    tenantId: string;
    dataTypes: string[];
    legalBasis?: string;
    consentId?: string;
  }): Promise<{
    compliant: boolean;
    violations: string[];
    recommendations: string[];
  }> {
    const violations: string[] = [];
    const recommendations: string[] = [];

    // Check for consent or legal basis
    if (!operation.legalBasis && !operation.consentId) {
      violations.push("No legal basis or consent provided for data processing");
      recommendations.push(
        "Obtain explicit consent or establish legal basis for data processing",
      );
    }

    // Check for PII data handling
    const piiDataTypes = operation.dataTypes.filter((type) =>
      ["email", "phone", "address", "ip_address", "location"].includes(type),
    );

    if (piiDataTypes.length > 0) {
      // Log PII access
      await this.logEvent({
        eventType: AuditEventType.DATA_ACCESS,
        severity: AuditSeverity.HIGH,
        resource: { type: "pii_data", id: operation.userId },
        action: operation.type,
        outcome: "success",
        details: { dataTypes: piiDataTypes, legalBasis: operation.legalBasis },
        compliance: {
          frameworks: [ComplianceFramework.GDPR],
          piiData: true,
          encrypted: true,
          retentionPeriod: 2555,
        },
        tenantId: operation.tenantId,
        userId: operation.userId,
      });

      if (operation.type === "export") {
        recommendations.push(
          "Ensure exported data is properly encrypted and access is logged",
        );
      }
    }

    return {
      compliant: violations.length === 0,
      violations,
      recommendations,
    };
  }

  /**
   * Generate data retention compliance report
   */
  async getDataRetentionReport(tenantId?: string): Promise<{
    summary: {
      totalRecords: number;
      expiredRecords: number;
      scheduledForDeletion: number;
    };
    retentionSchedule: Array<{
      dataType: string;
      retentionPeriod: number;
      recordCount: number;
      nextCleanup: Date;
    }>;
    violations: Array<{
      dataType: string;
      overdueCount: number;
      oldestRecord: Date;
    }>;
  }> {
    // This would analyze actual data retention across all tables
    const summary = {
      totalRecords: 0,
      expiredRecords: 0,
      scheduledForDeletion: 0,
    };

    const retentionSchedule = [
      {
        dataType: "audit_logs",
        retentionPeriod: 2555, // 7 years
        recordCount: 0,
        nextCleanup: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      {
        dataType: "login_attempts",
        retentionPeriod: 365, // 1 year
        recordCount: 0,
        nextCleanup: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      {
        dataType: "session_data",
        retentionPeriod: 90, // 90 days
        recordCount: 0,
        nextCleanup: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    ];

    const violations: Array<{
      dataType: string;
      overdueCount: number;
      oldestRecord: Date;
    }> = [];

    return { summary, retentionSchedule, violations };
  }

  /**
   * Monitor for suspicious patterns indicating compliance violations
   */
  async detectComplianceAnomalies(tenantId?: string): Promise<{
    anomalies: Array<{
      type: string;
      description: string;
      severity: AuditSeverity;
      affectedPeriod: { start: Date; end: Date };
      indicators: string[];
    }>;
    riskScore: number;
  }> {
    const anomalies = [];
    let riskScore = 0;

    // Check for unusual data access patterns
    const recentEvents = await this.getAuditEvents({
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
      endDate: new Date(),
      tenantId,
    });

    // Detect bulk data access
    const dataAccessEvents = recentEvents.filter(
      (e) => e.eventType === AuditEventType.DATA_ACCESS,
    );
    if (dataAccessEvents.length > 1000) {
      anomalies.push({
        type: "bulk_data_access",
        description: "Unusual volume of data access events detected",
        severity: AuditSeverity.HIGH,
        affectedPeriod: {
          start: new Date(Date.now() - 24 * 60 * 60 * 1000),
          end: new Date(),
        },
        indicators: [
          `${dataAccessEvents.length} data access events in 24 hours`,
        ],
      });
      riskScore += 30;
    }

    // Detect failed authentication patterns
    const failedLogins = recentEvents.filter(
      (e) =>
        e.eventType === AuditEventType.AUTH_FAILED_LOGIN &&
        e.outcome === "failure",
    );
    if (failedLogins.length > 100) {
      anomalies.push({
        type: "auth_anomaly",
        description: "High volume of failed authentication attempts",
        severity: AuditSeverity.MEDIUM,
        affectedPeriod: {
          start: new Date(Date.now() - 24 * 60 * 60 * 1000),
          end: new Date(),
        },
        indicators: [`${failedLogins.length} failed login attempts`],
      });
      riskScore += 20;
    }

    return { anomalies, riskScore };
  }

  /**
   * Get audit trail for specific resource
   */
  async getResourceAuditTrail(
    resourceType: string,
    resourceId: string,
    tenantId?: string,
    limit: number = 100,
  ): Promise<AuditEvent[]> {
    // This would query the actual audit log table
    const whereClause = and(
      eq(permissionAuditLog.resourceType, resourceType),
      eq(permissionAuditLog.resourceId, resourceId),
      tenantId ? eq(permissionAuditLog.tenantId, tenantId) : undefined,
    );

    const results = await db
      .select()
      .from(permissionAuditLog)
      .where(whereClause)
      .orderBy(desc(permissionAuditLog.timestamp))
      .limit(limit);

    // Convert to AuditEvent format
    return results.map((result) => this.convertToAuditEvent(result));
  }

  /**
   * Private helper methods
   */
  private initializeRetentionPolicies(): void {
    this.retentionPolicies.set(ComplianceFramework.GDPR, 2555); // 7 years
    this.retentionPolicies.set(ComplianceFramework.SOX, 2555); // 7 years
    this.retentionPolicies.set(ComplianceFramework.HIPAA, 2190); // 6 years
    this.retentionPolicies.set(ComplianceFramework.SOC2, 1095); // 3 years
    this.retentionPolicies.set(ComplianceFramework.PCI_DSS, 365); // 1 year
  }

  private initializeComplianceRules(): void {
    // GDPR rules
    this.complianceRules.set(ComplianceFramework.GDPR, [
      {
        id: "gdpr_consent",
        description: "Data processing requires explicit consent or legal basis",
        check: (event: AuditEvent) => {
          if (
            event.eventType === AuditEventType.DATA_ACCESS &&
            event.compliance.piiData
          ) {
            return !!event.details.legalBasis || !!event.details.consentId;
          }
          return true;
        },
      },
      {
        id: "gdpr_data_minimization",
        description: "Only necessary data should be processed",
        check: (event: AuditEvent) => {
          if (event.eventType === AuditEventType.DATA_ACCESS) {
            return event.details.dataTypes?.length <= 10; // Arbitrary limit
          }
          return true;
        },
      },
    ]);
  }

  private async checkComplianceViolations(event: AuditEvent): Promise<void> {
    for (const framework of event.compliance.frameworks) {
      const rules = this.complianceRules.get(framework) || [];

      for (const rule of rules) {
        if (!rule.check(event)) {
          await this.recordComplianceViolation({
            eventId: event.id,
            framework,
            ruleId: rule.id,
            description: rule.description,
            severity: event.severity,
            tenantId: event.tenantId,
          });
        }
      }
    }
  }

  private async recordComplianceViolation(violation: {
    eventId: string;
    framework: ComplianceFramework;
    ruleId: string;
    description: string;
    severity: AuditSeverity;
    tenantId?: string;
  }): Promise<void> {
    // Log the violation
    await this.logEvent({
      eventType: AuditEventType.COMPLIANCE_VIOLATION,
      severity: violation.severity,
      resource: { type: "compliance_rule", id: violation.ruleId },
      action: "violate",
      outcome: "failure",
      details: {
        framework: violation.framework,
        originalEventId: violation.eventId,
        ruleDescription: violation.description,
      },
      tenantId: violation.tenantId,
    });

    logger.warn("Compliance violation detected", {
      framework: violation.framework,
      ruleId: violation.ruleId,
      eventId: violation.eventId,
    });
  }

  private async getAuditEvents(filters: {
    startDate: Date;
    endDate: Date;
    tenantId?: string;
    frameworks?: ComplianceFramework[];
    severity?: AuditSeverity;
  }): Promise<AuditEvent[]> {
    // This would query the actual audit log
    // For now, return mock data
    return [];
  }

  private async getComplianceViolations(
    framework: ComplianceFramework,
    startDate: Date,
    endDate: Date,
    tenantId?: string,
  ): Promise<ComplianceViolation[]> {
    // Query violations from audit log
    return [];
  }

  private calculateComplianceScore(
    events: AuditEvent[],
    violations: ComplianceViolation[],
    framework: ComplianceFramework,
  ): number {
    if (events.length === 0) return 100;

    const violationRate = violations.length / events.length;
    const baseScore = 100;
    const penalty = violationRate * 100;

    return Math.max(0, baseScore - penalty);
  }

  private generateComplianceRecommendations(
    framework: ComplianceFramework,
    events: AuditEvent[],
    violations: ComplianceViolation[],
  ): string[] {
    const recommendations: string[] = [];

    if (violations.length > 0) {
      recommendations.push(
        "Address identified compliance violations immediately",
      );
    }

    const criticalEvents = events.filter(
      (e) => e.severity === AuditSeverity.CRITICAL,
    );
    if (criticalEvents.length > events.length * 0.1) {
      recommendations.push("Review and reduce critical security events");
    }

    switch (framework) {
      case ComplianceFramework.GDPR:
        recommendations.push(
          "Ensure all data processing has legal basis documented",
        );
        recommendations.push("Implement data minimization practices");
        break;
      case ComplianceFramework.SOX:
        recommendations.push(
          "Maintain segregation of duties for financial data access",
        );
        recommendations.push(
          "Implement approval workflows for configuration changes",
        );
        break;
    }

    return recommendations;
  }

  private generateAttestationSignature(
    framework: ComplianceFramework,
    startDate: Date,
    endDate: Date,
  ): string {
    // Generate a cryptographic signature for the attestation
    const data = `${framework}:${startDate.toISOString()}:${endDate.toISOString()}`;
    // In production, use proper cryptographic signing
    return Buffer.from(data).toString("base64");
  }

  private async flushEventBuffer(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    try {
      // In production, batch insert to database
      const events = [...this.eventBuffer];
      this.eventBuffer = [];

      // Store in database (implementation would depend on your audit table schema)
      await this.persistAuditEvents(events);

      logger.debug("Flushed audit events to database", {
        count: events.length,
      });
    } catch (error) {
      logger.error("Failed to flush audit events", {
        error: error instanceof Error ? error.message : "Unknown error",
        eventCount: this.eventBuffer.length,
      });
    }
  }

  private async persistAuditEvents(events: AuditEvent[]): Promise<void> {
    // Implementation would batch insert events to the audit log table
    // For now, just log that we would persist them
    logger.debug("Persisting audit events", { count: events.length });
  }

  private async sendCriticalAlert(event: AuditEvent): Promise<void> {
    // Send real-time alert for critical events
    logger.error("Critical audit event detected", {
      eventId: event.id,
      eventType: event.eventType,
      resource: event.resource,
      action: event.action,
    });
  }

  private convertToAuditEvent(dbResult: any): AuditEvent {
    // Convert database result to AuditEvent format
    return {
      id: dbResult.id,
      eventType: dbResult.action as AuditEventType,
      severity: AuditSeverity.MEDIUM, // Default
      resource: {
        type: dbResult.resourceType || "unknown",
        id: dbResult.resourceId || "unknown",
      },
      action: dbResult.action,
      outcome: dbResult.success ? "success" : "failure",
      details: dbResult.context || {},
      context: {
        ipAddress: dbResult.ipAddress,
        userAgent: dbResult.userAgent,
      },
      compliance: {
        frameworks: [ComplianceFramework.SOC2],
        retentionPeriod: 2555,
        encrypted: true,
        piiData: false,
      },
      timestamp: dbResult.timestamp,
      tenantId: dbResult.tenantId,
      userId: dbResult.userId,
    };
  }

  private startPeriodicFlush(): void {
    setInterval(() => {
      this.flushEventBuffer();
    }, this.flushInterval);
  }

  /**
   * Cleanup old audit records based on retention policies
   */
  async cleanupExpiredRecords(): Promise<{
    deletedCount: number;
    frameworks: ComplianceFramework[];
  }> {
    let totalDeleted = 0;
    const processedFrameworks: ComplianceFramework[] = [];

    for (const [framework, retentionDays] of this.retentionPolicies) {
      const cutoffDate = new Date(
        Date.now() - retentionDays * 24 * 60 * 60 * 1000,
      );

      // Delete expired records (implementation would depend on your schema)
      const deleted = await this.deleteExpiredAuditRecords(
        framework,
        cutoffDate,
      );

      totalDeleted += deleted;
      processedFrameworks.push(framework);
    }

    logger.info("Audit cleanup completed", {
      deletedCount: totalDeleted,
      frameworks: processedFrameworks,
    });

    return {
      deletedCount: totalDeleted,
      frameworks: processedFrameworks,
    };
  }

  private async deleteExpiredAuditRecords(
    framework: ComplianceFramework,
    cutoffDate: Date,
  ): Promise<number> {
    // Implementation would delete expired records from audit tables
    return 0;
  }
}

interface ComplianceRule {
  id: string;
  description: string;
  check: (event: AuditEvent) => boolean;
}

// Global instance
export const auditComplianceSystem = new AuditComplianceSystem();
