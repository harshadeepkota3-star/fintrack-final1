
export enum LoanType {
  GROUP = 'Group',
  INDIVIDUAL = 'Individual',
  CATCHUP = 'Catchup'
}

export enum TenureType {
  WEEKLY = 'Weekly',
  MONTHLY = 'Monthly',
  YEARLY = 'Yearly',
  ONE_TIME = 'One-time'
}

export enum LoanStatus {
  ACTIVE = 'Active',
  CLOSED = 'Closed',
  DELETED = 'Deleted',
  OVERDUE = 'Overdue',
  ENDING_SOON = 'Ending Soon'
}

export enum EmiStatus {
  PENDING = 'Pending',
  PARTIAL = 'Partial',
  PAID = 'Paid',
  OVERDUE = 'Overdue'
}

export interface Town {
  town_id: string;
  town_name: string;
  created_date: string;
  status: 'Active' | 'Inactive' | 'Deleted';
}

export interface Borrower {
  borrower_id: string;
  full_name: string;
  parent_name: string;
  spouse_name?: string;
  age: number;
  phone_number: string;
  aadhaar_number: string;
  address: string;
  town_id: string;
  group_id: string | null;
  documents: string[];
  status: 'Active' | 'Inactive' | 'Deleted';
  created_date: string;
}

export interface Group {
  group_id: string;
  group_name: string;
  town_id: string;
  group_leader_id: string; 
  created_date: string;
  status: 'Active' | 'Inactive' | 'Deleted';
}

export interface EmiScheduleEntry {
  emi_id: string;
  loan_id: string;
  emi_number: number;
  due_date: string;
  emi_amount: number;
  principal_component: number;
  interest_component: number;
  paid_principal: number;
  paid_interest: number;
  balance_amount: number;
  status: EmiStatus;
  last_updated_at: string;
}

export interface Loan {
  loan_id: string;
  parent_loan_id?: string;
  loan_type: LoanType;
  borrower_id?: string;
  group_id?: string;
  lending_amount: number;
  emi_amount: number;
  tenure_value: number;
  tenure_type: TenureType;
  interest_amount: number;
  start_date: string;
  end_date: string;
  emi_count: number;
  loan_status: LoanStatus;
  created_date: string;
  schedule: EmiScheduleEntry[];
  distribution_ref?: Record<string, number>;
  joining_week?: number;
  upfront_paid?: number;
}

export interface PaymentModeSplit {
  mode: 'Cash' | 'UPI';
  amount: number;
}

export interface PaymentAllocation {
  allocation_id: string;
  payment_id: string;
  emi_id: string;
  principal_allocated: number;
  interest_allocated: number;
}

export interface Payment {
  payment_id: string;
  loan_id: string;
  payment_date: string;
  amount_paid: number;
  payment_type: 'REGULAR' | 'BULK' | 'CATCHUP';
  mode_splits: PaymentModeSplit[];
  collected_by: string;
  is_deleted: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  entity_id: string;
  action: string;
  timestamp: string;
  details: string;
}
