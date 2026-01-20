import { Router, Response, NextFunction } from 'express';
import prisma from '../utils/prisma.js';
import { AuthRequest } from '../middleware/auth.js';
import { calculateOverdueAmount, decimalToNumber, getAggregatedLoanStatus } from '../utils/calculations.js';
import { startOfToday, isBefore, parseISO, format, addDays, isSameDay } from 'date-fns';

const router = Router();

/**
 * GET /api/dashboard/stats
 * Get all dashboard statistics
 */
router.get('/stats', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const today = startOfToday();

    // Get all non-deleted data
    const [loans, payments, allocations, towns, groups, borrowers] = await Promise.all([
      prisma.loan.findMany({
        where: { loanStatus: { not: 'DELETED' } },
        include: { schedule: true }
      }),
      prisma.payment.findMany({
        where: { isDeleted: false },
        include: { modeSplits: true }
      }),
      prisma.paymentAllocation.findMany({
        include: {
          payment: { select: { isDeleted: true } }
        }
      }),
      prisma.town.findMany({ where: { status: { not: 'DELETED' } } }),
      prisma.group.findMany({ where: { status: { not: 'DELETED' } } }),
      prisma.borrower.findMany({ where: { status: { not: 'DELETED' } } })
    ]);

    // Financial calculations
    let principalLent = 0;
    let interestExpected = 0;
    let principalCollected = 0;
    let interestCollected = 0;
    let totalOverdue = 0;
    let overduePrincipal = 0;
    let overdueInterest = 0;
    let cashTotal = 0;
    let upiTotal = 0;

    // Calculate from loans
    for (const loan of loans) {
      principalLent += decimalToNumber(loan.lendingAmount);
      interestExpected += decimalToNumber(loan.interestAmount);

      for (const emi of loan.schedule) {
        if (emi.status !== 'PAID' && isBefore(new Date(emi.dueDate), today)) {
          const unpaidP = Math.max(0, decimalToNumber(emi.principalComponent) - decimalToNumber(emi.paidPrincipal));
          const unpaidI = Math.max(0, decimalToNumber(emi.interestComponent) - decimalToNumber(emi.paidInterest));
          overduePrincipal += unpaidP;
          overdueInterest += unpaidI;
          totalOverdue += (unpaidP + unpaidI);
        }
      }
    }

    // Calculate from allocations (only from non-deleted payments)
    for (const alloc of allocations) {
      if (!alloc.payment.isDeleted) {
        principalCollected += decimalToNumber(alloc.principalAllocated);
        interestCollected += decimalToNumber(alloc.interestAllocated);
      }
    }

    // Calculate payment mode totals
    for (const payment of payments) {
      for (const split of payment.modeSplits) {
        if (split.mode === 'CASH') {
          cashTotal += decimalToNumber(split.amount);
        } else {
          upiTotal += decimalToNumber(split.amount);
        }
      }
    }

    // Entity counts
    const counts = {
      towns: {
        total: towns.length,
        active: towns.filter(t => t.status === 'ACTIVE').length,
        inactive: towns.filter(t => t.status === 'INACTIVE').length
      },
      groups: {
        total: groups.length,
        active: groups.filter(g => g.status === 'ACTIVE').length,
        inactive: groups.filter(g => g.status === 'INACTIVE').length
      },
      borrowers: {
        total: borrowers.length,
        active: borrowers.filter(b => b.status === 'ACTIVE').length,
        inactive: borrowers.filter(b => b.status === 'INACTIVE').length
      },
      loans: {
        total: loans.length,
        active: loans.filter(l => ['ACTIVE', 'OVERDUE', 'ENDING_SOON'].includes(l.loanStatus)).length,
        closed: loans.filter(l => l.loanStatus === 'CLOSED').length
      }
    };

    // Overdue groups
    const overdueGroupLoans = loans
      .filter(l => l.groupId && calculateOverdueAmount(l.schedule) > 0)
      .map(loan => ({
        loanId: loan.id,
        groupId: loan.groupId,
        overdueAmount: calculateOverdueAmount(loan.schedule)
      }));

    // Get group names for overdue loans
    const overdueGroups = await prisma.group.findMany({
      where: {
        id: { in: overdueGroupLoans.map(l => l.groupId!).filter(Boolean) }
      },
      select: { id: true, name: true }
    });

    const overdueGroupsWithNames = overdueGroupLoans.map(loan => ({
      ...loan,
      groupName: overdueGroups.find(g => g.id === loan.groupId)?.name || 'Unknown'
    }));

    const totalLent = principalLent + interestExpected;
    const totalCollected = principalCollected + interestCollected;
    const totalOutstanding = totalLent - totalCollected;
    const outstandingPrincipal = principalLent - principalCollected;
    const outstandingInterest = interestExpected - interestCollected;
    const recoveryRate = totalLent > 0 ? (totalCollected / totalLent) * 100 : 0;

    res.json({
      financial: {
        principalLent,
        interestExpected,
        totalLent,
        principalCollected,
        interestCollected,
        totalCollected,
        outstandingPrincipal,
        outstandingInterest,
        totalOutstanding,
        recoveryRate: Number(recoveryRate.toFixed(2))
      },
      risk: {
        totalOverdue,
        overduePrincipal,
        overdueInterest,
        overdueGroups: overdueGroupsWithNames
      },
      paymentModes: {
        cash: cashTotal,
        upi: upiTotal,
        total: cashTotal + upiTotal
      },
      counts
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/dashboard/emi-tracker
 * Get EMIs for the tracker page
 */
router.get('/emi-tracker', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { date, status } = req.query;
    const today = startOfToday();
    const selectedDate = date ? parseISO(date as string) : today;

    const loans = await prisma.loan.findMany({
      where: { loanStatus: { not: 'DELETED' } },
      include: {
        schedule: true,
        group: {
          include: {
            leader: { select: { phoneNumber: true } }
          }
        },
        borrower: { select: { fullName: true, phoneNumber: true } }
      }
    });

    // Flatten EMIs with owner info
    const allEmis: any[] = [];

    for (const loan of loans) {
      const ownerName = loan.loanType === 'GROUP' 
        ? loan.group?.name || 'Unknown Group'
        : loan.borrower?.fullName || 'Unknown Borrower';
      
      const contact = loan.loanType === 'GROUP'
        ? loan.group?.leader?.phoneNumber || 'N/A'
        : loan.borrower?.phoneNumber || 'N/A';

      for (const emi of loan.schedule) {
        allEmis.push({
          emiId: emi.id,
          loanId: loan.id,
          emiNumber: emi.emiNumber,
          dueDate: format(new Date(emi.dueDate), 'yyyy-MM-dd'),
          emiAmount: decimalToNumber(emi.emiAmount),
          balanceAmount: decimalToNumber(emi.balanceAmount),
          status: emi.status,
          lastUpdatedAt: emi.lastUpdatedAt.toISOString(),
          ownerName,
          contact,
          loanType: loan.loanType,
          lendingAmount: decimalToNumber(loan.lendingAmount)
        });
      }
    }

    // Calculate stats
    const overdue = allEmis.filter(e => e.status !== 'PAID' && isBefore(parseISO(e.dueDate), today));
    const todayPending = allEmis.filter(e => e.status !== 'PAID' && isSameDay(parseISO(e.dueDate), today));
    const tomorrowPending = allEmis.filter(e => e.status !== 'PAID' && isSameDay(parseISO(e.dueDate), addDays(today, 1)));
    const paidToday = allEmis.filter(e => e.status === 'PAID' && isSameDay(parseISO(e.lastUpdatedAt), today));

    // Filter based on query params
    let filteredEmis = allEmis;
    if (status === 'overdue') {
      filteredEmis = overdue;
    } else if (status === 'paid') {
      filteredEmis = allEmis.filter(e => 
        e.status === 'PAID' && isSameDay(parseISO(e.lastUpdatedAt), selectedDate)
      );
    } else {
      // pending for specific date
      filteredEmis = allEmis.filter(e => 
        e.status !== 'PAID' && isSameDay(parseISO(e.dueDate), selectedDate)
      );
    }

    res.json({
      stats: {
        overdue: {
          count: overdue.length,
          amount: overdue.reduce((s, e) => s + e.balanceAmount, 0)
        },
        todayPending: {
          count: todayPending.length,
          amount: todayPending.reduce((s, e) => s + e.balanceAmount, 0)
        },
        tomorrowPending: {
          count: tomorrowPending.length,
          amount: tomorrowPending.reduce((s, e) => s + e.balanceAmount, 0)
        },
        paidToday: {
          count: paidToday.length,
          amount: paidToday.reduce((s, e) => s + (e.emiAmount - e.balanceAmount), 0)
        }
      },
      emis: filteredEmis.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /api/dashboard/collections-chart
 * Get collections data for charts
 */
router.get('/collections-chart', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { days = '7' } = req.query;
    const daysNum = parseInt(days as string);
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - daysNum);

    const payments = await prisma.payment.findMany({
      where: {
        isDeleted: false,
        paymentDate: { gte: startDate }
      }
    });

    // Group by date
    const byDate: Record<string, number> = {};

    for (const payment of payments) {
      const dateKey = format(new Date(payment.paymentDate), 'dd MMM');
      byDate[dateKey] = (byDate[dateKey] || 0) + decimalToNumber(payment.amountPaid);
    }

    const result = Object.entries(byDate)
      .map(([date, amount]) => ({ date, amount }))
      .slice(-7);

    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
