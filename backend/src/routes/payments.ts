import { Router, Response, NextFunction } from 'express';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { createPaymentSchema } from '../utils/validators.js';
import { logAudit } from '../services/auditService.js';
import { recalculateLoan } from '../services/loanService.js';
import { AppError } from '../middleware/errorHandler.js';
import { decimalToNumber } from '../utils/calculations.js';

const router = Router();

/**
 * GET /api/payments
 * Get all payments with filters
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { loanId, startDate, endDate, mode, type, limit = '100', offset = '0' } = req.query;

    const where: any = {
      isDeleted: false
    };

    if (loanId) where.loanId = loanId;
    if (type) where.paymentType = type;

    if (startDate || endDate) {
      where.paymentDate = {};
      if (startDate) where.paymentDate.gte = new Date(startDate as string);
      if (endDate) where.paymentDate.lte = new Date(endDate as string);
    }

    // Mode filtering requires a subquery approach
    let payments = await prisma.payment.findMany({
      where,
      orderBy: { paymentDate: 'desc' },
      take: parseInt(limit as string),
      skip: parseInt(offset as string),
      include: {
        loan: {
          include: {
            group: { select: { id: true, name: true } },
            borrower: { select: { id: true, fullName: true } }
          }
        },
        modeSplits: true,
        allocations: {
          include: {
            emi: { select: { emiNumber: true, dueDate: true } }
          }
        }
      }
    });

    // Filter by mode if specified
    if (mode) {
      payments = payments.filter(p => 
        p.modeSplits.some(s => s.mode === mode)
      );
    }

    const total = await prisma.payment.count({ where });

    res.json({ payments, total });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/payments/:id
 * Get single payment
 */
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id },
      include: {
        loan: {
          include: {
            group: { select: { id: true, name: true } },
            borrower: { select: { id: true, fullName: true } }
          }
        },
        modeSplits: true,
        allocations: {
          include: {
            emi: {
              select: {
                emiNumber: true,
                dueDate: true,
                emiAmount: true,
                status: true
              }
            }
          }
        }
      }
    });

    if (!payment || payment.isDeleted) {
      throw new AppError('Payment not found', 404);
    }

    res.json(payment);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/payments
 * Record new payment
 */
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = createPaymentSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const data = validation.data;

    // Verify loan exists
    const loan = await prisma.loan.findUnique({
      where: { id: data.loanId }
    });

    if (!loan || loan.loanStatus === 'DELETED') {
      throw new AppError('Loan not found', 404);
    }

    if (loan.loanStatus === 'CLOSED') {
      throw new AppError('Cannot add payment to closed loan', 400);
    }

    // Validate mode splits sum
    const splitSum = data.modeSplits.reduce((sum, s) => sum + s.amount, 0);
    if (Math.abs(splitSum - data.amountPaid) > 0.01) {
      throw new AppError('Mode splits must sum to payment amount', 400);
    }

    // Create payment
    const payment = await prisma.payment.create({
      data: {
        loanId: data.loanId,
        paymentDate: new Date(data.paymentDate),
        amountPaid: new Decimal(data.amountPaid),
        paymentType: data.paymentType,
        collectedBy: data.collectedBy,
        isDeleted: false,
        modeSplits: {
          create: data.modeSplits.map(s => ({
            mode: s.mode,
            amount: new Decimal(s.amount)
          }))
        }
      },
      include: {
        modeSplits: true
      }
    });

    // Recalculate loan
    await recalculateLoan(data.loanId, req.user?.id);

    await logAudit({
      entityId: data.loanId,
      entityType: 'LOAN',
      action: 'PAYMENT_ADD',
      details: `Payment of ₹${data.amountPaid} recorded (Mode: ${data.modeSplits[0].mode})`,
      userId: req.user?.id
    });

    // Fetch updated payment with allocations
    const updated = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: {
        modeSplits: true,
        allocations: {
          include: {
            emi: { select: { emiNumber: true, dueDate: true } }
          }
        }
      }
    });

    res.status(201).json(updated);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/payments/:id
 * Soft delete payment
 */
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id }
    });

    if (!payment || payment.isDeleted) {
      throw new AppError('Payment not found', 404);
    }

    await prisma.payment.update({
      where: { id: req.params.id },
      data: { isDeleted: true }
    });

    // Recalculate loan
    await recalculateLoan(payment.loanId, req.user?.id);

    await logAudit({
      entityId: payment.loanId,
      entityType: 'LOAN',
      action: 'PAYMENT_DELETE',
      details: `Payment #${req.params.id.slice(0, 6)} for ₹${decimalToNumber(payment.amountPaid)} removed`,
      userId: req.user?.id
    });

    res.json({ message: 'Payment deleted successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/payments/summary/by-date
 * Get payment summary grouped by date
 */
router.get('/summary/by-date', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { days = '7' } = req.query;
    const daysNum = parseInt(days as string);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);

    const payments = await prisma.payment.findMany({
      where: {
        isDeleted: false,
        paymentDate: { gte: startDate }
      },
      include: {
        modeSplits: true
      }
    });

    // Group by date
    const byDate: Record<string, { cash: number; upi: number; total: number }> = {};

    for (const payment of payments) {
      const dateKey = payment.paymentDate.toISOString().split('T')[0];
      
      if (!byDate[dateKey]) {
        byDate[dateKey] = { cash: 0, upi: 0, total: 0 };
      }

      for (const split of payment.modeSplits) {
        const amount = decimalToNumber(split.amount);
        if (split.mode === 'CASH') {
          byDate[dateKey].cash += amount;
        } else {
          byDate[dateKey].upi += amount;
        }
        byDate[dateKey].total += amount;
      }
    }

    const result = Object.entries(byDate)
      .map(([date, amounts]) => ({ date, ...amounts }))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
