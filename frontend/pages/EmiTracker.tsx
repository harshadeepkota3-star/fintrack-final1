
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  Calendar, Search, Filter, Clock, AlertCircle, CheckCircle2, ChevronRight, 
  ArrowRight, Phone, Users, User, Banknote, CalendarDays, ArrowLeftRight
} from 'lucide-react';
import { EmiStatus, LoanType, LoanStatus } from '../types';
import { 
  format, parseISO, isBefore, isAfter, isSameDay, 
  startOfToday, addDays, subDays 
} from 'date-fns';
import { useNavigate } from 'react-router-dom';

const EmiTracker = () => {
  const [data] = useState(dataStore.get());
  const [activeTab, setActiveTab] = useState<'pending' | 'overdue' | 'paid'>('pending');
  const [selectedDate, setSelectedDate] = useState(format(startOfToday(), 'yyyy-MM-dd'));
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const today = startOfToday();

  // Process all EMIs into a flat searchable list
  const allEmis = useMemo(() => {
    const list: any[] = [];
    data.loans.forEach(loan => {
      if (loan.loan_status === LoanStatus.DELETED) return;
      
      const group = loan.group_id ? data.groups.find(g => g.group_id === loan.group_id) : null;
      const borrower = loan.borrower_id ? data.borrowers.find(b => b.borrower_id === loan.borrower_id) : null;
      const ownerName = (loan.loan_type === LoanType.GROUP ? group?.group_name : borrower?.full_name) || 'Unknown';
      const contact = (loan.loan_type === LoanType.GROUP 
        ? data.borrowers.find(b => b.borrower_id === group?.group_leader_id)?.phone_number 
        : borrower?.phone_number) || 'N/A';

      loan.schedule.forEach(emi => {
        list.push({
          ...emi,
          ownerName,
          contact,
          loanType: loan.loan_type,
          lendingAmount: loan.lending_amount
        });
      });
    });
    return list;
  }, [data]);

  const stats = useMemo(() => {
    const overdue = allEmis.filter(e => e.status !== EmiStatus.PAID && isBefore(parseISO(e.due_date), today));
    const todayPending = allEmis.filter(e => e.status !== EmiStatus.PAID && isSameDay(parseISO(e.due_date), today));
    const tomorrowPending = allEmis.filter(e => e.status !== EmiStatus.PAID && isSameDay(parseISO(e.due_date), addDays(today, 1)));
    const upcoming = allEmis.filter(e => e.status !== EmiStatus.PAID && isAfter(parseISO(e.due_date), today));
    // Paid today logic: Items that ARE paid AND were updated (collected) today
    const paidToday = allEmis.filter(e => e.status === EmiStatus.PAID && e.last_updated_at && isSameDay(parseISO(e.last_updated_at), today));

    return { overdue, todayPending, tomorrowPending, upcoming, paidToday };
  }, [allEmis, today]);

  const filteredList = useMemo(() => {
    let base = [];
    if (activeTab === 'overdue') {
      base = stats.overdue;
    } else if (activeTab === 'paid') {
      // Logic Fix: Filter by the date the EMI was actually MARKED as paid (last_updated_at)
      base = allEmis.filter(e => 
        e.status === EmiStatus.PAID && 
        e.last_updated_at && 
        isSameDay(parseISO(e.last_updated_at), parseISO(selectedDate))
      );
    } else {
      // Pending tab: Filter by the date the EMI is DUE
      base = allEmis.filter(e => 
        e.status !== EmiStatus.PAID && 
        isSameDay(parseISO(e.due_date), parseISO(selectedDate))
      );
    }

    return base.filter(e => 
      e.ownerName.toLowerCase().includes(search.toLowerCase()) || 
      e.contact.includes(search)
    ).sort((a,b) => a.due_date.localeCompare(b.due_date));
  }, [activeTab, selectedDate, allEmis, stats, search]);

  const StatCard = ({ label, count, amount, color, icon: Icon, onClick, active }: any) => (
    <button 
      onClick={onClick}
      className={`glass-card p-6 rounded-[32px] border transition-all flex flex-col gap-4 text-left group ${
        active ? `${color} border-transparent ring-4 ring-white/50 scale-[1.02] shadow-2xl` : 'bg-white/40 border-white hover:bg-white'
      }`}
    >
      <div className="flex justify-between items-center">
        <div className={`p-2.5 rounded-xl ${active ? 'bg-white/20' : 'bg-slate-50'} ${active ? 'text-white' : 'text-slate-400'}`}>
          <Icon size={18} />
        </div>
        <span className={`text-[10px] font-black uppercase tracking-widest ${active ? 'text-white/70' : 'text-slate-400'}`}>Bucket</span>
      </div>
      <div>
        <h3 className={`text-[10px] font-black uppercase tracking-widest mb-1 ${active ? 'text-white/60' : 'text-slate-400'}`}>{label}</h3>
        <p className={`text-2xl font-black ${active ? 'text-white' : 'text-[#1a2e35]'}`}>{count}</p>
        <p className={`text-[9px] font-bold mt-1 ${active ? 'text-white/80' : 'text-slate-500'}`}>₹{amount.toLocaleString()} Potential Recovery</p>
      </div>
    </button>
  );

  return (
    <div className="space-y-10 pb-20 animate-in fade-in duration-700">
      
      {/* 1. STATUS BUCKETS SUMMARY */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard 
          label="Overdue Arrears" 
          count={stats.overdue.length} 
          amount={stats.overdue.reduce((s,e) => s + e.balance_amount, 0)} 
          color="bg-rose-500" 
          icon={AlertCircle} 
          active={activeTab === 'overdue'}
          onClick={() => setActiveTab('overdue')}
        />
        <StatCard 
          label="Pending Today" 
          count={stats.todayPending.length} 
          amount={stats.todayPending.reduce((s,e) => s + e.balance_amount, 0)} 
          color="bg-[#13747d]" 
          icon={Clock} 
          active={activeTab === 'pending' && isSameDay(parseISO(selectedDate), today)}
          onClick={() => { setActiveTab('pending'); setSelectedDate(format(today, 'yyyy-MM-dd')); }}
        />
        <StatCard 
          label="Pending Tomorrow" 
          count={stats.tomorrowPending.length} 
          amount={stats.tomorrowPending.reduce((s,e) => s + e.balance_amount, 0)} 
          color="bg-amber-500" 
          icon={CalendarDays} 
          onClick={() => { setActiveTab('pending'); setSelectedDate(format(addDays(today, 1), 'yyyy-MM-dd')); }}
        />
        <StatCard 
          label="Paid Today" 
          count={stats.paidToday.length} 
          amount={stats.paidToday.reduce((s,e) => s + (e.emi_amount - e.balance_amount), 0)} 
          color="bg-emerald-500" 
          icon={CheckCircle2} 
          active={activeTab === 'paid' && isSameDay(parseISO(selectedDate), today)}
          onClick={() => { setActiveTab('paid'); setSelectedDate(format(today, 'yyyy-MM-dd')); }}
        />
      </section>

      {/* 2. MAIN TRACKER INTERFACE */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
           {/* Date Filter Bar */}
           <div className="flex items-center gap-3 bg-white/40 p-2 rounded-[28px] border border-white/50 backdrop-blur-md">
              <button 
                onClick={() => setSelectedDate(format(subDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))}
                className="p-3 hover:bg-white rounded-2xl transition-all text-slate-400"
              >
                <ChevronRight className="rotate-180" size={18} />
              </button>
              <div className="flex flex-col items-center px-6 min-w-[140px]">
                <p className="text-[9px] font-black text-[#13747d] uppercase tracking-widest">{format(parseISO(selectedDate), 'EEEE')}</p>
                <input 
                  type="date" 
                  className="bg-transparent text-sm font-black text-[#1a2e35] outline-none cursor-pointer"
                  value={selectedDate}
                  onChange={e => setSelectedDate(e.target.value)}
                />
              </div>
              <button 
                onClick={() => setSelectedDate(format(addDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))}
                className="p-3 hover:bg-white rounded-2xl transition-all text-slate-400"
              >
                <ChevronRight size={18} />
              </button>
           </div>

           {/* Search & Actions */}
           <div className="flex-1 flex justify-end gap-4 w-full md:w-auto">
              <div className="relative w-full md:w-64 group">
                 <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                 <input 
                   type="text" 
                   placeholder="Search holder..." 
                   className="w-full pl-12 pr-4 py-3 bg-white/60 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35] shadow-sm focus:bg-white transition-all"
                   value={search}
                   onChange={e => setSearch(e.target.value)}
                 />
              </div>
              <div className="flex bg-white/40 p-1 rounded-2xl border border-white">
                 <button onClick={() => setActiveTab('pending')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'pending' ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-white'}`}>Pending</button>
                 <button onClick={() => setActiveTab('paid')} className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'paid' ? 'bg-slate-900 text-white' : 'text-slate-400 hover:bg-white'}`}>Paid</button>
              </div>
           </div>
        </div>

        {/* EMI List */}
        <div className="glass-card rounded-[48px] overflow-hidden border border-white shadow-sm">
           <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                 <thead className="bg-slate-50/50 border-b border-white">
                    <tr className="text-[9px] font-black text-slate-400 uppercase tracking-widest">
                       <th className="px-10 py-6">EMI Holder</th>
                       <th className="px-10 py-6">Due Date</th>
                       <th className="px-10 py-6 text-center">Protocol</th>
                       <th className="px-10 py-6 text-right">EMI Amount</th>
                       <th className="px-10 py-6 text-right">Balance</th>
                       <th className="px-10 py-6 text-center">Action</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-white/20">
                    {filteredList.map(emi => (
                       <tr key={emi.emi_id} className="hover:bg-white transition-all group">
                          <td className="px-10 py-6">
                             <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-300 overflow-hidden group-hover:scale-110 transition-transform">
                                   <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${emi.ownerName}`} alt="avatar" />
                                </div>
                                <div className="min-w-0">
                                   <p className="text-sm font-black text-[#1a2e35] truncate">{emi.ownerName}</p>
                                   <p className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1.5"><Phone size={10} className="text-[#13747d]"/> {emi.contact}</p>
                                </div>
                             </div>
                          </td>
                          <td className="px-10 py-6">
                             <div className="flex flex-col">
                                <span className={`text-[11px] font-black ${isBefore(parseISO(emi.due_date), today) && emi.status !== EmiStatus.PAID ? 'text-rose-500' : 'text-slate-600'}`}>{emi.due_date}</span>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter">Installment #{emi.emi_number}</span>
                             </div>
                          </td>
                          <td className="px-10 py-6 text-center">
                             <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${emi.loanType === LoanType.GROUP ? 'bg-indigo-50 text-indigo-600' : 'bg-amber-50 text-amber-600'}`}>
                                {emi.loanType}
                             </span>
                          </td>
                          <td className="px-10 py-6 text-right text-xs font-black text-[#1a2e35]">₹{emi.emi_amount.toLocaleString()}</td>
                          <td className="px-10 py-6 text-right">
                             <span className={`text-sm font-black ${emi.status === EmiStatus.PAID ? 'text-emerald-500' : 'text-rose-500'}`}>₹{emi.balance_amount.toLocaleString()}</span>
                          </td>
                          <td className="px-10 py-6 text-center">
                             <div className="flex justify-center gap-2">
                                <button 
                                  onClick={() => navigate(`/loans`)}
                                  className="p-3 bg-white border border-slate-100 rounded-2xl text-[#13747d] shadow-sm hover:scale-110 transition-transform opacity-0 group-hover:opacity-100"
                                >
                                   <ArrowRight size={16} />
                                </button>
                                <button 
                                  onClick={() => navigate(`/payments`)}
                                  className={`px-4 py-2 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${emi.status === EmiStatus.PAID ? 'bg-emerald-50 text-emerald-600' : 'bg-[#13747d] text-white hover:bg-slate-900 shadow-lg'}`}
                                >
                                   {emi.status === EmiStatus.PAID ? 'Cleared' : 'Collect'}
                                </button>
                             </div>
                          </td>
                       </tr>
                    ))}
                    {filteredList.length === 0 && (
                       <tr>
                          <td colSpan={6} className="px-10 py-32 text-center">
                             <div className="flex flex-col items-center gap-4 opacity-30">
                                <CalendarDays size={64} className="text-slate-300" />
                                <p className="text-sm font-black uppercase tracking-widest">
                                  {activeTab === 'paid' ? 'No collections recorded for this date' : 'No pending EMIs for this date'}
                                </p>
                                <button onClick={() => { setActiveTab('pending'); setSelectedDate(format(today, 'yyyy-MM-dd')); }} className="text-[10px] font-bold text-[#13747d] underline underline-offset-4">Return to Today's Schedule</button>
                             </div>
                          </td>
                       </tr>
                    )}
                 </tbody>
              </table>
           </div>
        </div>
      </section>

      {/* 3. QUICK ASSISTANCE HUB */}
      <div className="relative overflow-hidden bg-[#1a2e35] rounded-[48px] p-12 text-white group shadow-2xl">
         <div className="relative z-10 flex flex-col md:flex-row justify-between items-center gap-10">
            <div className="space-y-4 max-w-lg">
               <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Operational Protocol</p>
               <h3 className="text-3xl font-black leading-tight">Sync Entire Portfolio Schedules & Generate Regional Recovery Documents</h3>
               <div className="flex gap-4 pt-4">
                  <button onClick={() => navigate('/reports')} className="bg-[#13747d] text-white px-10 py-4 rounded-[20px] font-black text-[10px] uppercase tracking-widest shadow-xl shadow-black/20 hover:scale-105 transition-transform">Generate Region Report</button>
                  <button onClick={() => navigate('/activity')} className="bg-white/10 text-white border border-white/20 px-10 py-4 rounded-[20px] font-black text-[10px] uppercase tracking-widest hover:bg-white/20 transition-all">Audit Ledger</button>
               </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
               <div className="p-6 bg-white/5 rounded-[32px] border border-white/10 text-center">
                  <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Upcoming 7D</p>
                  <p className="text-2xl font-black">₹{allEmis.filter(e => e.status !== EmiStatus.PAID && isAfter(parseISO(e.due_date), today) && isBefore(parseISO(e.due_date), addDays(today, 8))).reduce((s,e) => s + e.balance_amount, 0).toLocaleString()}</p>
               </div>
               <div className="p-6 bg-white/5 rounded-[32px] border border-white/10 text-center">
                  <p className="text-[9px] font-black text-slate-400 uppercase mb-2">Paid This Month</p>
                  <p className="text-2xl font-black">₹{allEmis.filter(e => e.status === EmiStatus.PAID && e.last_updated_at && parseISO(e.last_updated_at).getMonth() === today.getMonth()).reduce((s,e) => s + (e.emi_amount - e.balance_amount), 0).toLocaleString()}</p>
               </div>
            </div>
         </div>
         <ArrowLeftRight size={240} className="absolute right-[-5%] bottom-[-15%] opacity-5 rotate-12 group-hover:rotate-0 transition-transform duration-1000" />
      </div>

    </div>
  );
};

export default EmiTracker;
