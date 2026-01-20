import { Router, Response, NextFunction } from 'express';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { createBorrowerSchema, updateBorrowerSchema } from '../utils/validators.js';
import { logAudit } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/**
 * GET /api/borrowers
 * Get all borrowers with optional filters
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { townId, groupId, unassigned, status } = req.query;

    const where: any = {
      status: { not: 'DELETED' }
    };

    if (townId) where.townId = townId;
    if (groupId) where.groupId = groupId;
    if (unassigned === 'true') where.groupId = null;
    if (status) where.status = status;

    const borrowers = await prisma.borrower.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        town: { select: { id: true, name: true } },
        group: { select: { id: true, name: true } },
        _count: {
          select: { loans: { where: { loanStatus: { not: 'DELETED' } } } }
        }
      }
    });

    res.json(borrowers);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/borrowers/:id
 * Get single borrower with details
 */
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const borrower = await prisma.borrower.findUnique({
      where: { id: req.params.id },
      include: {
        town: true,
        group: {
          include: {
            leader: { select: { fullName: true } }
          }
        },
        loans: {
          where: { loanStatus: { not: 'DELETED' } },
          include: {
            schedule: true,
            _count: { select: { payments: { where: { isDeleted: false } } } }
          }
        },
        distributions: {
          include: {
            loan: { select: { id: true, lendingAmount: true, loanStatus: true } }
          }
        }
      }
    });

    if (!borrower || borrower.status === 'DELETED') {
      throw new AppError('Borrower not found', 404);
    }

    res.json(borrower);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/borrowers
 * Create new borrower
 */
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = createBorrowerSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    // Verify town exists
    const town = await prisma.town.findUnique({
      where: { id: validation.data.townId }
    });
    if (!town || town.status === 'DELETED') {
      throw new AppError('Town not found', 404);
    }

    const borrower = await prisma.borrower.create({
      data: {
        fullName: validation.data.fullName,
        parentName: validation.data.parentName,
        spouseName: validation.data.spouseName,
        age: validation.data.age,
        phoneNumber: validation.data.phoneNumber,
        address: validation.data.address,
        townId: validation.data.townId,
        groupId: validation.data.groupId || null,
        documents: validation.data.documents,
        status: 'ACTIVE'
      },
      include: {
        town: { select: { id: true, name: true } },
        group: { select: { id: true, name: true } }
      }
    });

    await logAudit({
      entityId: borrower.id,
      entityType: 'BORROWER',
      action: 'BORROWER_ADD',
      details: `Borrower ${borrower.fullName} registered into pool`,
      userId: req.user?.id
    });

    res.status(201).json(borrower);
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/borrowers/:id
 * Update borrower
 */
router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = updateBorrowerSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const existing = await prisma.borrower.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Borrower not found', 404);
    }

    // If updating town, verify it exists
    if (validation.data.townId) {
      const town = await prisma.town.findUnique({
        where: { id: validation.data.townId }
      });
      if (!town || town.status === 'DELETED') {
        throw new AppError('Town not found', 404);
      }
    }

    const borrower = await prisma.borrower.update({
      where: { id: req.params.id },
      data: validation.data,
      include: {
        town: { select: { id: true, name: true } },
        group: { select: { id: true, name: true } }
      }
    });

    await logAudit({
      entityId: borrower.id,
      entityType: 'BORROWER',
      action: 'BORROWER_UPDATE',
      details: `Custodian profile updated for ${borrower.fullName}`,
      userId: req.user?.id
    });

    res.json(borrower);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/borrowers/:id
 * Soft delete borrower
 */
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.borrower.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Borrower not found', 404);
    }

    const borrower = await prisma.borrower.update({
      where: { id: req.params.id },
      data: { 
        status: 'DELETED',
        groupId: null
      }
    });

    await logAudit({
      entityId: borrower.id,
      entityType: 'BORROWER',
      action: 'BORROWER_DELETE',
      details: `Borrower ${borrower.fullName} marked as deleted`,
      userId: req.user?.id
    });

    res.json({ message: 'Borrower deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
