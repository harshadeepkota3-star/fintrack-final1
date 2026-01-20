import prisma from '../utils/prisma.js';

export type AuditAction = 
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILURE'
  | 'LOGOUT'
  | 'TOWN_ADD'
  | 'TOWN_UPDATE'
  | 'TOWN_DELETE'
  | 'BORROWER_ADD'
  | 'BORROWER_UPDATE'
  | 'BORROWER_DELETE'
  | 'GROUP_ADD'
  | 'GROUP_UPDATE'
  | 'GROUP_DELETE'
  | 'MEMBER_ADD'
  | 'MEMBER_REMOVE'
  | 'LOAN_CREATE'
  | 'LOAN_UPDATE'
  | 'LOAN_DELETE'
  | 'CATCHUP_MERGE'
  | 'PAYMENT_ADD'
  | 'PAYMENT_DELETE'
  | 'PAYMENT_UPDATE';

export async function logAudit(params: {
  entityId: string;
  entityType: string;
  action: AuditAction;
  details: string;
  userId?: string;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        entityId: params.entityId,
        entityType: params.entityType,
        action: params.action,
        details: params.details,
        userId: params.userId || null
      }
    });
  } catch (error) {
    // Log but don't throw - audit failures shouldn't break main operations
    console.error('Audit log failed:', error);
  }
}

export async function getAuditLogs(filters?: {
  entityId?: string;
  entityType?: string;
  action?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}) {
  const where: any = {};

  if (filters?.entityId) where.entityId = filters.entityId;
  if (filters?.entityType) where.entityType = filters.entityType;
  if (filters?.action) where.action = filters.action;
  
  if (filters?.startDate || filters?.endDate) {
    where.timestamp = {};
    if (filters?.startDate) where.timestamp.gte = filters.startDate;
    if (filters?.endDate) where.timestamp.lte = filters.endDate;
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take: filters?.limit || 100,
      skip: filters?.offset || 0,
      include: {
        user: {
          select: { username: true }
        }
      }
    }),
    prisma.auditLog.count({ where })
  ]);

  return { logs, total };
}
