import { Router, Response, NextFunction } from 'express';
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { createLoanSchema, catchupSchema } from '../utils/validators.js';
import { logAudit } from '../services/auditService.js';
import { recalculateLoan, addCatchupToLoan } from '../services/loanService.js';
import { calculateEndDate, generateEmiSchedule, calculateOverdueAmount, getAggregatedLoanStatus, decimalToNumber } from '../utils/calculations.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/**
 * GET /api/loans
 * Get all loans with filters
 */
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, type, groupId, borrowerId, endingSoon } = req.query;

    const where: any = {
      loanStatus: { not: 'DELETED' }
    };

    if (status) where.loanStatus = status;
    if (type) where.loanType = type;
    if (groupId) where.groupId = groupId;
    if (borrowerId) where.borrowerId = borrowerId;

    const loans = await prisma.loan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        group: { select: { id: true, name: true } },
        borrower: { select: { id: true, fullName: true, phoneNumber: true } },
        schedule: { orderBy: { emiNumber: 'asc' } },
        _count: {
          select: { payments: { where: { isDeleted: false } } }
        }
      }
    });

    // Add computed fields
    const enrichedLoans = loans.map(loan => {
      const overdueAmount = calculateOverdueAmount(loan.schedule);
      const aggregatedStatus = getAggregatedLoanStatus(loan.loanStatus, loan.schedule);
      
      // Calculate collected amounts
      let principalCollected = 0;
      let interestCollected = 0;
      
      for (const emi of loan.schedule) {
        principalCollected += decimalToNumber(emi.paidPrincipal);
        interestCollected += decimalToNumber(emi.paidInterest);
      }

      return {
        ...loan,
        overdueAmount,
        aggregatedStatus,
        principalCollected,
        interestCollected,
        totalCollected: principalCollected + interestCollected
      };
    });

    // Filter ending soon if requested
    if (endingSoon === 'true') {
      const filtered = enrichedLoans.filter(l => l.aggregatedStatus === 'ENDING_SOON');
      return res.json(filtered);
    }

    res.json(enrichedLoans);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/loans/:id
 * Get single loan with full details
 */
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const loan = await prisma.loan.findUnique({
      where: { id: req.params.id },
      include: {
        group: {
          include: {
            leader: { select: { fullName: true, phoneNumber: true } },
            members: {
              where: { status: { not: 'DELETED' } },
              select: { id: true, fullName: true, phoneNumber: true }
            }
          }
        },
        borrower: true,
        schedule: {
          orderBy: { emiNumber: 'asc' },
          include: {
            allocations: {
              include: {
                payment: { select: { paymentDate: true, paymentType: true } }
              }
            }
          }
        },
        payments: {
          where: { isDeleted: false },
          orderBy: { paymentDate: 'desc' },
          include: { modeSplits: true }
        },
        distributions: {
          include: {
            borrower: { select: { fullName: true, phoneNumber: true } }
          }
        },
        parentLoan: { select: { id: true, lendingAmount: true } },
        childLoans: { select: { id: true, lendingAmount: true } }
      }
    });

    if (!loan || loan.loanStatus === 'DELETED') {
      throw new AppError('Loan not found', 404);
    }

    // Calculate performance metrics
    const overdueAmount = calculateOverdueAmount(loan.schedule);
    const aggregatedStatus = getAggregatedLoanStatus(loan.loanStatus, loan.schedule);
    
    let principalCollected = 0;
    let interestCollected = 0;
    let cashCollected = 0;
    let upiCollected = 0;
    
    for (const emi of loan.schedule) {
      principalCollected += decimalToNumber(emi.paidPrincipal);
      interestCollected += decimalToNumber(emi.paidInterest);
    }

    for (const payment of loan.payments) {
      for (const split of payment.modeSplits) {
        if (split.mode === 'CASH') cashCollected += decimalToNumber(split.amount);
        else upiCollected += decimalToNumber(split.amount);
      }
    }

    const performance = {
      overdueAmount,
      aggregatedStatus,
      principalCollected,
      interestCollected,
      totalCollected: principalCollected + interestCollected,
      cashCollected,
      upiCollected,
      totalOutstanding: decimalToNumber(loan.lendingAmount) + decimalToNumber(loan.interestAmount) - principalCollected - interestCollected
    };

    res.json({ ...loan, performance });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/loans
 * Create new loan
 */
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = createLoanSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    const data = validation.data;

    // Validate references
    if (data.loanType === 'GROUP' && data.groupId) {
      const group = await prisma.group.findUnique({
        where: { id: data.groupId }
      });
      if (!group || group.status === 'DELETED') {
        throw new AppError('Group not found', 404);
      }
    }

    if (data.loanType === 'INDIVIDUAL' && data.borrowerId) {
      const borrower = await prisma.borrower.findUnique({
        where: { id: data.borrowerId }
      });
      if (!borrower || borrower.status === 'DELETED') {
        throw new AppError('Borrower not found', 404);
      }
    }

    // Calculate loan details
    const interestAmount = (data.emiAmount * data.tenureValue) - data.lendingAmount;
    const endDate = calculateEndDate(data.startDate, data.tenureValue, data.tenureType);
    const schedule = generateEmiSchedule(
      data.startDate,
      data.tenureValue,
      data.tenureType,
      data.lendingAmount,
      data.emiAmount
    );

    // Create loan with schedule
    const loan = await prisma.loan.create({
      data: {
        loanType: data.loanType,
        borrowerId: data.borrowerId || null,
        groupId: data.groupId || null,
        parentLoanId: data.parentLoanId || null,
        lendingAmount: new Decimal(data.lendingAmount),
        emiAmount: new Decimal(data.emiAmount),
        tenureValue: data.tenureValue,
        tenureType: data.tenureType,
        interestAmount: new Decimal(interestAmount),
        startDate: new Date(data.startDate),
        endDate,
        emiCount: data.tenureValue,
        loanStatus: 'ACTIVE',
        schedule: {
          create: schedule.map(emi => ({
            emiNumber: emi.emiNumber,
            dueDate: emi.dueDate,
            emiAmount: emi.emiAmount,
            principalComponent: emi.principalComponent,
            interestComponent: emi.interestComponent,
            paidPrincipal: emi.paidPrincipal,
            paidInterest: emi.paidInterest,
            balanceAmount: emi.balanceAmount,
            status: emi.status
          }))
        },
        distributions: data.distributions ? {
          create: data.distributions.map(d => ({
            borrowerId: d.borrowerId,
            amount: new Decimal(d.amount)
          }))
        } : undefined
      },
      include: {
        group: { select: { id: true, name: true } },
        borrower: { select: { id: true, fullName: true } },
        schedule: { orderBy: { emiNumber: 'asc' } },
        distributions: true
      }
    });

    await logAudit({
      entityId: loan.id,
      entityType: 'LOAN',
      action: 'LOAN_CREATE',
      details: `Loan of ₹${data.lendingAmount} (EMI: ₹${data.emiAmount}) deployed`,
      userId: req.user?.id
    });

    res.status(201).json(loan);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/loans/catchup
 * Add catchup borrower to existing group loan
 */
router.post('/catchup', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const validation = catchupSchema.safeParse(req.body);
    if (!validation.success) {
      throw new AppError(validation.error.errors[0].message, 400);
    }

    await addCatchupToLoan({
      ...validation.data,
      userId: req.user?.id
    });

    // Fetch updated loan
    const loan = await prisma.loan.findUnique({
      where: { id: validation.data.parentLoanId },
      include: {
        group: { select: { id: true, name: true } },
        schedule: { orderBy: { emiNumber: 'asc' } },
        distributions: {
          include: { borrower: { select: { fullName: true } } }
        }
      }
    });

    res.json(loan);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /api/loans/:id/recalculate
 * Force recalculation of loan EMI statuses
 */
router.post('/:id/recalculate', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const loan = await prisma.loan.findUnique({
      where: { id: req.params.id }
    });

    if (!loan || loan.loanStatus === 'DELETED') {
      throw new AppError('Loan not found', 404);
    }

    await recalculateLoan(req.params.id, req.user?.id);

    // Return updated loan
    const updated = await prisma.loan.findUnique({
      where: { id: req.params.id },
      include: {
        schedule: { orderBy: { emiNumber: 'asc' } }
      }
    });

    res.json(updated);
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /api/loans/:id
 * Soft delete loan
 */
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.loan.findUnique({
      where: { id: req.params.id }
    });

    if (!existing || existing.loanStatus === 'DELETED') {
      throw new AppError('Loan not found', 404);
    }

    await prisma.$transaction([
      prisma.loan.update({
        where: { id: req.params.id },
        data: { loanStatus: 'DELETED' }
      }),
      prisma.payment.updateMany({
        where: { loanId: req.params.id },
        data: { isDeleted: true }
      })
    ]);

    await logAudit({
      entityId: req.params.id,
      entityType: 'LOAN',
      action: 'LOAN_DELETE',
      details: `Loan marked as deleted`,
      userId: req.user?.id
    });

    res.json({ message: 'Loan deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
