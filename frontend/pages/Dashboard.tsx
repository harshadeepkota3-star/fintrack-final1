
import React, { useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  TrendingUp, Target, Star, Banknote, BarChart3, ArrowRight, Briefcase, AlertCircle, Users, Clock, ArrowUpRight, 
  MapPin, UserCircle, Calculator, Wallet, Activity, ShieldCheck, PieChart as PieIcon, CreditCard
} from 'lucide-react';
import { 
  Tooltip, ResponsiveContainer, 
  Cell, PieChart, Pie
} from 'recharts';
import { LoanStatus, LoanType, EmiStatus } from '../types';
import { format, isBefore, parseISO, startOfToday } from 'date-fns';
import { calculateOverdueAmount } from '../utils/calculations';

const MetricCard = ({ title, value, subtext, icon: Icon, colorClass, prefix = "₹", trend }: any) => (
  <div className="glass-card rounded-[32px] p-6 flex flex-col justify-between border border-white/40 shadow-sm group hover:bg-white transition-all">
    <div className="flex items-center gap-4 mb-3">
      <div className={`p-3 rounded-2xl ${colorClass} text-white shadow-lg group-hover:scale-110 transition-transform`}>
        <Icon size={18} />
      </div>
      <div className="flex-1 min-w-0">
        <h3 className="text-[#6a848c] text-[10px] font-bold uppercase tracking-widest truncate">{title}</h3>
        <p className="text-lg font-bold text-[#1a2e35]">{prefix}{typeof value === 'number' ? value.toLocaleString() : (value || '0')}</p>
      </div>
    </div>
    <div className="flex justify-between items-center">
      {subtext && <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter truncate max-w-[80%]">{subtext}</p>}
      {trend && <span className="text-[9px] font-black text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded-full">{trend}</span>}
    </div>
  </div>
);

const EntityStat = ({ label, total, active, inactive, icon: Icon, color }: any) => (
  <div className="bg-white/40 border border-white p-5 rounded-3xl space-y-4 shadow-sm hover:shadow-md transition-all">
    <div className="flex items-center gap-3">
      <div className={`p-2.5 rounded-xl ${color} text-white shadow-sm`}>
        <Icon size={16} />
      </div>
      <p className="text-[11px] font-black text-[#1a2e35] uppercase tracking-widest">{label}</p>
    </div>
    <div className="grid grid-cols-3 gap-2">
      <div className="text-center">
        <p className="text-[8px] font-bold text-slate-400 uppercase">Total</p>
        <p className="text-sm font-black text-slate-800">{total}</p>
      </div>
      <div className="text-center">
        <p className="text-[8px] font-bold text-emerald-400 uppercase">Active</p>
        <p className="text-sm font-black text-emerald-600">{active}</p>
      </div>
      <div className="text-center">
        <p className="text-[8px] font-bold text-rose-300 uppercase">Inact.</p>
        <p className="text-sm font-black text-rose-400">{inactive}</p>
      </div>
    </div>
  </div>
);

const Dashboard = () => {
  const data = dataStore.get();
  const today = startOfToday();

  const stats = useMemo(() => {
    // Financial Totals
    let principalLent = 0;
    let interestExpected = 0;
    let principalCollected = 0;
    let interestCollected = 0;
    
    // Risk Metrics
    let totalOverdue = 0;
    let overduePrincipal = 0;
    let overdueInterest = 0;

    // Payment Modes
    let cashTotal = 0;
    let upiTotal = 0;

    data.loans.forEach(loan => {
      if (loan.loan_status === LoanStatus.DELETED) return;
      principalLent += (loan.lending_amount || 0);
      interestExpected += (loan.interest_amount || 0);

      loan.schedule.forEach(emi => {
        if (emi.status !== EmiStatus.PAID && isBefore(parseISO(emi.due_date), today)) {
          const unpaidP = Math.max(0, emi.principal_component - emi.paid_principal);
          const unpaidI = Math.max(0, emi.interest_component - emi.paid_interest);
          overduePrincipal += unpaidP;
          overdueInterest += unpaidI;
          totalOverdue += (unpaidP + unpaidI);
        }
      });
    });

    data.allocations.forEach(a => {
      const payment = data.payments.find(p => p.payment_id === a.payment_id);
      if (!payment || payment.is_deleted) return;
      principalCollected += (a.principal_allocated || 0);
      interestCollected += (a.interest_allocated || 0);
    });

    data.payments.forEach(p => {
      if (p.is_deleted) return;
      p.mode_splits.forEach(s => {
        if (s.mode === 'Cash') cashTotal += s.amount;
        else if (s.mode === 'UPI') upiTotal += s.amount;
      });
    });

    const totalLent = principalLent + interestExpected;
    const totalCollected = principalCollected + interestCollected;
    const totalOutstanding = totalLent - totalCollected;
    const outstandingPrincipal = principalLent - principalCollected;
    const outstandingInterest = interestExpected - interestCollected;

    // Entity Counts with Inactive Logic
    const counts = {
      towns: {
        total: data.towns.filter(t => t.status !== 'Deleted').length,
        active: data.towns.filter(t => t.status === 'Active').length,
        inactive: data.towns.filter(t => t.status === 'Inactive').length
      },
      groups: {
        total: data.groups.filter(g => g.status !== 'Deleted').length,
        active: data.groups.filter(g => g.status === 'Active').length,
        inactive: data.groups.filter(g => g.status === 'Inactive').length
      },
      borrowers: {
        total: data.borrowers.filter(b => b.status !== 'Deleted').length,
        active: data.borrowers.filter(b => b.status === 'Active').length,
        inactive: data.borrowers.filter(b => b.status === 'Inactive').length
      },
      loans: {
        total: data.loans.filter(l => l.loan_status !== LoanStatus.DELETED).length,
        active: data.loans.filter(l => [LoanStatus.ACTIVE, LoanStatus.OVERDUE, LoanStatus.ENDING_SOON].includes(l.loan_status)).length,
        inactive: data.loans.filter(l => l.loan_status === LoanStatus.CLOSED).length
      }
    };

    const overdueGroupLoans = data.loans.filter(l => 
      l.loan_status !== LoanStatus.DELETED && 
      l.loan_type === LoanType.GROUP && 
      calculateOverdueAmount(l) > 0
    );

    return {
      principalLent, interestExpected, totalLent,
      principalCollected, interestCollected, totalCollected,
      totalOutstanding, outstandingPrincipal, outstandingInterest,
      totalOverdue, overduePrincipal, overdueInterest,
      cashTotal, upiTotal,
      overdueGroupLoans, counts,
      recoveryRate: totalLent > 0 ? (totalCollected / totalLent) * 100 : 0
    };
  }, [data, today]);

  const modeData = [
    { name: 'Cash', value: stats.cashTotal, fill: '#fb923c' },
    { name: 'UPI', value: stats.upiTotal, fill: '#8b5cf6' }
  ];

  return (
    <div className="space-y-10 pb-20 animate-in fade-in duration-700">
      
      {/* 1. FINANCIAL DEPLOYMENT (LENT METRICS) */}
      <section className="space-y-6">
        <div className="flex items-center gap-3 px-2">
          <Activity size={18} className="text-[#13747d]" />
          <h2 className="text-xs font-black text-[#13747d] uppercase tracking-[0.2em]">Asset Deployment Hub</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard title="Principal Lent" value={stats.principalLent} icon={Banknote} colorClass="bg-indigo-600" subtext="Capital base deployed" />
          <MetricCard title="Interest Expected" value={stats.interestExpected} icon={TrendingUp} colorClass="bg-emerald-600" subtext="Projected total profit" />
          <MetricCard title="Total Lent (P+I)" value={stats.totalLent} icon={Calculator} colorClass="bg-slate-800" subtext="Gross Exposure" />
        </div>
      </section>

      {/* 2. RECOVERY & COLLECTION (COLLECTED METRICS) */}
      <section className="space-y-6">
        <div className="flex items-center gap-3 px-2">
          <Wallet size={18} className="text-emerald-600" />
          <h2 className="text-xs font-black text-emerald-600 uppercase tracking-[0.2em]">Recovery Analytics</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard title="Principal Collected" value={stats.principalCollected} icon={Target} colorClass="bg-indigo-400" subtext="Capital retrieved" />
          <MetricCard title="Interest Collected" value={stats.interestCollected} icon={Star} colorClass="bg-amber-500" subtext="Profit realized" />
          <MetricCard title="Total Collected (P+I)" value={stats.totalCollected} icon={ShieldCheck} colorClass="bg-emerald-500" subtext={`Progress: ${stats.recoveryRate.toFixed(1)}%`} />
        </div>
      </section>

      {/* 3. OUTSTANDING PORTFOLIO (REMAINING METRICS) */}
      <section className="space-y-6">
        <div className="flex items-center gap-3 px-2">
          <Clock size={18} className="text-amber-600" />
          <h2 className="text-xs font-black text-amber-600 uppercase tracking-[0.2em]">Outstanding Liability</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard title="Principal Outstanding" value={stats.outstandingPrincipal} icon={Banknote} colorClass="bg-indigo-200 text-indigo-700" subtext="Remaining Capital" />
          <MetricCard title="Interest Outstanding" value={stats.outstandingInterest} icon={Clock} colorClass="bg-amber-200 text-amber-700" subtext="Remaining Profit" />
          <MetricCard title="Total Outstanding (P+I)" value={stats.totalOutstanding} icon={AlertCircle} colorClass="bg-rose-100 text-rose-600" subtext="Net portfolio gap" />
        </div>
      </section>

      {/* 4. RISK & CHANNELS (OVERDUE & PAYMENTS) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Overdue Block */}
        <div className="lg:col-span-8 glass-card rounded-[40px] p-8 border border-rose-100 shadow-sm bg-rose-50/10">
           <div className="flex justify-between items-center mb-8">
              <div>
                <h3 className="text-sm font-black text-rose-900 uppercase tracking-widest mb-1 flex items-center gap-2">
                  <AlertCircle size={20} /> Critical Arrears Profile
                </h3>
                <p className="text-[10px] text-rose-400 font-bold uppercase tracking-widest">Breached schedules breakdown</p>
              </div>
              <div className="bg-rose-500 text-white px-6 py-2.5 rounded-2xl shadow-lg font-black text-xs uppercase">
                ₹{stats.totalOverdue.toLocaleString()} Overdue Total
              </div>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-6 bg-white rounded-3xl border border-rose-50 flex justify-between items-center">
                 <div>
                    <p className="text-[9px] font-bold text-rose-400 uppercase">Overdue Principal</p>
                    <p className="text-xl font-black text-slate-800">₹{stats.overduePrincipal.toLocaleString()}</p>
                 </div>
                 <div className="w-1.5 h-10 bg-rose-200 rounded-full"></div>
              </div>
              <div className="p-6 bg-white rounded-3xl border border-rose-50 flex justify-between items-center">
                 <div>
                    <p className="text-[9px] font-bold text-rose-400 uppercase">Overdue Interest</p>
                    <p className="text-xl font-black text-slate-800">₹{stats.overdueInterest.toLocaleString()}</p>
                 </div>
                 <div className="w-1.5 h-10 bg-rose-400 rounded-full"></div>
              </div>
              <div className="md:col-span-2 p-6 bg-white/40 rounded-3xl border border-rose-100">
                 <p className="text-[9px] font-black text-rose-900 uppercase tracking-widest mb-4">Affected Groups Registry</p>
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[120px] overflow-y-auto custom-scrollbar pr-2">
                    {stats.overdueGroupLoans.map(loan => (
                      <div key={loan.loan_id} className="flex justify-between items-center bg-white p-3 rounded-xl border border-rose-50">
                        <span className="text-[10px] font-bold text-slate-600 truncate max-w-[120px]">{data.groups.find(g => g.group_id === loan.group_id)?.group_name}</span>
                        <span className="text-[10px] font-black text-rose-600">₹{calculateOverdueAmount(loan).toLocaleString()}</span>
                      </div>
                    ))}
                    {stats.overdueGroupLoans.length === 0 && <p className="text-[10px] text-emerald-600 font-bold py-4">No group arrears detected.</p>}
                 </div>
              </div>
           </div>
        </div>

        {/* Payment Channels Split */}
        <div className="lg:col-span-4 glass-card rounded-[40px] p-8 border border-indigo-50 shadow-sm flex flex-col items-center">
           <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-8">Payment Mode Velocity</h3>
           <div className="w-full h-40 relative">
              <ResponsiveContainer width="100%" height="100%">
                 <PieChart>
                    <Pie data={modeData} innerRadius={50} outerRadius={70} paddingAngle={8} dataKey="value">
                       {modeData.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.fill} />)}
                    </Pie>
                    <Tooltip contentStyle={{borderRadius: '16px', fontSize: '10px'}} />
                 </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                 <CreditCard size={18} className="text-slate-300 mb-1" />
                 <span className="text-[10px] font-black text-slate-800">Split</span>
              </div>
           </div>
           <div className="grid grid-cols-2 gap-4 w-full mt-6">
              <div className="bg-orange-50 p-4 rounded-2xl text-center border border-orange-100">
                 <p className="text-[8px] font-bold text-orange-600 uppercase mb-1">Cash Pool</p>
                 <p className="text-xs font-black text-slate-800">₹{stats.cashTotal.toLocaleString()}</p>
              </div>
              <div className="bg-violet-50 p-4 rounded-2xl text-center border border-violet-100">
                 <p className="text-[8px] font-bold text-violet-600 uppercase mb-1">UPI Pool</p>
                 <p className="text-xs font-black text-slate-800">₹{stats.upiTotal.toLocaleString()}</p>
              </div>
           </div>
        </div>
      </section>

      {/* 5. SYSTEM INVENTORY (ACTIVE / INACTIVE STATUS BREAKDOWNS) */}
      <section className="space-y-6">
        <div className="flex items-center gap-3 px-2">
          <PieIcon size={18} className="text-[#13747d]" />
          <h2 className="text-xs font-black text-[#13747d] uppercase tracking-[0.2em]">Operational Master Inventory</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <EntityStat label="Groups" total={stats.counts.groups.total} active={stats.counts.groups.active} inactive={stats.counts.groups.inactive} icon={Users} color="bg-indigo-500" />
          <EntityStat label="Loans" total={stats.counts.loans.total} active={stats.counts.loans.active} inactive={stats.counts.loans.inactive} icon={Briefcase} color="bg-[#13747d]" />
          <EntityStat label="Borrowers" total={stats.counts.borrowers.total} active={stats.counts.borrowers.active} inactive={stats.counts.borrowers.inactive} icon={UserCircle} color="bg-amber-500" />
          <EntityStat label="Towns" total={stats.counts.towns.total} active={stats.counts.towns.active} inactive={stats.counts.towns.inactive} icon={MapPin} color="bg-slate-700" />
        </div>
      </section>

      {/* Unified Access Hub */}
      <div className="relative overflow-hidden bg-slate-900 rounded-[48px] p-10 md:p-14 text-white group shadow-2xl transition-all hover:scale-[1.01]">
          <div className="relative z-10 space-y-8">
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Central Registry Hub</p>
                <h3 className="text-3xl font-bold leading-tight max-w-lg">Manage All Operational Verticals From A Unified Management Protocol</h3>
              </div>
              <div className="flex flex-wrap gap-4">
                <button onClick={() => window.location.hash = '/loans'} className="bg-[#13747d] text-white font-bold text-[11px] px-10 py-4 rounded-[20px] hover:bg-[#1e929c] transition-all flex items-center gap-3 shadow-xl shadow-black/20 uppercase tracking-widest">
                  Issue Loans
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => window.location.hash = '/reports'} className="bg-white/10 text-white border border-white/20 font-bold text-[11px] px-10 py-4 rounded-[20px] hover:bg-white/20 transition-all uppercase tracking-widest">
                  View Statistics
                </button>
              </div>
          </div>
          <Users size={220} className="absolute right-[-2%] bottom-[-10%] opacity-10 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-1000" />
      </div>

    </div>
  );
};

export default Dashboard;
