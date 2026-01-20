/**
 * FinTrack API Data Store
 * This replaces the localStorage-based dataStore with real API calls
 * 
 * IMPORTANT: This file maintains the SAME interface as the old dataStore
 * so your existing components work with minimal changes
 */

import { Town, Group, Loan, Borrower, Payment, AuditLog, LoanStatus, EmiStatus, PaymentAllocation, PaymentModeSplit } from '../types';

// API Configuration
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
const TOKEN_KEY = 'fintrack_auth_token';

// ============= TOKEN MANAGEMENT =============
function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// ============= API REQUEST HELPER =============
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  if (response.status === 401) {
    clearToken();
    window.location.href = '/#/login';
    throw new Error('Session expired');
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || error.message || `HTTP ${response.status}`);
  }

  return response.json();
}

// ============= CACHE FOR SYNC-LIKE BEHAVIOR =============
interface AppDataV3 {
  towns: Town[];
  groups: Group[];
  loans: Loan[];
  borrowers: Borrower[];
  payments: Payment[];
  allocations: PaymentAllocation[];
  auditLogs: AuditLog[];
}

let dataCache: AppDataV3 = {
  towns: [],
  groups: [],
  loans: [],
  borrowers: [],
  payments: [],
  allocations: [],
  auditLogs: []
};

let cacheLoaded = false;
let cachePromise: Promise<void> | null = null;

// ============= DATA STORE =============
export const dataStore = {
  // ===== AUTH =====
  isAuthenticated: (): boolean => {
    return !!getToken();
  },

  login: async (username: string, password: string): Promise<boolean> => {
    try {
      const result = await apiRequest<{ token: string; user: any }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      setToken(result.token);
      await dataStore.refreshCache();
      return true;
    } catch (error) {
      console.error('Login failed:', error);
      return false;
    }
  },

  logout: (): void => {
    apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    clearToken();
    cacheLoaded = false;
    dataCache = {
      towns: [], groups: [], loans: [], borrowers: [],
      payments: [], allocations: [], auditLogs: []
    };
  },

  // ===== CACHE MANAGEMENT =====
  refreshCache: async (): Promise<void> => {
    if (cachePromise) return cachePromise;
    
    cachePromise = (async () => {
      try {
        const [towns, groups, loans, borrowers, paymentsRes, auditRes] = await Promise.all([
          apiRequest<any[]>('/towns'),
          apiRequest<any[]>('/groups'),
          apiRequest<any[]>('/loans'),
          apiRequest<any[]>('/borrowers'),
          apiRequest<{ payments: any[]; total: number }>('/payments?limit=10000'),
          apiRequest<{ logs: any[]; total: number }>('/audit?limit=10000')
        ]);

        dataCache = {
          towns: towns.map(t => ({
            town_id: t.id,
            town_name: t.name,
            status: t.status === 'ACTIVE' ? 'Active' : t.status === 'INACTIVE' ? 'Inactive' : 'Deleted',
            created_date: t.createdAt
          })),
          groups: groups.map(g => ({
            group_id: g.id,
            group_name: g.name,
            town_id: g.townId,
            group_leader_id: g.leaderId,
            status: g.status === 'ACTIVE' ? 'Active' : g.status === 'INACTIVE' ? 'Inactive' : 'Deleted',
            created_date: g.createdAt
          })),
          loans: loans.map(l => ({
            loan_id: l.id,
            parent_loan_id: l.parentLoanId,
            loan_type: l.loanType === 'GROUP' ? 'Group' : l.loanType === 'INDIVIDUAL' ? 'Individual' : 'Catchup',
            borrower_id: l.borrowerId,
            group_id: l.groupId,
            lending_amount: Number(l.lendingAmount),
            emi_amount: Number(l.emiAmount),
            tenure_value: l.tenureValue,
            tenure_type: l.tenureType === 'WEEKLY' ? 'Weekly' : l.tenureType === 'MONTHLY' ? 'Monthly' : l.tenureType === 'YEARLY' ? 'Yearly' : 'One-time',
            interest_amount: Number(l.interestAmount),
            start_date: l.startDate?.split('T')[0],
            end_date: l.endDate?.split('T')[0],
            emi_count: l.emiCount,
            loan_status: l.loanStatus === 'ACTIVE' ? LoanStatus.ACTIVE : l.loanStatus === 'CLOSED' ? LoanStatus.CLOSED : l.loanStatus === 'DELETED' ? LoanStatus.DELETED : l.loanStatus === 'OVERDUE' ? LoanStatus.OVERDUE : LoanStatus.ENDING_SOON,
            created_date: l.createdAt,
            schedule: (l.schedule || []).map((e: any) => ({
              emi_id: e.id,
              loan_id: l.id,
              emi_number: e.emiNumber,
              due_date: e.dueDate?.split('T')[0],
              emi_amount: Number(e.emiAmount),
              principal_component: Number(e.principalComponent),
              interest_component: Number(e.interestComponent),
              paid_principal: Number(e.paidPrincipal),
              paid_interest: Number(e.paidInterest),
              balance_amount: Number(e.balanceAmount),
              status: e.status === 'PAID' ? EmiStatus.PAID : e.status === 'PARTIAL' ? EmiStatus.PARTIAL : EmiStatus.PENDING,
              last_updated_at: e.lastUpdatedAt
            })),
            distribution_ref: (l.distributions || []).reduce((acc: any, d: any) => {
              acc[d.borrowerId] = Number(d.amount);
              return acc;
            }, {})
          })),
          borrowers: borrowers.map(b => ({
            borrower_id: b.id,
            full_name: b.fullName,
            parent_name: b.parentName,
            spouse_name: b.spouseName,
            age: b.age,
            phone_number: b.phoneNumber,
            address: b.address,
            town_id: b.townId,
            group_id: b.groupId,
            documents: b.documents || [],
            status: b.status === 'ACTIVE' ? 'Active' : b.status === 'INACTIVE' ? 'Inactive' : 'Deleted',
            created_date: b.createdAt
          })),
          payments: (paymentsRes.payments || []).map(p => ({
            payment_id: p.id,
            loan_id: p.loanId,
            payment_date: p.paymentDate?.split('T')[0],
            amount_paid: Number(p.amountPaid),
            payment_type: p.paymentType,
            mode_splits: (p.modeSplits || []).map((s: any) => ({
              mode: s.mode === 'CASH' ? 'Cash' : 'UPI',
              amount: Number(s.amount)
            })),
            collected_by: p.collectedBy,
            is_deleted: p.isDeleted,
            created_at: p.createdAt
          })),
          allocations: [],
          auditLogs: (auditRes.logs || []).map(a => ({
            id: a.id,
            entity_id: a.entityId,
            action: a.action,
            timestamp: a.timestamp,
            details: a.details
          }))
        };

        cacheLoaded = true;
      } catch (error) {
        console.error('Failed to refresh cache:', error);
      } finally {
        cachePromise = null;
      }
    })();
    
    return cachePromise;
  },

  get: (): AppDataV3 => {
    if (!cacheLoaded && dataStore.isAuthenticated()) {
      dataStore.refreshCache();
    }
    return dataCache;
  },

  save: (data: AppDataV3): void => {
    console.warn('dataStore.save() is deprecated with API backend');
  },

  log: (entityId: string, action: string, details: string): void => {
    console.log(`[Audit] ${action}: ${details}`);
  },

  // ===== TOWNS =====
  addTown: async (name: string): Promise<void> => {
    await apiRequest('/towns', {
      method: 'POST',
      body: JSON.stringify({ name })
    });
    await dataStore.refreshCache();
  },

  // ===== BORROWERS =====
  addBorrower: async (borrower: Omit<Borrower, 'borrower_id' | 'created_date'>): Promise<void> => {
    await apiRequest('/borrowers', {
      method: 'POST',
      body: JSON.stringify({
        fullName: borrower.full_name,
        parentName: borrower.parent_name,
        spouseName: borrower.spouse_name,
        age: borrower.age,
        phoneNumber: borrower.phone_number,
        address: borrower.address,
        townId: borrower.town_id,
        groupId: borrower.group_id,
        documents: borrower.documents
      })
    });
    await dataStore.refreshCache();
  },

  updateBorrower: async (id: string, updates: Partial<Borrower>): Promise<void> => {
    const mapped: any = {};
    if (updates.full_name) mapped.fullName = updates.full_name;
    if (updates.parent_name) mapped.parentName = updates.parent_name;
    if (updates.spouse_name !== undefined) mapped.spouseName = updates.spouse_name;
    if (updates.age) mapped.age = updates.age;
    if (updates.phone_number) mapped.phoneNumber = updates.phone_number;
    if (updates.address) mapped.address = updates.address;
    if (updates.town_id) mapped.townId = updates.town_id;
    if (updates.group_id !== undefined) mapped.groupId = updates.group_id;
    if (updates.status) mapped.status = updates.status === 'Active' ? 'ACTIVE' : updates.status === 'Inactive' ? 'INACTIVE' : 'DELETED';

    await apiRequest(`/borrowers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(mapped)
    });
    await dataStore.refreshCache();
  },

  // ===== GROUPS =====
  addGroup: async (group: Omit<Group, 'group_id' | 'created_date' | 'status'>): Promise<void> => {
    await apiRequest('/groups', {
      method: 'POST',
      body: JSON.stringify({
        name: group.group_name,
        townId: group.town_id,
        leaderId: group.group_leader_id
      })
    });
    await dataStore.refreshCache();
  },

  addMemberToGroup: async (groupId: string, borrowerId: string): Promise<void> => {
    await apiRequest(`/groups/${groupId}/members`, {
      method: 'POST',
      body: JSON.stringify({ borrowerId })
    });
    await dataStore.refreshCache();
  },

  removeMemberFromGroup: async (groupId: string, borrowerId: string): Promise<void> => {
    await apiRequest(`/groups/${groupId}/members/${borrowerId}`, {
      method: 'DELETE'
    });
    await dataStore.refreshCache();
  },

  // ===== LOANS =====
  addLoan: async (loan: Loan): Promise<void> => {
    const distributions = loan.distribution_ref 
      ? Object.entries(loan.distribution_ref).map(([borrowerId, amount]) => ({
          borrowerId,
          amount: Number(amount)
        }))
      : undefined;

    await apiRequest('/loans', {
      method: 'POST',
      body: JSON.stringify({
        loanType: loan.loan_type === 'Group' ? 'GROUP' : loan.loan_type === 'Individual' ? 'INDIVIDUAL' : 'CATCHUP',
        borrowerId: loan.borrower_id,
        groupId: loan.group_id,
        lendingAmount: loan.lending_amount,
        emiAmount: loan.emi_amount,
        tenureValue: loan.tenure_value,
        tenureType: loan.tenure_type === 'Weekly' ? 'WEEKLY' : loan.tenure_type === 'Monthly' ? 'MONTHLY' : loan.tenure_type === 'Yearly' ? 'YEARLY' : 'ONE_TIME',
        startDate: loan.start_date,
        parentLoanId: loan.parent_loan_id,
        distributions
      })
    });
    await dataStore.refreshCache();
  },

  recalculateLoan: async (data: AppDataV3, loanId: string): Promise<void> => {
    await apiRequest(`/loans/${loanId}/recalculate`, { method: 'POST' });
    await dataStore.refreshCache();
  },

  // ===== CATCHUP =====
  addCatchupToLoan: async (params: {
    parent_loan_id: string;
    borrower_id: string;
    amount: number;
    emi: number;
    joining_week: number;
  }): Promise<void> => {
    await apiRequest('/loans/catchup', {
      method: 'POST',
      body: JSON.stringify({
        parentLoanId: params.parent_loan_id,
        borrowerId: params.borrower_id,
        amount: params.amount,
        emi: params.emi,
        joiningWeek: params.joining_week
      })
    });
    await dataStore.refreshCache();
  },

  // ===== PAYMENTS =====
  addPayment: async (payload: {
    loan_id: string;
    payment_date: string;
    amount_paid: number;
    payment_type: 'REGULAR' | 'BULK' | 'CATCHUP';
    mode_splits: PaymentModeSplit[];
    collected_by: string;
  }): Promise<void> => {
    await apiRequest('/payments', {
      method: 'POST',
      body: JSON.stringify({
        loanId: payload.loan_id,
        paymentDate: payload.payment_date,
        amountPaid: payload.amount_paid,
        paymentType: payload.payment_type,
        modeSplits: payload.mode_splits.map(s => ({
          mode: s.mode === 'Cash' ? 'CASH' : 'UPI',
          amount: s.amount
        })),
        collectedBy: payload.collected_by
      })
    });
    await dataStore.refreshCache();
  },

  deletePayment: async (paymentId: string): Promise<void> => {
    await apiRequest(`/payments/${paymentId}`, { method: 'DELETE' });
    await dataStore.refreshCache();
  },

  // ===== SOFT DELETE =====
  softDelete: async (entityType: 'town' | 'group' | 'loan' | 'borrower', id: string): Promise<void> => {
    const endpoints: Record<string, string> = {
      town: `/towns/${id}`,
      group: `/groups/${id}`,
      loan: `/loans/${id}`,
      borrower: `/borrowers/${id}`
    };
    
    await apiRequest(endpoints[entityType], { method: 'DELETE' });
    await dataStore.refreshCache();
  }
};

// Initialize cache on load if authenticated
if (dataStore.isAuthenticated()) {
  dataStore.refreshCache().catch(console.error);
}
