import prisma from '../utils/prisma.js';
import { Decimal } from '@prisma/client/runtime/library';
import { EmiStatus, LoanStatus, PaymentType } from '@prisma/client';
import { logAudit } from './auditService.js';
import { round2, decimalToNumber } from '../utils/calculations.js';

/**
 * Recalculate loan EMI statuses based on payments
 * This is the FIFO allocation logic - pays interest first, then principal
 */
export async function recalculateLoan(loanId: string, userId?: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Get loan with schedule
    const loan = await tx.loan.findUnique({
      where: { id: loanId },
      include: { schedule: { orderBy: { emiNumber: 'asc' } } }
    });

    if (!loan) throw new Error('Loan not found');

    // Reset all EMIs
    for (const emi of loan.schedule) {
      await tx.emiSchedule.update({
        where: { id: emi.id },
        data: {
          paidPrincipal: new Decimal(0),
          paidInterest: new Decimal(0),
          balanceAmount: emi.emiAmount,
          status: 'PENDING',
          lastUpdatedAt: loan.createdAt
        }
      });
    }

    // Delete existing allocations for this loan's EMIs
    const emiIds = loan.schedule.map(e => e.id);
    await tx.paymentAllocation.deleteMany({
      where: { emiId: { in: emiIds } }
    });

    // Get all valid (non-deleted) payments for this loan, ordered by date
    const payments = await tx.payment.findMany({
      where: { loanId, isDeleted: false },
      orderBy: { paymentDate: 'asc' }
    });

    // Re-fetch EMIs after reset
    const emis = await tx.emiSchedule.findMany({
      where: { loanId },
      orderBy: { emiNumber: 'asc' }
    });

    // Apply each payment using FIFO allocation
    for (const payment of payments) {
      let remaining = decimalToNumber(payment.amountPaid);

      for (const emi of emis) {
        if (remaining <= 0) break;
        if (emi.status === 'PAID') continue;

        const emiRemainingInterest = round2(
          decimalToNumber(emi.interestComponent) - decimalToNumber(emi.paidInterest)
        );
        const emiRemainingPrincipal = round2(
          decimalToNumber(emi.principalComponent) - decimalToNumber(emi.paidPrincipal)
        );

        let interestAllocated = 0;
        let principalAllocated = 0;

        // Pay interest first
        if (remaining > 0 && emiRemainingInterest > 0) {
          interestAllocated = Math.min(remaining, emiRemainingInterest);
          remaining = round2(remaining - interestAllocated);
        }

        // Then pay principal
        if (remaining > 0 && emiRemainingPrincipal > 0) {
          principalAllocated = Math.min(remaining, emiRemainingPrincipal);
          remaining = round2(remaining - principalAllocated);
        }

        if (interestAllocated > 0 || principalAllocated > 0) {
          const newPaidInterest = round2(decimalToNumber(emi.paidInterest) + interestAllocated);
          const newPaidPrincipal = round2(decimalToNumber(emi.paidPrincipal) + principalAllocated);
          const newBalance = round2(
            decimalToNumber(emi.emiAmount) - newPaidPrincipal - newPaidInterest
          );

          const newStatus: EmiStatus = newBalance <= 0.01 ? 'PAID' : 'PARTIAL';

          // Update EMI in-memory for subsequent iterations
          emi.paidInterest = new Decimal(newPaidInterest);
          emi.paidPrincipal = new Decimal(newPaidPrincipal);
          emi.balanceAmount = new Decimal(newBalance);
          emi.status = newStatus;

          // Update EMI in database
          await tx.emiSchedule.update({
            where: { id: emi.id },
            data: {
              paidInterest: new Decimal(newPaidInterest),
              paidPrincipal: new Decimal(newPaidPrincipal),
              balanceAmount: new Decimal(newBalance),
              status: newStatus,
              lastUpdatedAt: payment.createdAt
            }
          });

          // Create allocation record
          await tx.paymentAllocation.create({
            data: {
              paymentId: payment.id,
              emiId: emi.id,
              principalAllocated: new Decimal(principalAllocated),
              interestAllocated: new Decimal(interestAllocated)
            }
          });
        }
      }
    }

    // Update loan status based on EMI statuses
    const updatedEmis = await tx.emiSchedule.findMany({
      where: { loanId }
    });

    const allPaid = updatedEmis.every(e => e.status === 'PAID');
    
    if (loan.loanStatus !== 'DELETED') {
      await tx.loan.update({
        where: { id: loanId },
        data: {
          loanStatus: allPaid ? 'CLOSED' : 'ACTIVE'
        }
      });
    }
  });
}

/**
 * Add a catchup borrower to an existing group loan
 */
export async function addCatchupToLoan(params: {
  parentLoanId: string;
  borrowerId: string;
  amount: number;
  emi: number;
  joiningWeek: number;
  userId?: string;
}): Promise<void> {
  const { parentLoanId, borrowerId, amount, emi, joiningWeek, userId } = params;

  await prisma.$transaction(async (tx) => {
    // Get parent loan
    const parent = await tx.loan.findUnique({
      where: { id: parentLoanId },
      include: { schedule: true }
    });

    if (!parent) throw new Error('Parent loan not found');
    if (!parent.groupId) throw new Error('Catchup only works with group loans');

    const borrower = await tx.borrower.findUnique({
      where: { id: borrowerId }
    });

    if (!borrower) throw new Error('Borrower not found');

    // Calculate values
    const missedEmis = joiningWeek - 1;
    const upfrontAmount = missedEmis * emi;
    const totalInterestAdded = (emi * parent.tenureValue) - amount;

    // Update parent loan financials
    const newLendingAmount = decimalToNumber(parent.lendingAmount) + amount;
    const newInterestAmount = decimalToNumber(parent.interestAmount) + totalInterestAdded;
    const newEmiAmount = decimalToNumber(parent.emiAmount) + emi;

    await tx.loan.update({
      where: { id: parentLoanId },
      data: {
        lendingAmount: new Decimal(newLendingAmount),
        interestAmount: new Decimal(newInterestAmount),
        emiAmount: new Decimal(newEmiAmount)
      }
    });

    // Add distribution record
    await tx.loanDistribution.upsert({
      where: {
        loanId_borrowerId: { loanId: parentLoanId, borrowerId }
      },
      update: { amount: new Decimal(amount) },
      create: {
        loanId: parentLoanId,
        borrowerId,
        amount: new Decimal(amount)
      }
    });

    // Update EMI schedule
    const extraPrincipalPerEmi = amount / parent.tenureValue;
    const extraInterestPerEmi = totalInterestAdded / parent.tenureValue;

    for (const scheduleEmi of parent.schedule) {
      const newEmiAmount = decimalToNumber(scheduleEmi.emiAmount) + emi;
      const newPrincipalComponent = round2(
        decimalToNumber(scheduleEmi.principalComponent) + extraPrincipalPerEmi
      );
      const newInterestComponent = round2(
        decimalToNumber(scheduleEmi.interestComponent) + extraInterestPerEmi
      );
      const newBalance = decimalToNumber(scheduleEmi.balanceAmount) + emi;

      await tx.emiSchedule.update({
        where: { id: scheduleEmi.id },
        data: {
          emiAmount: new Decimal(newEmiAmount),
          principalComponent: new Decimal(newPrincipalComponent),
          interestComponent: new Decimal(newInterestComponent),
          balanceAmount: new Decimal(newBalance),
          status: scheduleEmi.status === 'PAID' ? 'PARTIAL' : scheduleEmi.status
        }
      });
    }

    // Assign borrower to group
    await tx.borrower.update({
      where: { id: borrowerId },
      data: { groupId: parent.groupId }
    });

    // Record upfront payment if applicable
    if (upfrontAmount > 0) {
      const newPayment = await tx.payment.create({
        data: {
          loanId: parentLoanId,
          paymentDate: new Date(),
          amountPaid: new Decimal(upfrontAmount),
          paymentType: 'CATCHUP',
          collectedBy: 'System',
          isDeleted: false,
          modeSplits: {
            create: {
              mode: 'CASH',
              amount: new Decimal(upfrontAmount)
            }
          }
        }
      });
    }

    // Log audit
    await logAudit({
      entityId: parentLoanId,
      entityType: 'LOAN',
      action: 'CATCHUP_MERGE',
      details: `Participant ${borrower.fullName} merged with ₹${upfrontAmount} upfront`,
      userId
    });
  });

  // Recalculate loan after all changes
  await recalculateLoan(parentLoanId, userId);
}
