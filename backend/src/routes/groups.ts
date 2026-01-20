import { Router, Response, NextFunction } from 'express';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { createGroupSchema, updateGroupSchema, addMemberSchema } from '../utils/validators.js';
import { logAudit } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';
import { decimalToNumber } from '../utils/calculations.js';

const router = Router();

/**
 * GET /api/groups
 * Get all groups with member counts
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { townId, status } = req.query;

    const where: any = {
      status: { not: 'DELETED' }
    };

    if (townId) where.townId = townId;
    if (status) where.status = status;

    const groups = await prisma.group.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        town: { select: { id: true, name: true } },
        leader: { select: { id: true, fullName: true, phoneNumber: true } },
        _count: {
          select: {
            members: { where: { status: { not: 'DELETED' } } },
            loans: { where: { loanStatus: { not: 'DELETED' } } }
          }
        }
      }
    });

    res.json(groups);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/groups/:id
 * Get single group with full details
 */
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const group = await prisma.group.findUnique({
      where: { id: req.params.id },
      include: {
        town: true,
        leader: {
          select: { id: true, fullName: true, phoneNumber: true, address: true }
        },
        members: {
          where: { status: { not: 'DELETED' } },
          select: { 
            id: true, 
            fullName: true, 
            phoneNumber: true,
            status: true
          }
        },
        loans: {
          where: { loanStatus: { not: 'DELETED' } },
          include: {
            schedule: true,
            payments: {
              where: { isDeleted: false },
              include: { modeSplits: true }
            }
          }
        }
      }
    });

    if (!group || group.status === 'DELETED') {
      throw new AppError('Group not found', 404);
    }

    // Calculate group performance
    let principal = 0;
    let interest = 0;
    let collected = 0;
    let cash = 0;
    let upi = 0;

    for (const loan of group.loans) {
      principal += decimalToNumber(loan.lendingAmount);
      interest += decimalToNumber(loan.interestAmount);

      for (const emi of loan.schedule) {
        if (emi.status === 'PAID') {
          collected += decimalToNumber(emi.emiAmount);
        }
      }

      for (const payment of loan.payments) {
        for (const split of payment.modeSplits) {
          if (split.mode === 'CASH') cash += decimalToNumber(split.amount);
          else upi += decimalToNumber(split.amount);
        }
      }
    }

    const performance = {
      principal,
      interest,
      collected,
      outstanding: (principal + interest) - collected,
      cash,
      upi
    };

    res.json({ ...group, performance });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/groups
 * Create new group
 */
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = createGroupSchema.safeParse(req.body);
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

    // Verify leader exists and is not already a leader
    const leader = await prisma.borrower.findUnique({
      where: { id: validation.data.leaderId }
    });
    if (!leader || leader.status === 'DELETED') {
      throw new AppError('Leader not found', 404);
    }

    const existingLeader = await prisma.group.findFirst({
      where: {
        leaderId: validation.data.leaderId,
        status: 'ACTIVE'
      }
    });
    if (existingLeader) {
      throw new AppError('This person is already a leader of another group', 400);
    }

    const group = await prisma.$transaction(async (tx) => {
      const newGroup = await tx.group.create({
        data: {
          name: validation.data.name,
          townId: validation.data.townId,
          leaderId: validation.data.leaderId,
          status: 'ACTIVE'
        },
        include: {
          town: { select: { id: true, name: true } },
          leader: { select: { id: true, fullName: true, phoneNumber: true } }
        }
      });

      // Assign leader to this group
      await tx.borrower.update({
        where: { id: validation.data.leaderId },
        data: { groupId: newGroup.id }
      });

      return newGroup;
    });

    await logAudit({
      entityId: group.id,
      entityType: 'GROUP',
      action: 'GROUP_ADD',
      details: `Group hub '${group.name}' initiated`,
      userId: req.user?.id
    });

    res.status(201).json(group);
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /api/groups/:id
 * Update group
 */
router.patch('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = updateGroupSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const existing = await prisma.group.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Group not found', 404);
    }

    const group = await prisma.group.update({
      where: { id: req.params.id },
      data: validation.data,
      include: {
        town: { select: { id: true, name: true } },
        leader: { select: { id: true, fullName: true, phoneNumber: true } }
      }
    });

    await logAudit({
      entityId: group.id,
      entityType: 'GROUP',
      action: 'GROUP_UPDATE',
      details: `Group ${group.name} updated`,
      userId: req.user?.id
    });

    res.json(group);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/groups/:id/members
 * Add member to group
 */
router.post('/:id/members', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = addMemberSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const group = await prisma.group.findUnique({
      where: { id: req.params.id }
    });

    if (!group || group.status === 'DELETED') {
      throw new AppError('Group not found', 404);
    }

    const borrower = await prisma.borrower.findUnique({
      where: { id: validation.data.borrowerId }
    });

    if (!borrower || borrower.status === 'DELETED') {
      throw new AppError('Borrower not found', 404);
    }

    if (borrower.groupId) {
      throw new AppError('Borrower is already assigned to a group', 400);
    }

    await prisma.borrower.update({
      where: { id: validation.data.borrowerId },
      data: { groupId: req.params.id }
    });

    await logAudit({
      entityId: req.params.id,
      entityType: 'GROUP',
      action: 'MEMBER_ADD',
      details: `Member ${borrower.fullName} assigned to group`,
      userId: req.user?.id
    });

    res.json({ message: 'Member added successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/groups/:id/members/:borrowerId
 * Remove member from group
 */
router.delete('/:id/members/:borrowerId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const group = await prisma.group.findUnique({
      where: { id: req.params.id }
    });

    if (!group || group.status === 'DELETED') {
      throw new AppError('Group not found', 404);
    }

    const borrower = await prisma.borrower.findUnique({
      where: { id: req.params.borrowerId }
    });

    if (!borrower || borrower.groupId !== req.params.id) {
      throw new AppError('Borrower not in this group', 404);
    }

    if (group.leaderId === req.params.borrowerId) {
      throw new AppError('Cannot remove group leader', 400);
    }

    await prisma.borrower.update({
      where: { id: req.params.borrowerId },
      data: { groupId: null }
    });

    await logAudit({
      entityId: req.params.id,
      entityType: 'GROUP',
      action: 'MEMBER_REMOVE',
      details: `Member ${borrower.fullName} detached from group`,
      userId: req.user?.id
    });

    res.json({ message: 'Member removed successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/groups/:id
 * Soft delete group (also deletes associated loans)
 */
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.group.findUnique({
      where: { id: req.params.id },
      include: { loans: true }
    });

    if (!existing || existing.status === 'DELETED') {
      throw new AppError('Group not found', 404);
    }

    await prisma.$transaction(async (tx) => {
      // Delete all loans for this group
      for (const loan of existing.loans) {
        await tx.loan.update({
          where: { id: loan.id },
          data: { loanStatus: 'DELETED' }
        });

        await tx.payment.updateMany({
          where: { loanId: loan.id },
          data: { isDeleted: true }
        });
      }

      // Delete the group
      await tx.group.update({
        where: { id: req.params.id },
        data: { status: 'DELETED' }
      });
    });

    await logAudit({
      entityId: req.params.id,
      entityType: 'GROUP',
      action: 'GROUP_DELETE',
      details: `Group ${existing.name} and associated loans marked as deleted`,
      userId: req.user?.id
    });

    res.json({ message: 'Group deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
