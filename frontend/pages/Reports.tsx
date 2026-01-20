
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  FileDown, Filter, Printer, CheckCircle, 
  Calendar, MapPin, Briefcase, FileText, Search, AlertCircle, PieChart as PieIcon, BarChart3, Users, CreditCard, ChevronDown, Download, UserCheck
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend, AreaChart, Area
} from 'recharts';
import * as XLSX from 'xlsx';
import { calculateOverdueAmount, getAggregatedLoanStatus } from '../utils/calculations';
import { isSameDay, parseISO, startOfToday, format, isWithinInterval, startOfDay, endOfDay } from 'date-fns';
import { LoanStatus, EmiStatus } from '../types';

type ReportTab = 'summary' | 'payments' | 'loans' | 'groups' | 'borrowers';

const Reports = () => {
  const [data] = useState(dataStore.get());
  const [activeTab, setActiveTab] = useState<ReportTab>('summary');
  
  // Filters
  const [dateFilter, setDateFilter] = useState({ start: '', end: '' });
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const today = startOfToday();

  // Calculated Stats
  const stats = useMemo(() => {
    const totalLoans = data.loans.filter(l => l.loan_status !== LoanStatus.DELETED);
    const activeLoans = totalLoans.filter(l => l.loan_status === LoanStatus.ACTIVE);
    const overdueLoans = totalLoans.filter(l => calculateOverdueAmount(l) > 0);
    const closedLoans = totalLoans.filter(l => l.loan_status === LoanStatus.CLOSED);

    const loanDistribution = [
      { name: 'Active', value: activeLoans.length, fill: '#13747d' },
      { name: 'Overdue', value: overdueLoans.length, fill: '#f43f5e' },
      { name: 'Closed', value: closedLoans.length, fill: '#10b981' }
    ];

    const collectionsByDate: Record<string, number> = {};
    data.payments.filter(p => !p.is_deleted).forEach(p => {
      const d = format(parseISO(p.payment_date), 'dd MMM');
      collectionsByDate[d] = (collectionsByDate[d] || 0) + p.amount_paid;
    });

    const collectionsChart = Object.entries(collectionsByDate).map(([date, amount]) => ({ date, amount })).slice(-7);

    return { loanDistribution, collectionsChart, overdueLoans, activeLoans, closedLoans };
  }, [data]);

  // Tab Filtering Logic
  const filteredPayments = useMemo(() => {
    return data.payments.filter(p => {
      if (p.is_deleted) return false;
      let matchesDate = true;
      if (dateFilter.start || dateFilter.end) {
        const pDate = parseISO(p.payment_date);
        const start = dateFilter.start ? startOfDay(parseISO(dateFilter.start)) : parseISO('2000-01-01');
        const end = dateFilter.end ? endOfDay(parseISO(dateFilter.end)) : new Date();
        matchesDate = isWithinInterval(pDate, { start, end });
      }
      return matchesDate;
    }).sort((a,b) => b.payment_date.localeCompare(a.payment_date));
  }, [data.payments, dateFilter]);

  const filteredLoansList = useMemo(() => {
    return data.loans.filter(l => {
      if (l.loan_status === LoanStatus.DELETED) return false;
      const matchesStatus = statusFilter === 'All' || l.loan_status === statusFilter;
      const group = l.group_id ? data.groups.find(g => g.group_id === l.group_id) : null;
      const borrower = l.borrower_id ? data.borrowers.find(b => b.borrower_id === l.borrower_id) : null;
      const ownerName = (l.loan_type === 'Group' ? group?.group_name : borrower?.full_name) || '';
      const matchesSearch = ownerName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [data.loans, statusFilter, searchQuery, data.groups, data.borrowers]);

  const filteredGroupsList = useMemo(() => {
    return data.groups.filter(g => {
      if (g.status === 'Deleted') return false;
      return g.group_name.toLowerCase().includes(searchQuery.toLowerCase());
    });
  }, [data.groups, searchQuery]);

  const handlePrint = () => {
    window.print();
  };

  const exportToExcel = (tableData: any[], fileName: string) => {
    const ws = XLSX.utils.json_to_sheet(tableData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `${fileName}_${format(new Date(), 'yyyyMMdd')}.xlsx`);
  };

  return (
    <div className="space-y-8 pb-10">
      {/* Tab Navigation */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10 print:hidden">
        <div className="flex gap-2 p-1.5 bg-white/40 rounded-3xl border border-white/50 backdrop-blur-md">
           {[
             { id: 'summary', label: 'Summary', icon: <BarChart3 size={14}/> },
             { id: 'payments', label: 'Payments', icon: <CreditCard size={14}/> },
             { id: 'loans', label: 'Loans', icon: <Briefcase size={14}/> },
             { id: 'groups', label: 'Groups', icon: <Users size={14}/> },
             { id: 'borrowers', label: 'Borrowers', icon: <UserCheck size={14}/> },
           ].map(tab => (
             <button 
               key={tab.id}
               onClick={() => setActiveTab(tab.id as ReportTab)}
               className={`px-6 py-2.5 rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 ${activeTab === tab.id ? 'bg-[#13747d] text-white shadow-lg' : 'text-slate-400 hover:bg-white/40'}`}
             >
               {tab.icon} {tab.label}
             </button>
           ))}
        </div>
        <div className="flex gap-4">
           <button onClick={handlePrint} className="bg-white text-slate-700 px-6 py-3 rounded-2xl font-bold text-xs shadow-sm border border-slate-100 flex items-center gap-2 hover:bg-slate-50">
             <Printer size={16} /> Print Report
           </button>
        </div>
      </div>

      {/* SUMMARY TAB */}
      {activeTab === 'summary' && (
        <div className="space-y-8 animate-in fade-in duration-500 print:hidden">
           <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="glass-card p-6 rounded-[32px] border border-white">
                 <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Gross Liability</p>
                 <p className="text-2xl font-black text-[#1a2e35]">₹{data.loans.reduce((s,l) => s + (l.loan_status !== 'Deleted' ? l.lending_amount + l.interest_amount : 0), 0).toLocaleString()}</p>
              </div>
              <div className="glass-card p-6 rounded-[32px] border border-white">
                 <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Total Collected</p>
                 <p className="text-2xl font-black text-emerald-600">₹{data.payments.reduce((s,p) => s + (p.is_deleted ? 0 : p.amount_paid), 0).toLocaleString()}</p>
              </div>
              <div className="glass-card p-6 rounded-[32px] border border-white">
                 <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Risk Portfolio</p>
                 <p className="text-2xl font-black text-rose-500">₹{data.loans.reduce((s,l) => s + (l.loan_status !== 'Deleted' ? calculateOverdueAmount(l) : 0), 0).toLocaleString()}</p>
              </div>
              <div className="glass-card p-6 rounded-[32px] border border-white">
                 <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Active Contracts</p>
                 <p className="text-2xl font-black text-[#13747d]">{stats.activeLoans.length}</p>
              </div>
           </div>

           <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-8 glass-card p-10 rounded-[40px] border border-white">
                 <h3 className="text-sm font-bold text-[#1a2e35] uppercase mb-8 flex items-center gap-2"><BarChart3 size={18} className="text-[#13747d]"/> Collection Velocity (Last 7 Active Days)</h3>
                 <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                       <AreaChart data={stats.collectionsChart}>
                          <defs>
                             <linearGradient id="colorAmt" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#13747d" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="#13747d" stopOpacity={0}/>
                             </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 'bold', fill: '#94a3b8'}} />
                          <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 'bold', fill: '#94a3b8'}} />
                          <Tooltip contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.1)'}} />
                          <Area type="monotone" dataKey="amount" stroke="#13747d" strokeWidth={3} fillOpacity={1} fill="url(#colorAmt)" />
                       </AreaChart>
                    </ResponsiveContainer>
                 </div>
              </div>
              <div className="lg:col-span-4 glass-card p-10 rounded-[40px] border border-white flex flex-col items-center">
                 <h3 className="text-sm font-bold text-[#1a2e35] uppercase mb-8">Loan Maturity Distribution</h3>
                 <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                       <PieChart>
                          <Pie data={stats.loanDistribution} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                             {stats.loanDistribution.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.fill} />)}
                          </Pie>
                          <Tooltip />
                          <Legend />
                       </PieChart>
                    </ResponsiveContainer>
                 </div>
              </div>
           </div>
        </div>
      )}

      {/* PAYMENTS TAB */}
      {activeTab === 'payments' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
           <div className="glass-card p-8 rounded-[32px] border border-white flex flex-col md:flex-row gap-6 items-end print:hidden">
              <div className="flex-1 space-y-2">
                 <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Start Date</label>
                 <input type="date" className="w-full px-5 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold" value={dateFilter.start} onChange={e => setDateFilter({...dateFilter, start: e.target.value})} />
              </div>
              <div className="flex-1 space-y-2">
                 <label className="text-[10px] font-bold text-slate-400 uppercase px-1">End Date</label>
                 <input type="date" className="w-full px-5 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold" value={dateFilter.end} onChange={e => setDateFilter({...dateFilter, end: e.target.value})} />
              </div>
              <button 
                onClick={() => exportToExcel(filteredPayments, 'Payments')}
                className="bg-emerald-500 text-white px-6 py-3 rounded-2xl font-bold text-xs flex items-center gap-2 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20"
              >
                <Download size={16} /> Excel Export
              </button>
           </div>

           <div className="glass-card rounded-[40px] overflow-hidden border border-white shadow-sm">
              <div className="p-8 bg-slate-900 text-white flex justify-between items-center print:bg-white print:text-black print:border-b">
                 <h3 className="text-sm font-bold uppercase tracking-widest">Payment Transaction Document</h3>
                 <span className="text-[10px] opacity-60">{format(new Date(), 'dd MMM yyyy')}</span>
              </div>
              <table className="w-full text-left">
                 <thead className="bg-slate-50/50 border-b border-white">
                    <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                       <th className="px-8 py-4">Date</th>
                       <th className="px-8 py-4">Holder</th>
                       <th className="px-8 py-4">Loan ID</th>
                       <th className="px-8 py-4 text-center">Mode</th>
                       <th className="px-8 py-4 text-right">Amount</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-white/20">
                    {filteredPayments.map(p => {
                       const l = data.loans.find(x => x.loan_id === p.loan_id);
                       const g = data.groups.find(x => x.group_id === l?.group_id);
                       const b = data.borrowers.find(x => x.borrower_id === l?.borrower_id);
                       return (
                         <tr key={p.payment_id} className="hover:bg-white/40 transition-colors">
                            <td className="px-8 py-5 text-[11px] font-bold text-[#1a2e35]">{p.payment_date}</td>
                            <td className="px-8 py-5 text-[11px] font-bold text-[#1a2e35]">{l?.loan_type === 'Group' ? g?.group_name : b?.full_name}</td>
                            <td className="px-8 py-5 text-[9px] font-mono text-slate-400">#{p.loan_id.slice(0,8)}</td>
                            <td className="px-8 py-5 text-center">
                               <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase ${p.mode_splits[0].mode === 'Cash' ? 'bg-orange-50 text-orange-600' : 'bg-indigo-50 text-indigo-600'}`}>{p.mode_splits[0].mode}</span>
                            </td>
                            <td className="px-8 py-5 text-right text-[11px] font-black text-emerald-600">₹{p.amount_paid.toLocaleString()}</td>
                         </tr>
                       );
                    })}
                 </tbody>
              </table>
           </div>
        </div>
      )}

      {/* GROUPS TAB */}
      {activeTab === 'groups' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
           <div className="glass-card p-8 rounded-[32px] border border-white flex flex-col md:flex-row gap-6 items-end print:hidden">
              <div className="flex-[2] space-y-2 w-full">
                 <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Search Group Name</label>
                 <div className="relative">
                   <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                   <input type="text" className="w-full pl-12 pr-4 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold" placeholder="Portfolio label..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                 </div>
              </div>
              <button 
                onClick={() => exportToExcel(filteredGroupsList, 'Groups')}
                className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold text-xs flex items-center gap-2 hover:bg-indigo-700 shadow-lg shadow-indigo-600/20"
              >
                <Download size={16} /> Excel Export
              </button>
           </div>

           <div className="glass-card rounded-[40px] overflow-hidden border border-white shadow-sm">
              <div className="p-8 bg-slate-900 text-white flex justify-between items-center print:bg-white print:text-black print:border-b">
                 <h3 className="text-sm font-bold uppercase tracking-widest">Portfolio Group Registry Report</h3>
                 <span className="text-[10px] opacity-60">{format(new Date(), 'dd MMM yyyy')}</span>
              </div>
              <table className="w-full text-left">
                 <thead className="bg-slate-50/50 border-b border-white">
                    <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                       <th className="px-8 py-4">Group Label</th>
                       <th className="px-8 py-4">Region</th>
                       <th className="px-8 py-4 text-center">Members</th>
                       <th className="px-8 py-4 text-center">Active Assets</th>
                       <th className="px-8 py-4 text-right">Exposure</th>
                       <th className="px-8 py-4 text-right">Collected</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-white/20">
                    {filteredGroupsList.map(g => {
                       const town = data.towns.find(t => t.town_id === g.town_id);
                       const members = data.borrowers.filter(b => b.group_id === g.group_id && b.status !== 'Deleted');
                       const gLoans = data.loans.filter(l => l.group_id === g.group_id && l.loan_status !== 'Deleted');
                       const gross = gLoans.reduce((s, l) => s + l.lending_amount + l.interest_amount, 0);
                       const collected = data.payments.filter(p => !p.is_deleted && gLoans.some(l => l.loan_id === p.loan_id)).reduce((s, p) => s + p.amount_paid, 0);
                       return (
                         <tr key={g.group_id} className="hover:bg-white/40 transition-colors">
                            <td className="px-8 py-5 text-[11px] font-black text-[#1a2e35]">{g.group_name}</td>
                            <td className="px-8 py-5 text-[11px] font-bold text-slate-500">{town?.town_name || 'N/A'}</td>
                            <td className="px-8 py-5 text-center text-[11px] font-bold">{members.length}</td>
                            <td className="px-8 py-5 text-center text-[11px] font-bold">{gLoans.length}</td>
                            <td className="px-8 py-5 text-right text-[11px] font-black text-[#1a2e35]">₹{gross.toLocaleString()}</td>
                            <td className="px-8 py-5 text-right text-[11px] font-black text-emerald-600">₹{collected.toLocaleString()}</td>
                         </tr>
                       );
                    })}
                    {filteredGroupsList.length === 0 && (
                      <tr><td colSpan={6} className="py-20 text-center text-slate-400 italic font-medium">No groups found in the portfolio hub.</td></tr>
                    )}
                 </tbody>
              </table>
           </div>
        </div>
      )}

      {/* LOANS TAB */}
      {activeTab === 'loans' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
           <div className="glass-card p-8 rounded-[32px] border border-white flex flex-col md:flex-row gap-6 items-end print:hidden">
              <div className="flex-1 space-y-2">
                 <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Status Filter</label>
                 <select className="w-full px-5 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                    <option value="All">All Active States</option>
                    <option value={LoanStatus.ACTIVE}>Active Only</option>
                    <option value={LoanStatus.OVERDUE}>Overdue Assets</option>
                    <option value={LoanStatus.CLOSED}>Closed Contracts</option>
                    <option value={LoanStatus.ENDING_SOON}>Ending Soon</option>
                 </select>
              </div>
              <div className="flex-[2] space-y-2">
                 <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Search Holder</label>
                 <div className="relative">
                   <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                   <input type="text" className="w-full pl-12 pr-4 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold" placeholder="Name or ID..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
                 </div>
              </div>
              <button 
                onClick={() => exportToExcel(filteredLoansList, 'Loans')}
                className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold text-xs flex items-center gap-2 hover:bg-indigo-700 shadow-lg shadow-indigo-600/20"
              >
                <Download size={16} /> Excel Export
              </button>
           </div>

           <div className="glass-card rounded-[40px] overflow-hidden border border-white shadow-sm">
              <div className="p-8 bg-slate-900 text-white flex justify-between items-center print:bg-white print:text-black print:border-b">
                 <h3 className="text-sm font-bold uppercase tracking-widest">Master Loan Registry Report</h3>
                 <span className="text-[10px] opacity-60">{format(new Date(), 'dd MMM yyyy')}</span>
              </div>
              <table className="w-full text-left">
                 <thead className="bg-slate-50/50 border-b border-white">
                    <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                       <th className="px-8 py-4">Asset Holder</th>
                       <th className="px-8 py-4">Type</th>
                       <th className="px-8 py-4 text-center">Status</th>
                       <th className="px-8 py-4 text-right">Lent</th>
                       <th className="px-8 py-4 text-right">Collected</th>
                       <th className="px-8 py-4 text-right">Outstanding</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-white/20">
                    {filteredLoansList.map(l => {
                       const group = l.group_id ? data.groups.find(g => g.group_id === l.group_id) : null;
                       const borrower = l.borrower_id ? data.borrowers.find(b => b.borrower_id === l.borrower_id) : null;
                       const collected = data.payments.filter(p => p.loan_id === l.loan_id && !p.is_deleted).reduce((s,p) => s + p.amount_paid, 0);
                       const gross = l.lending_amount + l.interest_amount;
                       const status = getAggregatedLoanStatus(l);
                       return (
                         <tr key={l.loan_id} className="hover:bg-white/40 transition-colors">
                            <td className="px-8 py-5">
                               <p className="text-[11px] font-black text-[#1a2e35]">{l.loan_type === 'Group' ? group?.group_name : borrower?.full_name}</p>
                               <p className="text-[9px] font-bold text-slate-400 uppercase">Maturity: {l.end_date}</p>
                            </td>
                            <td className="px-8 py-5 text-[10px] font-bold text-slate-500 uppercase">{l.loan_type}</td>
                            <td className="px-8 py-5 text-center">
                               <span className={`px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${
                                 status === LoanStatus.OVERDUE ? 'bg-rose-50 text-rose-600' : 
                                 status === LoanStatus.CLOSED ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600'
                               }`}>{status}</span>
                            </td>
                            <td className="px-8 py-5 text-right text-[11px] font-bold">₹{l.lending_amount.toLocaleString()}</td>
                            <td className="px-8 py-5 text-right text-[11px] font-bold text-emerald-600">₹{collected.toLocaleString()}</td>
                            <td className="px-8 py-5 text-right text-[11px] font-black text-rose-500">₹{(gross - collected).toLocaleString()}</td>
                         </tr>
                       );
                    })}
                 </tbody>
              </table>
           </div>
        </div>
      )}

      {/* BORROWERS TAB (LIST EXPORT) */}
      {activeTab === 'borrowers' && (
        <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">
           <div className="glass-card p-8 rounded-[32px] border border-white flex justify-between items-center print:hidden">
              <div>
                 <h3 className="text-sm font-bold text-[#1a2e35] uppercase">Regional Custodian Pool</h3>
                 <p className="text-[10px] font-bold text-slate-400 uppercase mt-1">Total {data.borrowers.filter(b => b.status !== 'Deleted').length} registered individuals</p>
              </div>
              <button 
                onClick={() => exportToExcel(data.borrowers.filter(b => b.status !== 'Deleted'), 'Borrowers')}
                className="bg-[#13747d] text-white px-8 py-4 rounded-[24px] font-black text-[10px] uppercase tracking-widest flex items-center gap-2"
              >
                <Download size={16} /> Export Master List
              </button>
           </div>

           <div className="glass-card rounded-[40px] overflow-hidden border border-white shadow-sm">
              <table className="w-full text-left">
                 <thead className="bg-slate-50/50 border-b border-white">
                    <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                       <th className="px-8 py-4">Custodian Name</th>
                       <th className="px-8 py-4">Contact</th>
                       <th className="px-8 py-4">Region</th>
                       <th className="px-8 py-4 text-center">Status</th>
                       <th className="px-8 py-4 text-right">Joined Date</th>
                    </tr>
                 </thead>
                 <tbody className="divide-y divide-white/20">
                    {data.borrowers.filter(b => b.status !== 'Deleted').map(b => {
                       const town = data.towns.find(t => t.town_id === b.town_id);
                       return (
                         <tr key={b.borrower_id} className="hover:bg-white/40 transition-colors">
                            <td className="px-8 py-5">
                               <p className="text-[11px] font-black text-[#1a2e35]">{b.full_name}</p>
                               <p className="text-[9px] font-bold text-slate-400 uppercase">s/o: {b.parent_name}</p>
                            </td>
                            <td className="px-8 py-5 text-[11px] font-bold text-slate-500">{b.phone_number}</td>
                            <td className="px-8 py-5 text-[11px] font-bold text-slate-500">{town?.town_name}</td>
                            <td className="px-8 py-5 text-center">
                               <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase bg-emerald-50 text-emerald-600">{b.status}</span>
                            </td>
                            <td className="px-8 py-5 text-right text-[11px] text-slate-400">{format(parseISO(b.created_date), 'dd MMM yyyy')}</td>
                         </tr>
                       );
                    })}
                 </tbody>
              </table>
           </div>
        </div>
      )}

      {/* CUSTOM PRINT FOOTER */}
      <div className="hidden print:block mt-10 pt-8 border-t border-slate-200 text-center">
         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">FinTrack - Proprietary Asset Registry Document</p>
         <p className="text-[8px] text-slate-300 mt-1 uppercase tracking-tighter">Generated by System Admin on {format(new Date(), 'PPpp')}</p>
      </div>

      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          .glass-card { background: transparent !important; border: 1px solid #eee !important; box-shadow: none !important; backdrop-filter: none !important; }
          .sidebar-item-active { background: transparent !important; color: black !important; }
          aside, nav, header, .print\\:hidden { display: none !important; }
          main { margin-left: 0 !important; padding: 0 !important; }
          table { width: 100% !important; border-collapse: collapse !important; }
          th, td { border-bottom: 1px solid #f1f5f9 !important; padding: 8px !important; font-size: 10px !important; }
          th { color: #64748b !important; text-transform: uppercase !important; }
        }
      `}</style>
    </div>
  );
};

export default Reports;
