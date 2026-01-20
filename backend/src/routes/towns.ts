import { Router, Response, NextFunction } from 'express';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { createTownSchema, updateTownSchema } from '../utils/validators.js';
import { logAudit } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/**
 * GET /api/towns
 * Get all towns (excluding deleted)
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const towns = await prisma.town.findMany({
      where: { status: { not: 'DELETED' } },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            groups: { where: { status: { not: 'DELETED' } } },
            borrowers: { where: { status: { not: 'DELETED' } } }
          }
        }
      }
    });

    res.json(towns);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/towns/:id
 * Get single town with stats
 */
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const town = await prisma.town.findUnique({
      where: { id: req.params.id },
      include: {
        groups: {
          where: { status: { not: 'DELETED' } },
          include: {
            leader: { select: { fullName: true, phoneNumber: true } },
            _count: { select: { members: true, loans: true } }
          }
        },
        borrowers: {
          where: { status: { not: 'DELETED' } },
          select: { id: true, fullName: true, phoneNumber: true, groupId: true }
        }
      }
    });

    if (!town || town.status === 'DELETED') {
      throw new AppError('Town not found', 404);
    }

    res.json(town);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/towns
 * Create new town
 */
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = createTownSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const town = await prisma.town.create({
      data: {
        name: validation.data.name,
        status: 'ACTIVE'
      }
    });

    await logAudit({
      entityId: town.id,
      entityType: 'TOWN',
      action: 'TOWN_ADD',
      details: `New region registered: ${town.name}`,
      userId: req.user?.id
    });

    res.status(201).json(town);
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/towns/:id
 * Update town
 */
router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = updateTownSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const existing = await prisma.town.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Town not found', 404);
    }

    const town = await prisma.town.update({
      where: { id: req.params.id },
      data: validation.data
    });

    await logAudit({
      entityId: town.id,
      entityType: 'TOWN',
      action: 'TOWN_UPDATE',
      details: `Town updated: ${town.name}`,
      userId: req.user?.id
    });

    res.json(town);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/towns/:id
 * Soft delete town
 */
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.town.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Town not found', 404);
    }

    const town = await prisma.town.update({
      where: { id: req.params.id },
      data: { status: 'DELETED' }
    });

    await logAudit({
      entityId: town.id,
      entityType: 'TOWN',
      action: 'TOWN_DELETE',
      details: `Region marked as deleted: ${town.name}`,
      userId: req.user?.id
    });

    res.json({ message: 'Town deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
