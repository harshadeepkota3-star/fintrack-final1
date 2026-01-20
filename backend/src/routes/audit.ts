import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { getAuditLogs } from '../services/auditService.js';

const router = Router();

/**
 * GET /api/audit
 * Get audit logs with filters
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const {
      entityId,
      entityType,
      action,
      startDate,
      endDate,
      limit = '100',
      offset = '0'
    } = req.query;

    const filters: any = {
      limit: parseInt(limit as string),
      offset: parseInt(offset as string)
    };

    if (entityId) filters.entityId = entityId as string;
    if (entityType) filters.entityType = entityType as string;
    if (action) filters.action = action as string;
    if (startDate) filters.startDate = new Date(startDate as string);
    if (endDate) filters.endDate = new Date(endDate as string);

    const result = await getAuditLogs(filters);

    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/audit/entity/:entityId
 * Get audit logs for a specific entity
 */
router.get('/entity/:entityId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const result = await getAuditLogs({
      entityId: req.params.entityId,
      limit: 50
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
