import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../infra/database/database.service';
import { auditLogs } from '../../infra/database/schema';

export interface AuditEntry {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);
  constructor(private readonly db: DatabaseService) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.db.db.insert(auditLogs).values({
        actorId: entry.actorId ?? null,
        actorRole: entry.actorRole ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ?? null,
        ipAddress: entry.ipAddress ?? null,
      });
    } catch (err) {
      this.logger.warn(`audit write failed (${entry.action}): ${(err as Error)?.message || err}`);
    }
  }
}
