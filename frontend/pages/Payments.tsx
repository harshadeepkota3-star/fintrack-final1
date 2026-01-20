
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  CreditCard, Search, Calendar, History, 
  ArrowRight, CheckCircle2, AlertCircle, Edit2
} from 'lucide-react';
import { Loan, EmiStatus, Payment } from '../types';
import { v4 as uuidv4 } from 'uuid';

const Payments = () => {
  const [data, setData] = useState(dataStore.get());
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);

  const [form, setForm] = useState({
    emiId: '',
    amount: 0,
    date: new Date().toISOString().split('T')[0],
    mode: 'Cash' as 'Cash' | 'UPI' | 'Others',
    collectedBy: 'Admin'
  });

  const selectedLoan = useMemo(() => 
    data.loans.find(l => l.loan_id === selectedLoanId), 
    [data, selectedLoanId]
  );

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan || !form.emiId) return;

    // Fix: Corrected the dataStore.addPayment call to match its expected payload signature
    // removed invalid properties like borrower_id, payment_mode, status, edited_flag
    dataStore.addPayment({
      loan_id: selectedLoanId,
      amount_paid: form.amount,
      payment_date: form.date,
      payment_type: 'REGULAR',
      mode_splits: [{ 
        mode: form.mode === 'Others' ? 'Cash' : form.mode as 'Cash' | 'UPI', 
        amount: form.amount 
      }],
      collected_by: form.collectedBy,
    });

    setData(dataStore.get());
    setForm({ ...form, emiId: '', amount: 0 });
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Collection Desk</h2>
        <p className="text-slate-400 text-sm font-medium">Record EMI payments and maintain the immutable collection ledger.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 bg-white p-8 rounded-3xl shadow-sm border border-slate-100 h-fit">
          <h3 className="text-sm font-bold text-slate-900 mb-8 uppercase tracking-widest flex items-center gap-2">
            <CreditCard size={16} className="text-indigo-600" />
            Record Collection
          </h3>
          <div className="space-y-6">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase">Target Loan</label>
              <select 
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                value={selectedLoanId}
                onChange={e => setSelectedLoanId(e.target.value)}
              >
                <option value="">Select Active Loan...</option>
                {data.loans.filter(l => l.loan_status !== 'Closed').map(l => {
                  const group = data.groups.find(g => g.group_id === l.group_id);
                  const borrower = data.borrowers.find(b => b.borrower_id === l.borrower_id);
                  return <option key={l.loan_id} value={l.loan_id} className="text-slate-900">{l.loan_type === 'Group' ? group?.group_name : borrower?.full_name} (₹{l.emi_amount})</option>
                })}
              </select>
            </div>

            {selectedLoan && (
              <form onSubmit={handlePay} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Select EMI Installment</label>
                  <select 
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 font-medium focus:bg-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                    value={form.emiId}
                    onChange={e => {
                      const emi = selectedLoan.schedule.find(se => se.emi_id === e.target.value);
                      setForm({ ...form, emiId: e.target.value, amount: emi?.emi_amount || 0 });
                    }}
                    required
                  >
                    <option value="">Choose Pending EMI...</option>
                    {selectedLoan.schedule.filter(e => e.status !== EmiStatus.PAID).map(e => (
                      <option key={e.emi_id} value={e.emi_id} className="text-slate-900">EMI #{e.emi_number} - Due {e.due_date}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Amount Received</label>
                  <input 
                    type="number"
                    className="w-full px-4 py-2.5 bg-indigo-50 border border-indigo-200 rounded-xl text-lg font-bold text-indigo-700 outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500 transition-all"
                    value={form.amount}
                    onChange={e => setForm({...form, amount: Number(e.target.value)})}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Date</label>
                    <input type="date" className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium outline-none focus:bg-white transition-all" value={form.date} onChange={e => setForm({...form, date: e.target.value})} required />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Mode</label>
                    <select className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 font-medium outline-none focus:bg-white transition-all" value={form.mode} onChange={e => setForm({...form, mode: e.target.value as any})}>
                      <option value="Cash" className="text-slate-900">Cash</option>
                      <option value="UPI" className="text-slate-900">UPI</option>
                      <option value="Others" className="text-slate-900">Others</option>
                    </select>
                  </div>
                </div>

                <button className="w-full bg-indigo-600 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all uppercase tracking-widest text-xs mt-4">Record Receipt</button>
              </form>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-6 border-b border-slate-50 flex justify-between items-center">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 uppercase tracking-widest">
                <History size={16} className="text-slate-400" />
                Ledger Log
              </h3>
              <div className="flex gap-2">
                <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[9px] font-bold">IMMUTABLE</span>
                <span className="px-2 py-0.5 bg-amber-50 text-amber-600 rounded text-[9px] font-bold">EDITABLE</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-400 text-[9px] font-bold uppercase tracking-widest">
                  <tr>
                    <th className="px-6 py-4 text-center w-12">#</th>
                    <th className="px-6 py-4">Loan / Group</th>
                    <th className="px-6 py-4 text-center">Date</th>
                    <th className="px-6 py-4 text-center">Amount</th>
                    <th className="px-6 py-4 text-center">Status</th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 text-slate-900">
                  {data.payments.slice().reverse().map((p, idx) => {
                    const loan = data.loans.find(l => l.loan_id === p.loan_id);
                    const group = data.groups.find(g => g.group_id === loan?.group_id);
                    const borrower = data.borrowers.find(b => b.borrower_id === (loan?.loan_type === 'Group' ? group?.group_leader_id : loan?.borrower_id));
                    
                    return (
                      <tr key={p.payment_id} className="hover:bg-slate-50 transition-colors group">
                        <td className="px-6 py-4 text-center text-[10px] font-bold text-slate-400">#{idx + 1}</td>
                        <td className="px-6 py-4">
                          <p className="text-sm font-bold">{loan?.loan_type === 'Group' ? group?.group_name : borrower?.full_name}</p>
                          <p className="text-[9px] font-bold text-slate-500 uppercase tracking-tighter">{p.mode_splits[0]?.mode}</p>
                        </td>
                        <td className="px-6 py-4 text-center text-xs font-medium">{p.payment_date}</td>
                        <td className="px-6 py-4 text-center font-bold">₹{p.amount_paid.toLocaleString()}</td>
                        <td className="px-6 py-4 text-center">
                          <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-full text-[9px] font-bold uppercase tracking-tighter">Clear</span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button className="p-2 text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all opacity-0 group-hover:opacity-100">
                            <Edit2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {data.payments.length === 0 && (
                    <tr><td colSpan={6} className="py-24 text-center text-slate-400 text-sm italic">Ledger is empty. Start recording collections.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Payments;