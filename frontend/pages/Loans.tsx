
import React, { useState, useMemo, useEffect } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  Briefcase, Search, Plus, Filter, Phone, 
  Calendar, CheckCircle, CheckCircle2, AlertCircle, Clock, ChevronRight, User, Users as UsersIcon, ArrowLeft, UserPlus, CreditCard, History, Banknote, Star, Trash2, Link as LinkIcon, UserCheck, Wallet, Info, Repeat
} from 'lucide-react';
import { LoanType, TenureType, LoanStatus, Loan, EmiStatus, Payment, PaymentModeSplit, Group, Borrower } from '../types';
import { calculateEndDate, generateEmiSchedule, getAggregatedLoanStatus, calculateOverdueAmount } from '../utils/calculations';
import { v4 as uuidv4 } from 'uuid';
import { startOfToday, parseISO, isBefore } from 'date-fns';

const LoansHub = () => {
  const [data, setData] = useState(dataStore.get());
  const [view, setView] = useState<'list' | 'create' | 'detail' | 'catchup'>('list');
  const [filter, setFilter] = useState<'all' | 'ending_soon'>('all');
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  
  const today = useMemo(() => startOfToday(), []);

  // Create Loan Form
  const [form, setForm] = useState({
    type: LoanType.GROUP,
    groupId: '',
    borrowerId: '',
    amount: 0,
    emi: 0,
    tenure: 12,
    tenureType: TenureType.MONTHLY,
    startDate: new Date().toISOString().split('T')[0],
    parentLoanId: '' as string | undefined
  });

  // Catchup specific form
  const [catchupForm, setCatchupForm] = useState({
    borrowerId: '',
    amount: 0,
    emi: 0,
    joiningWeek: 1
  });

  const [memberSplits, setMemberSplits] = useState<Record<string, number>>({});

  // Collection Form
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: 0,
    date: new Date().toISOString().split('T')[0],
    mode: 'Cash' as 'Cash' | 'UPI',
    type: 'REGULAR' as 'REGULAR' | 'BULK' | 'CATCHUP'
  });

  const selectedLoan = useMemo(() => data.loans.find(l => l.loan_id === selectedLoanId), [data, selectedLoanId]);
  const loanPayments = useMemo(() => data.payments.filter(p => p.loan_id === selectedLoanId && !p.is_deleted), [data, selectedLoanId]);

  const groupMembers = useMemo(() => {
    if (form.type !== LoanType.GROUP || !form.groupId) return [];
    return data.borrowers.filter(b => b.group_id === form.groupId && b.status !== 'Deleted');
  }, [form.type, form.groupId, data.borrowers]);

  useEffect(() => {
    // Reset splits when group changes
    const newSplits: Record<string, number> = {};
    groupMembers.forEach(m => {
      newSplits[m.borrower_id] = 0;
    });
    setMemberSplits(newSplits);
  }, [groupMembers]);

  const totalSplit = useMemo(() => {
    return Object.values(memberSplits).reduce((sum: number, val: number) => sum + val, 0);
  }, [memberSplits]);

  const collectionSplit = useMemo(() => {
    let cash = 0;
    let upi = 0;
    loanPayments.forEach(p => {
      p.mode_splits.forEach(s => {
        if (s.mode === 'Cash') cash += s.amount;
        else upi += s.amount;
      });
    });
    return { cash, upi, total: cash + upi };
  }, [loanPayments]);

  const handleCreateLoan = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (form.type === LoanType.GROUP && !form.groupId) {
      alert("Please select a group for the loan.");
      return;
    }
    if (form.type === LoanType.INDIVIDUAL && !form.borrowerId) {
      alert("Please select a borrower.");
      return;
    }

    if (form.type === LoanType.GROUP && totalSplit !== form.amount) {
      if (!confirm(`Total split (₹${totalSplit}) does not match principal (₹${form.amount}). Continue anyway?`)) {
        return;
      }
    }

    try {
      const loanId = uuidv4();
      const newLoan: Loan = {
        loan_id: loanId,
        parent_loan_id: form.parentLoanId,
        loan_type: form.type,
        borrower_id: (form.type === LoanType.INDIVIDUAL) ? form.borrowerId : undefined,
        group_id: form.type === LoanType.GROUP ? form.groupId : undefined,
        lending_amount: form.amount,
        emi_amount: form.emi,
        tenure_value: form.tenure,
        tenure_type: form.tenureType,
        interest_amount: (form.emi * form.tenure) - form.amount,
        start_date: form.startDate,
        end_date: calculateEndDate(form.startDate, form.tenure, form.tenureType),
        emi_count: form.tenure,
        loan_status: LoanStatus.ACTIVE,
        created_date: new Date().toISOString(),
        schedule: generateEmiSchedule(loanId, form.startDate, form.tenure, form.tenureType, form.amount, form.emi),
        distribution_ref: form.type === LoanType.GROUP ? memberSplits : undefined
      };
      dataStore.addLoan(newLoan);
      setData(dataStore.get());
      setView('list');
      // Reset form
      setForm({
        type: LoanType.GROUP,
        groupId: '',
        borrowerId: '',
        amount: 0,
        emi: 0,
        tenure: 12,
        tenureType: TenureType.MONTHLY,
        startDate: new Date().toISOString().split('T')[0],
        parentLoanId: undefined
      });
    } catch (err: any) { alert(err.message); }
  };

  const handleCatchupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoanId) return;
    
    try {
      dataStore.addCatchupToLoan({
        parent_loan_id: selectedLoanId,
        borrower_id: catchupForm.borrowerId,
        amount: catchupForm.amount,
        emi: catchupForm.emi,
        joining_week: catchupForm.joiningWeek
      });
      setData(dataStore.get());
      setView('detail');
      alert("Catchup successful! Parent loan has been updated and upfront payment recorded.");
    } catch (err: any) { alert(err.message); }
  };

  const handleAddPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoanId) return;
    
    dataStore.addPayment({
      loan_id: selectedLoanId,
      payment_date: paymentForm.date,
      amount_paid: paymentForm.amount,
      payment_type: paymentForm.type,
      mode_splits: [{ mode: paymentForm.mode, amount: paymentForm.amount }],
      collected_by: 'Admin'
    });
    
    setData(dataStore.get());
    setShowPaymentForm(false);
    setPaymentForm({ ...paymentForm, amount: 0 });
  };

  const handleDeletePayment = (pid: string) => {
    if (confirm("Remove this payment from records? EMI balances will be recalculated.")) {
      dataStore.deletePayment(pid);
      setData(dataStore.get());
    }
  };

  const filteredLoans = useMemo(() => {
    return data.loans.filter(l => {
      if (l.loan_status === LoanStatus.DELETED) return false;
      
      const group = l.group_id ? data.groups.find(g => g.group_id === l.group_id) : null;
      const borrower = l.borrower_id ? data.borrowers.find(b => b.borrower_id === l.borrower_id) : null;
      const ownerName = (l.loan_type === LoanType.GROUP ? group?.group_name : borrower?.full_name) || '';
      
      const matchesSearch = ownerName.toLowerCase().includes(search.toLowerCase());
      if (!matchesSearch) return false;

      const remainingEmis = l.schedule.filter(e => e.status !== EmiStatus.PAID).length;
      const isEndingSoon = remainingEmis > 0 && remainingEmis <= 2;

      if (filter === 'ending_soon') {
        return isEndingSoon;
      }

      return true;
    });
  }, [data.loans, filter, search, data.groups, data.borrowers]);

  if (view === 'catchup' && selectedLoan) {
     const unassigned = data.borrowers.filter(b => !b.group_id && b.status === 'Active');
     const upfront = (catchupForm.joiningWeek - 1) * catchupForm.emi;

     return (
        <div className="max-w-4xl mx-auto space-y-8 animate-in zoom-in-95">
           <button onClick={() => setView('detail')} className="flex items-center gap-2 text-[#6a848c] font-bold text-xs hover:text-[#13747d] transition-colors">
            <ArrowLeft size={16} /> Back to Loan Details
          </button>
          
          <div className="glass-card p-12 rounded-[48px] border border-white">
             <div className="flex items-center gap-4 mb-10">
                <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-xl">
                   <Repeat size={24} />
                </div>
                <div>
                   <h3 className="text-2xl font-black text-[#1a2e35]">Merge New Participant</h3>
                   <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Integrating catchup loan into Parent Protocol</p>
                </div>
             </div>

             <form onSubmit={handleCatchupSubmit} className="space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                   <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">New Participant</label>
                      <select className="w-full px-6 py-4 bg-white/50 border border-white rounded-[24px] text-sm font-black outline-none focus:bg-white transition-all" value={catchupForm.borrowerId} onChange={e => setCatchupForm({...catchupForm, borrowerId: e.target.value})} required>
                         <option value="">Choose unassigned borrower...</option>
                         {unassigned.map(b => <option key={b.borrower_id} value={b.borrower_id}>{b.full_name}</option>)}
                      </select>
                   </div>
                   <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Joining Week</label>
                      <input type="number" className="w-full px-6 py-4 bg-white/50 border border-white rounded-[24px] text-sm font-black outline-none focus:bg-white transition-all" value={catchupForm.joiningWeek} onChange={e => setCatchupForm({...catchupForm, joiningWeek: Number(e.target.value)})} min={1} max={selectedLoan.tenure_value} required />
                   </div>
                   <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Contribution Principal (₹)</label>
                      <input type="number" className="w-full px-6 py-4 bg-white/50 border border-white rounded-[24px] text-sm font-black outline-none focus:bg-white transition-all" value={catchupForm.amount} onChange={e => setCatchupForm({...catchupForm, amount: Number(e.target.value)})} required />
                   </div>
                   <div className="space-y-2">
                      <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Contribution EMI (₹)</label>
                      <input type="number" className="w-full px-6 py-4 bg-white/50 border border-white rounded-[24px] text-sm font-black outline-none focus:bg-white transition-all" value={catchupForm.emi} onChange={e => setCatchupForm({...catchupForm, emi: Number(e.target.value)})} required />
                   </div>
                </div>

                <div className="p-6 bg-indigo-50 border border-indigo-100 rounded-[32px] flex justify-between items-center">
                   <div className="flex items-center gap-3">
                      <Info size={20} className="text-indigo-600" />
                      <div>
                         <p className="text-[10px] font-black text-indigo-400 uppercase">Upfront Payment Required</p>
                         <p className="text-sm font-black text-indigo-900">₹{upfront.toLocaleString()} ({catchupForm.joiningWeek - 1} missed EMIs)</p>
                      </div>
                   </div>
                   <span className="text-[9px] font-black text-indigo-600 bg-white px-3 py-1 rounded-full uppercase">AUTO-CALCULATED</span>
                </div>

                <button type="submit" className="w-full bg-indigo-600 text-white font-black py-6 rounded-[28px] shadow-2xl hover:bg-indigo-700 transition-all uppercase tracking-widest text-xs">
                   Confirm Catchup & Merge Protocol
                </button>
             </form>
          </div>
        </div>
     );
  }

  if (view === 'detail' && selectedLoan) {
    const loanGroup = data.groups.find(g => g.group_id === selectedLoan.group_id);
    const loanBorrower = data.borrowers.find(b => b.borrower_id === selectedLoan.borrower_id);
    const leader = loanGroup ? data.borrowers.find(b => b.borrower_id === loanGroup.group_leader_id) : null;
    const overdueAmt = calculateOverdueAmount(selectedLoan);

    return (
      <div className="space-y-8 pb-10">
        <button onClick={() => setView('list')} className="flex items-center gap-2 text-[#6a848c] font-bold text-xs hover:text-[#13747d] transition-colors">
          <ArrowLeft size={16} /> Back to Loans
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-8">
            <div className="glass-card p-10 rounded-[40px] shadow-sm relative overflow-hidden">
               <div className="relative z-10">
                  <div className="flex justify-between items-start mb-10">
                    <div>
                      <span className="px-3 py-1 bg-indigo-50 text-[#13747d] rounded-full text-[10px] font-bold uppercase tracking-widest mb-4 inline-block">Loan Details</span>
                      <h3 className="text-3xl font-bold text-[#1a2e35]">
                        {selectedLoan.loan_type === LoanType.GROUP ? loanGroup?.group_name : loanBorrower?.full_name}
                      </h3>
                      <p className="text-xs font-bold text-slate-400 mt-2 uppercase flex items-center gap-2">
                        <Phone size={12} className="text-[#13747d]" /> 
                        {selectedLoan.loan_type === LoanType.GROUP ? (leader?.phone_number || 'No Leader Contact') : (loanBorrower?.phone_number || 'N/A')}
                      </p>
                    </div>
                    <div className="flex gap-4">
                      {selectedLoan.loan_type === LoanType.GROUP && (
                        <button onClick={() => setView('catchup')} className="bg-amber-100 text-amber-700 px-8 py-3 rounded-2xl font-bold text-xs shadow-sm flex items-center gap-2 hover:bg-amber-200 transition-all border border-amber-200">
                          <Repeat size={16} /> Catchup New Member
                        </button>
                      )}
                      <button onClick={() => setShowPaymentForm(!showPaymentForm)} className={`bg-[#13747d] text-white px-8 py-3 rounded-2xl font-bold text-xs shadow-xl flex items-center gap-2 hover:bg-[#1e929c] transition-all ${showPaymentForm ? 'bg-slate-900 shadow-none scale-95' : ''}`}>
                        <CreditCard size={16} /> Collect EMI
                      </button>
                    </div>
                  </div>

                  {showPaymentForm && (
                    <div className="mb-10 p-8 bg-indigo-50/50 border border-indigo-100 rounded-[32px] animate-in slide-in-from-top-4">
                      <h4 className="text-[10px] font-bold text-indigo-900 mb-6 uppercase tracking-widest flex items-center gap-2"><Star size={14}/> EMI Payment Entry</h4>
                      <form onSubmit={handleAddPayment} className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-indigo-400 uppercase">Amount Paid</label>
                          <input 
                            type="number" 
                            className="w-full px-5 py-3 bg-white border border-indigo-100 rounded-2xl text-sm font-bold outline-none" 
                            value={paymentForm.amount} 
                            onChange={e => setPaymentForm({...paymentForm, amount: Number(e.target.value)})} 
                            required 
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-indigo-400 uppercase">Payment Date</label>
                          <input type="date" className="w-full px-5 py-3 bg-white border border-indigo-100 rounded-2xl text-xs font-bold outline-none" value={paymentForm.date} onChange={e => setPaymentForm({...paymentForm, date: e.target.value})} required />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-indigo-400 uppercase">Mode</label>
                          <select className="w-full px-5 py-3 bg-white border border-indigo-100 rounded-2xl text-xs font-bold outline-none" value={paymentForm.mode} onChange={e => setPaymentForm({...paymentForm, mode: e.target.value as any})}>
                            <option value="Cash">Cash</option>
                            <option value="UPI">UPI</option>
                          </select>
                        </div>
                        <div className="md:col-span-3">
                          <button type="submit" className="w-full bg-indigo-600 text-white font-bold py-4 rounded-2xl shadow-xl hover:bg-indigo-700 transition-all uppercase text-xs tracking-widest">Post Payment</button>
                        </div>
                      </form>
                    </div>
                  )}

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    <div><p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Principal</p><p className="text-xl font-bold text-[#1a2e35]">₹{selectedLoan.lending_amount.toLocaleString()}</p></div>
                    <div><p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Total Interest</p><p className="text-xl font-bold text-emerald-600">₹{selectedLoan.interest_amount.toLocaleString()}</p></div>
                    <div><p className="text-[10px] font-bold text-slate-400 uppercase mb-1">EMI Amount</p><p className="text-xl font-bold text-[#13747d]">₹{selectedLoan.emi_amount.toLocaleString()}</p></div>
                    <div><p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Paid Amount</p><p className="text-xl font-bold text-[#1a2e35]">₹{collectionSplit.total.toLocaleString()}</p></div>
                  </div>

                  {overdueAmt > 0 && (
                    <div className="mt-8 p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <AlertCircle className="text-rose-500" size={20} />
                        <div>
                          <p className="text-[10px] font-bold text-rose-400 uppercase">Overdue Balance</p>
                          <p className="text-sm font-black text-rose-600">₹{overdueAmt.toLocaleString()} Arrears</p>
                        </div>
                      </div>
                      <span className="text-[9px] font-bold text-rose-300 uppercase tracking-widest">Action Required</span>
                    </div>
                  )}
               </div>
               <Briefcase size={120} className="absolute right-[-2%] bottom-[-5%] opacity-5 -rotate-12" />
            </div>

            {selectedLoan.loan_type === LoanType.GROUP && selectedLoan.distribution_ref && (
              <div className="glass-card p-8 rounded-[32px] border border-white">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
                   <UsersIcon size={14} /> Member Distribution Split
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.entries(selectedLoan.distribution_ref).map(([bid, amt]) => {
                    const b = data.borrowers.find(x => x.borrower_id === bid);
                    return (
                      <div key={bid} className="flex justify-between items-center bg-white/50 p-4 rounded-2xl border border-white">
                        <span className="text-sm font-semibold text-[#1a2e35]">{b?.full_name}</span>
                        <span className="text-sm font-bold text-[#13747d]">₹{amt.toLocaleString()}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass-card p-6 rounded-[32px] border border-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center">
                    <Banknote size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Cash Paid</p>
                    <p className="text-xl font-black text-[#1a2e35]">₹{collectionSplit.cash.toLocaleString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full uppercase">
                    {collectionSplit.total > 0 ? ((collectionSplit.cash / collectionSplit.total) * 100).toFixed(0) : 0}%
                  </p>
                </div>
              </div>
              <div className="glass-card p-6 rounded-[32px] border border-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                    <Wallet size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Online (UPI) Paid</p>
                    <p className="text-xl font-black text-[#1a2e35]">₹{collectionSplit.upi.toLocaleString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full uppercase">
                    {collectionSplit.total > 0 ? ((collectionSplit.upi / collectionSplit.total) * 100).toFixed(0) : 0}%
                  </p>
                </div>
              </div>
            </div>

            <div className="glass-card rounded-[40px] overflow-hidden border border-white/50">
               <div className="p-8 border-b border-white/20 bg-white/20">
                  <h3 className="text-sm font-bold text-[#1a2e35] uppercase tracking-widest flex items-center gap-2">
                    <LinkIcon size={18} /> Repayment Schedule
                  </h3>
               </div>
               <div className="overflow-x-auto">
                  <table className="w-full text-left">
                     <thead className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50/50">
                        <tr>
                           <th className="px-8 py-4">#</th>
                           <th className="px-8 py-4">Due Date</th>
                           <th className="px-8 py-4">Interest Paid</th>
                           <th className="px-8 py-4">Principal Paid</th>
                           <th className="px-8 py-4 text-right">Balance</th>
                           <th className="px-8 py-4 text-center">Status</th>
                        </tr>
                     </thead>
                     <tbody className="divide-y divide-white/20 text-xs font-bold">
                        {selectedLoan.schedule.map(emi => {
                           const emiDueDate = parseISO(emi.due_date);
                           const isEmiOverdue = emi.status !== EmiStatus.PAID && isBefore(emiDueDate, today);

                           return (
                             <tr key={emi.emi_id} className="hover:bg-white transition-colors">
                                <td className="px-8 py-5 text-[#1a2e35]">EMI {emi.emi_number}</td>
                                <td className="px-8 py-5 text-slate-400">{emi.due_date}</td>
                                <td className="px-8 py-5 text-amber-600">₹{emi.paid_interest.toLocaleString()}</td>
                                <td className="px-8 py-5 text-[#13747d]">₹{emi.paid_principal.toLocaleString()}</td>
                                <td className="px-8 py-5 text-right text-rose-500">₹{emi.balance_amount.toLocaleString()}</td>
                                <td className="px-8 py-5 text-center">
                                   <span className={`px-2 py-0.5 rounded-full text-[9px] uppercase ${
                                     emi.status === EmiStatus.PAID ? 'bg-emerald-50 text-emerald-600' : 
                                     isEmiOverdue ? 'bg-rose-50 text-rose-600 font-black' :
                                     emi.status === EmiStatus.PARTIAL ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-400'
                                   }`}>{isEmiOverdue ? 'OVERDUE' : emi.status}</span>
                                </td>
                             </tr>
                           )
                        })}
                     </tbody>
                  </table>
               </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-8">
             <div className="glass-card p-8 rounded-[32px] border border-white">
                <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-6">Loan Meta</h4>
                <div className="space-y-4">
                   <div className="flex justify-between items-center text-xs font-bold text-[#1a2e35]">
                      <span>Type</span>
                      <span className="text-[#13747d]">{selectedLoan.loan_type}</span>
                   </div>
                   <div className="flex justify-between items-center text-xs font-bold text-[#1a2e35]">
                      <span>Region</span>
                      <span className="text-slate-500">{data.towns.find(t => t.town_id === (selectedLoan.loan_type === LoanType.GROUP ? loanGroup?.town_id : loanBorrower?.town_id))?.town_name || 'N/A'}</span>
                   </div>
                   {selectedLoan.parent_loan_id && (
                     <div className="flex justify-between items-center text-xs font-bold text-indigo-600">
                        <span>Ref Loan</span>
                        <span className="font-mono">#{selectedLoan.parent_loan_id.slice(0,8)}</span>
                     </div>
                   )}
                   <div className="pt-4 border-t border-slate-100 flex justify-between items-center text-xs font-bold text-[#1a2e35]">
                      <span>Loan End Date</span>
                      <span className="text-indigo-600">{selectedLoan.end_date}</span>
                   </div>
                </div>
             </div>

             <div className="glass-card rounded-[32px] overflow-hidden border border-white">
               <div className="p-6 bg-slate-900 text-white flex justify-between items-center">
                 <p className="text-[10px] font-bold uppercase tracking-widest">Payment Ledger</p>
                 <History size={14} className="opacity-50" />
               </div>
               <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                 {loanPayments.slice().reverse().map(p => (
                   <div key={p.payment_id} className="p-5 hover:bg-slate-50 transition-all group">
                     <div className="flex justify-between items-start mb-2">
                       <div>
                         <p className="text-sm font-black text-[#1a2e35]">₹{p.amount_paid.toLocaleString()}</p>
                         <p className="text-[10px] font-bold text-slate-400 uppercase">{p.payment_date}</p>
                       </div>
                       <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-tighter ${p.mode_splits[0].mode === 'Cash' ? 'bg-orange-100 text-orange-700' : 'bg-indigo-100 text-indigo-700'}`}>
                         {p.mode_splits[0].mode}
                       </span>
                     </div>
                     <button onClick={() => handleDeletePayment(p.payment_id)} className="text-[9px] font-bold text-rose-400 hover:text-rose-600 uppercase opacity-0 group-hover:opacity-100 transition-all">Remove Entry</button>
                   </div>
                 ))}
                 {loanPayments.length === 0 && <p className="p-10 text-center text-slate-400 italic text-[10px]">No payments recorded.</p>}
               </div>
             </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row justify-between items-center gap-6 mb-10">
        <div className="flex gap-2 bg-white/40 p-1.5 rounded-3xl border border-white/50 backdrop-blur-md">
           <button onClick={() => { setFilter('all'); setView('list'); }} className={`px-8 py-2.5 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all ${filter === 'all' && view === 'list' ? 'bg-[#13747d] text-white shadow-lg' : 'text-slate-400 hover:bg-white/40'}`}>All Loans</button>
           <button onClick={() => { setFilter('ending_soon'); setView('list'); }} className={`px-8 py-2.5 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all ${filter === 'ending_soon' && view === 'list' ? 'bg-amber-500 text-white shadow-lg' : 'text-slate-400 hover:bg-white/40'}`}>Ending Soon</button>
        </div>
        <div className="flex-1 flex justify-end items-center gap-6 w-full md:w-auto">
           <div className="relative w-full md:w-80">
              <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
              <input className="w-full pl-12 pr-4 py-3 bg-white/60 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35] shadow-sm focus:ring-4 focus:ring-[#13747d]/5 transition-all" placeholder="Search Loan Holders..." value={search} onChange={e => setSearch(e.target.value)} />
           </div>
           <button onClick={() => {
             setForm({ ...form, parentLoanId: undefined, type: LoanType.GROUP });
             setView('create');
           }} className={`bg-[#13747d] text-white px-8 py-3 rounded-2xl font-bold text-[10px] uppercase tracking-widest shadow-xl flex items-center gap-2 hover:bg-[#1e929c] transition-all whitespace-nowrap ${view === 'create' ? 'bg-slate-900 shadow-none' : ''}`}>
             <Plus size={16} /> Create Loan
           </button>
        </div>
      </header>

      {view === 'list' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
           {filteredLoans.map(l => {
             const group = l.group_id ? data.groups.find(g => g.group_id === l.group_id) : null;
             const borrower = l.borrower_id ? data.borrowers.find(b => b.borrower_id === l.borrower_id) : null;
             const ownerName = l.loan_type === LoanType.GROUP ? group?.group_name : borrower?.full_name;
             const leaderId = group?.group_leader_id;
             const leader = leaderId ? data.borrowers.find(b => b.borrower_id === leaderId) : null;
             const contact = l.loan_type === LoanType.GROUP ? leader?.phone_number : borrower?.phone_number;
             const remainingEmis = l.schedule.filter(e => e.status !== EmiStatus.PAID).length;
             const aggregatedStatus = getAggregatedLoanStatus(l);

             return (
               <div key={l.loan_id} onClick={() => { setSelectedLoanId(l.loan_id); setView('detail'); }} className="glass-card p-10 rounded-[48px] hover:shadow-2xl transition-all cursor-pointer border border-white group relative overflow-hidden">
                  <div className="flex justify-between items-start mb-8 relative z-10">
                     <div className="w-16 h-16 bg-white/80 rounded-[24px] border border-slate-100 flex items-center justify-center text-[#13747d] group-hover:scale-110 transition-transform shadow-sm">
                        {l.loan_type === LoanType.GROUP ? <UsersIcon size={32}/> : <User size={32}/>}
                     </div>
                     <div className="flex flex-col items-end gap-2">
                        <span className={`px-3 py-1 text-[9px] font-black rounded-full uppercase tracking-widest shadow-sm border ${
                          aggregatedStatus === LoanStatus.CLOSED ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 
                          aggregatedStatus === LoanStatus.OVERDUE ? 'bg-rose-50 text-rose-600 border-rose-100' :
                          aggregatedStatus === LoanStatus.ENDING_SOON ? 'bg-amber-50 text-amber-600 border-amber-100' :
                          'bg-emerald-50 text-emerald-600 border-emerald-100'
                        }`}>
                          {aggregatedStatus}
                        </span>
                        {remainingEmis <= 2 && remainingEmis > 0 && (
                          <span className="px-3 py-1 text-[8px] font-black bg-indigo-50 text-indigo-600 rounded-full uppercase tracking-tighter border border-indigo-100">
                            {remainingEmis} {remainingEmis === 1 ? 'EMI' : 'EMIs'} LEFT
                          </span>
                        )}
                     </div>
                  </div>
                  
                  <div className="relative z-10 mb-8">
                    <h4 className="text-2xl font-black text-[#1a2e35] mb-2 truncate">{ownerName || 'Unknown Loan'}</h4>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] flex items-center gap-2">
                       <Phone size={12} className="text-[#13747d]" /> {contact || 'No Contact'}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-8 relative z-10">
                    <div className="p-4 bg-white/40 rounded-3xl border border-white/60">
                      <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Principal</p>
                      <p className="text-sm font-black text-[#1a2e35]">₹{l.lending_amount.toLocaleString()}</p>
                    </div>
                    <div className="p-4 bg-emerald-50/40 rounded-3xl border border-emerald-100/60">
                      <p className="text-[9px] font-bold text-emerald-600 uppercase mb-1">EMI</p>
                      <p className="text-sm font-black text-emerald-800">₹{l.emi_amount.toLocaleString()}</p>
                    </div>
                  </div>

                  <div className="flex justify-between items-center bg-indigo-50/40 p-5 rounded-3xl border border-indigo-100/60 relative z-10 transition-all group-hover:bg-white group-hover:border-indigo-100">
                     <div>
                       <p className="text-[9px] font-bold text-indigo-400 uppercase tracking-widest mb-1">End Date</p>
                       <div className="text-[11px] font-bold text-indigo-900 flex items-center gap-2"><Calendar size={12}/> {l.end_date}</div>
                     </div>
                     <ChevronRight size={18} className="text-[#13747d] transition-transform group-hover:translate-x-1" />
                  </div>
                  
                  <div className="absolute right-[-10%] bottom-[-5%] opacity-[0.03] rotate-12 group-hover:rotate-0 transition-all duration-700 pointer-events-none">
                     {l.loan_type === LoanType.GROUP ? <UsersIcon size={180}/> : <User size={180}/>}
                  </div>
               </div>
             );
           })}
           {filteredLoans.length === 0 && <p className="col-span-full py-24 text-center text-slate-400 italic font-medium glass-card rounded-[40px] border border-white border-dashed">No loans found in this category.</p>}
        </div>
      ) : (
        <div className="max-w-4xl mx-auto glass-card rounded-[48px] p-16 border border-white shadow-sm relative overflow-hidden animate-in zoom-in-95 duration-500">
           <div className="relative z-10">
              <div className="flex justify-between items-center mb-12">
                <h3 className="text-3xl font-black text-[#1a2e35] tracking-tight">
                  Create New Loan
                </h3>
                <button onClick={() => setView('list')} className="p-3 text-slate-300 hover:text-rose-500 transition-colors"><Trash2 size={24}/></button>
              </div>

              <form onSubmit={handleCreateLoan} className="space-y-12">
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div className="space-y-2">
                       <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Principal Amount (₹)</label>
                       <input type="number" className="w-full px-6 py-5 bg-white/50 border border-white rounded-3xl text-2xl font-black outline-none focus:bg-white focus:ring-4 focus:ring-emerald-500/5 transition-all text-[#1a2e35]" value={form.amount} onChange={e => setForm({...form, amount: Number(e.target.value)})} required placeholder="0" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">EMI Amount (₹)</label>
                       <input type="number" className="w-full px-6 py-5 bg-emerald-50 border border-emerald-100 rounded-3xl text-2xl font-black text-emerald-700 outline-none focus:bg-white focus:ring-4 focus:ring-emerald-500/5 transition-all" value={form.emi} onChange={e => setForm({...form, emi: Number(e.target.value)})} required placeholder="0" />
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Loan Tenure</label>
                       <div className="flex gap-4">
                          <input type="number" className="w-28 px-6 py-5 bg-white/50 border border-white rounded-3xl text-lg font-black outline-none focus:bg-white transition-all" value={form.tenure} onChange={e => setForm({...form, tenure: Number(e.target.value)})} required />
                          <select className="flex-1 px-6 py-5 bg-white/50 border border-white rounded-3xl text-sm font-black outline-none focus:bg-white transition-all appearance-none cursor-pointer" value={form.tenureType} onChange={e => setForm({...form, tenureType: e.target.value as any})}>
                             {Object.values(TenureType).map(v => <option key={v} value={v}>{v}</option>)}
                          </select>
                       </div>
                    </div>
                    <div className="space-y-2">
                       <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Start Date</label>
                       <input type="date" className="w-full px-6 py-5 bg-white/50 border border-white rounded-3xl text-sm font-black outline-none focus:bg-white transition-all" value={form.startDate} onChange={e => setForm({...form, startDate: e.target.value})} required />
                    </div>

                    <div className="md:col-span-2 space-y-6 pt-6">
                       <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Loan Ownership</label>
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                         <button 
                           type="button" 
                           onClick={() => setForm({...form, type: LoanType.GROUP})}
                           className={`p-6 rounded-[36px] border transition-all text-left flex flex-col gap-4 group/btn ${form.type === LoanType.GROUP ? 'bg-[#13747d] border-[#13747d] shadow-2xl shadow-[#13747d]/30 scale-[1.02]' : 'bg-white/40 border-white hover:bg-white hover:border-slate-200'}`}
                         >
                           <UsersIcon size={24} className={form.type === LoanType.GROUP ? 'text-white' : 'text-[#13747d] group-hover/btn:scale-110 transition-transform'} />
                           <div>
                              <span className={`text-xs font-black uppercase tracking-widest block ${form.type === LoanType.GROUP ? 'text-white' : 'text-slate-700'}`}>Group Loan</span>
                              <span className={`text-[9px] font-bold ${form.type === LoanType.GROUP ? 'text-emerald-100' : 'text-slate-400'}`}>Collective Deployment</span>
                           </div>
                         </button>
                         <button 
                           type="button" 
                           onClick={() => setForm({...form, type: LoanType.INDIVIDUAL})}
                           className={`p-6 rounded-[36px] border transition-all text-left flex flex-col gap-4 group/btn ${form.type === LoanType.INDIVIDUAL ? 'bg-[#13747d] border-[#13747d] shadow-2xl shadow-[#13747d]/30 scale-[1.02]' : 'bg-white/40 border-white hover:bg-white hover:border-slate-200'}`}
                         >
                           <User size={24} className={form.type === LoanType.INDIVIDUAL ? 'text-white' : 'text-[#13747d] group-hover/btn:scale-110 transition-transform'} />
                           <div>
                              <span className={`text-xs font-black uppercase tracking-widest block ${form.type === LoanType.INDIVIDUAL ? 'text-white' : 'text-slate-700'}`}>Individual</span>
                              <span className={`text-[9px] font-bold ${form.type === LoanType.INDIVIDUAL ? 'text-emerald-100' : 'text-slate-400'}`}>Single Holder</span>
                           </div>
                         </button>
                       </div>
                    </div>

                    {form.type === LoanType.GROUP ? (
                      <div className="md:col-span-2 space-y-6">
                         <div className="space-y-2">
                           <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Select Group</label>
                           <select className="w-full px-6 py-5 bg-white/50 border border-white rounded-3xl text-sm font-black outline-none focus:bg-white focus:ring-4 focus:ring-emerald-500/5 transition-all" value={form.groupId} onChange={e => setForm({...form, groupId: e.target.value})} required>
                             <option value="">Choose Group...</option>
                             {data.groups.filter(g => g.status === 'Active').map(g => <option key={g.group_id} value={g.group_id}>{g.group_name}</option>)}
                           </select>
                         </div>

                         {form.groupId && groupMembers.length > 0 && (
                           <div className="p-8 bg-[#13747d]/5 rounded-[32px] border border-[#13747d]/10 space-y-6 animate-in fade-in duration-500">
                             <div className="flex justify-between items-center">
                               <h4 className="text-[11px] font-black text-[#13747d] uppercase tracking-widest flex items-center gap-2">
                                 <UsersIcon size={14} /> Member Allocation Split
                               </h4>
                               <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-tighter shadow-sm border ${totalSplit === form.amount ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-rose-50 text-rose-600 border-rose-100'}`}>
                                 Total: ₹{totalSplit.toLocaleString()} / ₹{form.amount.toLocaleString()}
                               </div>
                             </div>
                             
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                               {groupMembers.map(member => (
                                 <div key={member.borrower_id} className="flex flex-col gap-1">
                                   <label className="text-[10px] font-bold text-slate-500 uppercase px-1 truncate">{member.full_name}</label>
                                   <input 
                                     type="number"
                                     className="w-full px-4 py-3 bg-white border border-slate-100 rounded-xl text-sm font-black outline-none focus:ring-4 focus:ring-[#13747d]/5 transition-all"
                                     placeholder="Amount for member..."
                                     value={memberSplits[member.borrower_id] || ''}
                                     onChange={e => setMemberSplits({
                                       ...memberSplits,
                                       [member.borrower_id]: Number(e.target.value)
                                     })}
                                   />
                                 </div>
                               ))}
                             </div>
                           </div>
                         )}
                      </div>
                    ) : (
                      <div className="md:col-span-2 space-y-2">
                         <label className="text-[11px] font-bold text-slate-400 uppercase tracking-widest pl-1">Select Borrower</label>
                         <select className="w-full px-6 py-5 bg-white/50 border border-white rounded-3xl text-sm font-black outline-none focus:bg-white focus:ring-4 focus:ring-emerald-500/5 transition-all" value={form.borrowerId} onChange={e => setForm({...form, borrowerId: e.target.value})} required>
                           <option value="">Choose Borrower...</option>
                           {data.borrowers.filter(b => b.status === 'Active').map(b => <option key={b.borrower_id} value={b.borrower_id}>{b.full_name} ({b.phone_number})</option>)}
                         </select>
                      </div>
                    )}
                 </div>
                 <button type="submit" className="w-full bg-[#13747d] text-white font-black py-8 rounded-[36px] shadow-2xl hover:bg-[#1e929c] transition-all uppercase tracking-widest text-sm flex items-center justify-center gap-4 group/submit">
                    <Briefcase size={24} className="group-hover/submit:rotate-12 transition-transform" /> Issue Protocol Loan
                 </button>
              </form>
           </div>
           <div className="absolute left-[-5%] top-[-5%] opacity-[0.03] rotate-[-12deg] pointer-events-none">
              <Star size={300} />
           </div>
        </div>
      )}
    </div>
  );
};

export default LoansHub;
