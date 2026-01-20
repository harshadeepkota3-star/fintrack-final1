import { addWeeks, addMonths, addYears, parseISO, format, isBefore, startOfToday } from 'date-fns';
import { TenureType, EmiStatus, LoanStatus, EmiSchedule, Loan } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

/**
 * Calculate the end date of a loan based on start date and tenure
 */
export function calculateEndDate(
  startDate: string | Date,
  tenure: number,
  tenureType: TenureType
): Date {
  const start = typeof startDate === 'string' ? parseISO(startDate) : startDate;
  
  switch (tenureType) {
    case 'WEEKLY':
      return addWeeks(start, tenure);
    case 'MONTHLY':
      return addMonths(start, tenure);
    case 'YEARLY':
      return addYears(start, tenure);
    case 'ONE_TIME':
      return addMonths(start, 1);
    default:
      return start;
  }
}

/**
 * Generate EMI schedule entries for a new loan
 */
export interface GeneratedEmi {
  emiNumber: number;
  dueDate: Date;
  emiAmount: Decimal;
  principalComponent: Decimal;
  interestComponent: Decimal;
  paidPrincipal: Decimal;
  paidInterest: Decimal;
  balanceAmount: Decimal;
  status: EmiStatus;
}

export function generateEmiSchedule(
  startDate: string | Date,
  tenure: number,
  tenureType: TenureType,
  totalAmount: number,
  emiAmount: number
): GeneratedEmi[] {
  const schedule: GeneratedEmi[] = [];
  const start = typeof startDate === 'string' ? parseISO(startDate) : startDate;
  
  const totalPayable = emiAmount * tenure;
  const interestTotal = totalPayable - totalAmount;
  const principalPerEmi = totalAmount / tenure;
  const interestPerEmi = interestTotal / tenure;

  for (let i = 1; i <= tenure; i++) {
    let dueDate: Date;
    
    switch (tenureType) {
      case 'WEEKLY':
        dueDate = addWeeks(start, i);
        break;
      case 'MONTHLY':
        dueDate = addMonths(start, i);
        break;
      case 'YEARLY':
        dueDate = addYears(start, i);
        break;
      default:
        dueDate = addMonths(start, i);
    }

    schedule.push({
      emiNumber: i,
      dueDate,
      emiAmount: new Decimal(emiAmount),
      principalComponent: new Decimal(Number(principalPerEmi.toFixed(2))),
      interestComponent: new Decimal(Number(interestPerEmi.toFixed(2))),
      paidPrincipal: new Decimal(0),
      paidInterest: new Decimal(0),
      balanceAmount: new Decimal(emiAmount),
      status: 'PENDING'
    });
  }
  
  return schedule;
}

/**
 * Calculate overdue amount for a loan
 */
export function calculateOverdueAmount(
  schedule: Pick<EmiSchedule, 'status' | 'dueDate' | 'balanceAmount'>[]
): number {
  const today = startOfToday();
  
  return schedule
    .filter(emi => emi.status !== 'PAID' && isBefore(new Date(emi.dueDate), today))
    .reduce((sum, emi) => sum + Number(emi.balanceAmount), 0);
}

/**
 * Get aggregated loan status based on EMI schedule
 */
export function getAggregatedLoanStatus(
  currentStatus: LoanStatus,
  schedule: Pick<EmiSchedule, 'status' | 'dueDate'>[]
): LoanStatus {
  if (currentStatus === 'CLOSED' || currentStatus === 'DELETED') {
    return currentStatus;
  }

  const today = startOfToday();
  const unpaidOverdue = schedule.some(
    emi => emi.status !== 'PAID' && isBefore(new Date(emi.dueDate), today)
  );

  if (unpaidOverdue) return 'OVERDUE';

  const remaining = schedule.filter(emi => emi.status !== 'PAID').length;
  if (remaining <= 2 && remaining > 0) return 'ENDING_SOON';

  return 'ACTIVE';
}

/**
 * Round to 2 decimal places for financial calculations
 */
export function round2(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Convert Decimal to number for calculations
 */
export function decimalToNumber(value: Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') return value;
  return Number(value);
}
