import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  // Written in the background so the user's request doesn't wait for it.
  log(userId: number | null, action: string, entity: string, entityId: string | number, details?: object) {
    this.logger.log(JSON.stringify({ userId, action, entity, entityId, details }));
    this.prisma.auditLog
      .create({ data: { userId, action, entity, entityId: String(entityId), details: details ? JSON.stringify(details) : null } })
      .catch((e: Error) => this.logger.warn(`Audit log not saved: ${e.message}`));
  }
}
