import { z } from 'zod';

// ============= AUTH =============
export const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required')
});

// ============= TOWN =============
export const createTownSchema = z.object({
  name: z.string().min(1, 'Town name is required').max(100)
});

export const updateTownSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional()
});

// ============= BORROWER =============
export const createBorrowerSchema = z.object({
  fullName: z.string().min(1, 'Full name is required').max(100),
  parentName: z.string().min(1, 'Parent name is required').max(100),
  spouseName: z.string().max(100).optional().nullable(),
  age: z.number().int().min(18, 'Must be at least 18 years old').max(100),
  phoneNumber: z.string().min(10).max(15),
  address: z.string().min(1, 'Address is required'),
  townId: z.string().uuid('Invalid town ID'),
  groupId: z.string().uuid().optional().nullable(),
  documents: z.array(z.string()).optional().default([])
});

export const updateBorrowerSchema = z.object({
  fullName: z.string().min(1).max(100).optional(),
  parentName: z.string().min(1).max(100).optional(),
  spouseName: z.string().max(100).optional().nullable(),
  age: z.number().int().min(18).max(100).optional(),
  phoneNumber: z.string().min(10).max(15).optional(),
  address: z.string().min(1).optional(),
  townId: z.string().uuid().optional(),
  groupId: z.string().uuid().optional().nullable(),
  documents: z.array(z.string()).optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional()
});

// ============= GROUP =============
export const createGroupSchema = z.object({
  name: z.string().min(1, 'Group name is required').max(100),
  townId: z.string().uuid('Invalid town ID'),
  leaderId: z.string().uuid('Invalid leader ID')
});

export const updateGroupSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  townId: z.string().uuid().optional(),
  leaderId: z.string().uuid().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE']).optional()
});

export const addMemberSchema = z.object({
  borrowerId: z.string().uuid('Invalid borrower ID')
});

// ============= LOAN =============
export const createLoanSchema = z.object({
  loanType: z.enum(['GROUP', 'INDIVIDUAL', 'CATCHUP']),
  borrowerId: z.string().uuid().optional().nullable(),
  groupId: z.string().uuid().optional().nullable(),
  lendingAmount: z.number().positive('Lending amount must be positive'),
  emiAmount: z.number().positive('EMI amount must be positive'),
  tenureValue: z.number().int().positive('Tenure must be positive'),
  tenureType: z.enum(['WEEKLY', 'MONTHLY', 'YEARLY', 'ONE_TIME']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
  parentLoanId: z.string().uuid().optional().nullable(),
  distributions: z.array(z.object({
    borrowerId: z.string().uuid(),
    amount: z.number().positive()
  })).optional()
}).refine(
  (data) => {
    if (data.loanType === 'GROUP') return !!data.groupId;
    if (data.loanType === 'INDIVIDUAL') return !!data.borrowerId;
    return true;
  },
  { message: 'Group loans require groupId, individual loans require borrowerId' }
);

// ============= CATCHUP =============
export const catchupSchema = z.object({
  parentLoanId: z.string().uuid('Invalid parent loan ID'),
  borrowerId: z.string().uuid('Invalid borrower ID'),
  amount: z.number().positive('Amount must be positive'),
  emi: z.number().positive('EMI must be positive'),
  joiningWeek: z.number().int().positive('Joining week must be positive')
});

// ============= PAYMENT =============
export const createPaymentSchema = z.object({
  loanId: z.string().uuid('Invalid loan ID'),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format'),
  amountPaid: z.number().positive('Amount must be positive'),
  paymentType: z.enum(['REGULAR', 'BULK', 'CATCHUP']),
  modeSplits: z.array(z.object({
    mode: z.enum(['CASH', 'UPI']),
    amount: z.number().positive()
  })).min(1, 'At least one payment mode required'),
  collectedBy: z.string().min(1, 'Collector name required')
});

// Type exports
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateTownInput = z.infer<typeof createTownSchema>;
export type UpdateTownInput = z.infer<typeof updateTownSchema>;
export type CreateBorrowerInput = z.infer<typeof createBorrowerSchema>;
export type UpdateBorrowerInput = z.infer<typeof updateBorrowerSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type CreateLoanInput = z.infer<typeof createLoanSchema>;
export type CatchupInput = z.infer<typeof catchupSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
