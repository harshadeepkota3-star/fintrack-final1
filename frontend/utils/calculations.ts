
import { Loan, LoanType, TenureType, EmiScheduleEntry, EmiStatus, LoanStatus } from '../types';
import { addWeeks, addMonths, addYears, parseISO, format, isAfter, isBefore, startOfToday, isSameDay } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';

export const calculateEndDate = (startDate: string, tenure: number, type: TenureType): string => {
  const start = parseISO(startDate);
  let end: Date;
  switch (type) {
    case TenureType.WEEKLY: end = addWeeks(start, tenure); break;
    case TenureType.MONTHLY: end = addMonths(start, tenure); break;
    case TenureType.YEARLY: end = addYears(start, tenure); break;
    case TenureType.ONE_TIME: end = addMonths(start, 1); break;
    default: end = start;
  }
  return format(end, 'yyyy-MM-dd');
};

export const generateEmiSchedule = (
  loanId: string, 
  startDate: string, 
  tenure: number, 
  type: TenureType, 
  totalAmount: number,
  emiAmount: number
): EmiScheduleEntry[] => {
  const schedule: EmiScheduleEntry[] = [];
  const start = parseISO(startDate);
  
  const totalPayable = emiAmount * tenure;
  const interestTotal = totalPayable - totalAmount;
  const principalPerEmi = totalAmount / tenure;
  const interestPerEmi = interestTotal / tenure;

  for (let i = 1; i <= tenure; i++) {
    let dueDate: Date;
    switch (type) {
      case TenureType.WEEKLY: dueDate = addWeeks(start, i); break;
      case TenureType.MONTHLY: dueDate = addMonths(start, i); break;
      case TenureType.YEARLY: dueDate = addYears(start, i); break;
      default: dueDate = addMonths(start, i);
    }

    // Fix: Using correct property names from EmiScheduleEntry interface
    schedule.push({
      emi_id: uuidv4(),
      loan_id: loanId,
      emi_number: i,
      due_date: format(dueDate, 'yyyy-MM-dd'),
      emi_amount: emiAmount,
      paid_principal: 0,
      paid_interest: 0,
      balance_amount: emiAmount,
      principal_component: Number(principalPerEmi.toFixed(2)),
      interest_component: Number(interestPerEmi.toFixed(2)),
      status: EmiStatus.PENDING,
      last_updated_at: new Date().toISOString()
    });
  }
  return schedule;
};

export const getAggregatedLoanStatus = (loan: Loan): LoanStatus => {
  if (loan.loan_status === LoanStatus.CLOSED) return LoanStatus.CLOSED;
  
  const today = startOfToday();
  const unpaidOverdue = loan.schedule.some(e => 
    e.status !== EmiStatus.PAID && isBefore(parseISO(e.due_date), today)
  );

  if (unpaidOverdue) return LoanStatus.OVERDUE;

  const remaining = loan.schedule.filter(e => e.status !== EmiStatus.PAID).length;
  if (remaining <= 2 && remaining > 0) return LoanStatus.ENDING_SOON;

  return LoanStatus.ACTIVE;
};

export const calculateOverdueAmount = (loan: Loan): number => {
  const today = startOfToday();
  return loan.schedule
    .filter(e => e.status !== EmiStatus.PAID && isBefore(parseISO(e.due_date), today))
    .reduce((sum, e) => sum + e.balance_amount, 0);
};