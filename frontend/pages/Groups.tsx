
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
// Added Edit2 to the imports from lucide-react
import { Users, Plus, Shield, MapPin, Phone, Search, UserCheck, Trash2, ArrowLeft, Briefcase, UserPlus, UserMinus, Star, Trash, Eye, Banknote, Wallet, CreditCard, ChevronRight, Edit2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Groups = () => {
  const [data, setData] = useState(dataStore.get());
  const [isAdding, setIsAdding] = useState(false);
  const [activeTab, setActiveTab] = useState<'list' | 'detail'>('list');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  
  const [form, setForm] = useState({
    group_name: '',
    town_id: '',
    group_leader_id: ''
  });

  const navigate = useNavigate();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      dataStore.addGroup(form);
      setData(dataStore.get());
      setIsAdding(false);
      setForm({ group_name: '', town_id: '', group_leader_id: '' });
    } catch (err: any) {
      alert(err.message);
    }
  };

  const selectedGroup = useMemo(() => data.groups.find(g => g.group_id === selectedGroupId), [data, selectedGroupId]);
  const groupMembers = useMemo(() => data.borrowers.filter(b => b.group_id === selectedGroupId && b.status !== 'Deleted'), [data, selectedGroupId]);
  const groupLoans = useMemo(() => data.loans.filter(l => l.group_id === selectedGroupId && l.loan_status !== 'Deleted'), [data, selectedGroupId]);
  const unassignedBorrowers = useMemo(() => data.borrowers.filter(b => !b.group_id && b.status !== 'Deleted'), [data]);

  const filteredGroups = data.groups.filter(g => 
    g.status !== 'Deleted' && g.group_name.toLowerCase().includes(search.toLowerCase())
  );

  const getLeader = (id: string) => data.borrowers.find(b => b.borrower_id === id);

  const availableLeaders = useMemo(() => {
    const busyLeaderIds = data.groups.filter(g => g.status === 'Active').map(g => g.group_leader_id);
    return data.borrowers.filter(b => b.status === 'Active' && !busyLeaderIds.includes(b.borrower_id));
  }, [data]);

  const handleRemoveMember = (bid: string) => {
    if (!selectedGroupId) return;
    if (confirm("Remove this member from the group? They will go back to the unassigned pool.")) {
      try {
        dataStore.removeMemberFromGroup(selectedGroupId, bid);
        setData(dataStore.get());
      } catch (err: any) { alert(err.message); }
    }
  };

  const handleDeleteMemberCompletely = (bid: string) => {
    if (confirm("Soft-delete this borrower from the entire system? This cannot be undone.")) {
      try {
        dataStore.softDelete('borrower', bid);
        setData(dataStore.get());
      } catch (err: any) { alert(err.message); }
    }
  };

  const handleAddMember = (bid: string) => {
    if (!selectedGroupId) return;
    try {
      dataStore.addMemberToGroup(selectedGroupId, bid);
      setData(dataStore.get());
    } catch (err: any) { alert(err.message); }
  };

  const groupPerformance = useMemo(() => {
    if (!selectedGroupId) return null;
    let principal = 0;
    let interest = 0;
    let collected = 0;
    let cash = 0;
    let upi = 0;

    const relevantLoanIds = new Set(groupLoans.map(l => l.loan_id));

    data.loans.filter(l => relevantLoanIds.has(l.loan_id)).forEach(l => {
      principal += l.lending_amount;
      interest += l.interest_amount;
      l.schedule.forEach(e => {
        if (e.status === 'Paid') collected += e.emi_amount;
      });
    });

    data.payments.filter(p => !p.is_deleted && relevantLoanIds.has(p.loan_id)).forEach(p => {
      p.mode_splits.forEach(s => {
        if (s.mode === 'Cash') cash += s.amount;
        else upi += s.amount;
      });
    });

    return { principal, interest, collected, cash, upi, outstanding: (principal + interest) - collected };
  }, [data, selectedGroupId, groupLoans]);

  if (activeTab === 'detail' && selectedGroup) {
    const town = data.towns.find(t => t.town_id === selectedGroup.town_id);
    const leader = getLeader(selectedGroup.group_leader_id);

    return (
      <div className="space-y-8 pb-10">
        <button onClick={() => setActiveTab('list')} className="flex items-center gap-2 text-[#6a848c] font-bold text-sm hover:text-[#13747d] transition-colors mb-4">
          <ArrowLeft size={18} /> Back to Hub
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-8">
            {/* Header Card */}
            <div className="glass-card p-10 rounded-[40px] shadow-sm relative overflow-hidden">
               <div className="relative z-10">
                  <div className="flex justify-between items-start mb-10">
                    <div>
                      <span className="px-3 py-1 bg-[#13747d]/10 text-[#13747d] rounded-full text-[10px] font-bold uppercase tracking-widest mb-4 inline-block">Portfolio Group</span>
                      <h3 className="text-3xl font-bold text-[#1a2e35]">{selectedGroup.group_name}</h3>
                      <p className="flex items-center gap-1 text-xs font-bold text-[#6a848c] mt-2 uppercase">
                        <MapPin size={14} className="text-[#13747d]" /> {town?.town_name} Region
                      </p>
                    </div>
                    <div className="bg-emerald-50 px-4 py-2 rounded-2xl border border-emerald-100 text-emerald-600 flex items-center gap-2 text-xs font-bold uppercase">
                      <Shield size={16} /> Verified Active
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Members</p>
                      <p className="text-xl font-bold text-[#1a2e35]">{groupMembers.length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Active Assets</p>
                      <p className="text-xl font-bold text-[#13747d]">{groupLoans.filter(l => l.loan_status === 'Active').length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Collected</p>
                      <p className="text-xl font-bold text-emerald-600">₹{groupPerformance?.collected.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Outstanding</p>
                      <p className="text-xl font-bold text-rose-500">₹{groupPerformance?.outstanding.toLocaleString()}</p>
                    </div>
                  </div>
               </div>
               <Users size={120} className="absolute right-[-2%] bottom-[-5%] opacity-5 -rotate-12" />
            </div>

            {/* Collection Split Analysis for Group */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="glass-card p-6 rounded-[32px] border border-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center">
                    <Banknote size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Group Cash Intake</p>
                    <p className="text-xl font-black text-[#1a2e35]">₹{groupPerformance?.cash.toLocaleString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full uppercase">
                    {groupPerformance && groupPerformance.collected > 0 ? ((groupPerformance.cash / groupPerformance.collected) * 100).toFixed(0) : 0}%
                  </p>
                </div>
              </div>
              <div className="glass-card p-6 rounded-[32px] border border-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-50 text-indigo-600 rounded-xl flex items-center justify-center">
                    <Wallet size={20} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Group UPI Intake</p>
                    <p className="text-xl font-black text-[#1a2e35]">₹{groupPerformance?.upi.toLocaleString()}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-[9px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full uppercase">
                    {groupPerformance && groupPerformance.collected > 0 ? ((groupPerformance.upi / groupPerformance.collected) * 100).toFixed(0) : 0}%
                  </p>
                </div>
              </div>
            </div>

            {/* Master Loan History - Entire Details */}
            <div className="glass-card rounded-[40px] overflow-hidden">
              <div className="p-8 border-b border-white/20 bg-white/20 flex justify-between items-center">
                <h3 className="text-sm font-bold text-[#1a2e35] uppercase tracking-widest flex items-center gap-2">
                  <Briefcase size={16} className="text-[#13747d]" /> Deployment Inventory (Entire Details)
                </h3>
                <button onClick={() => navigate('/loans')} className="bg-[#13747d] text-white text-[9px] font-bold px-4 py-2 rounded-xl uppercase tracking-widest shadow-lg shadow-[#13747d]/20">New Contract</button>
              </div>
              <div className="divide-y divide-white/10">
                {groupLoans.map(loan => {
                  const loanRecov = data.payments.filter(p => p.loan_id === loan.loan_id && !p.is_deleted).reduce((s, p) => s + p.amount_paid, 0);
                  const loanLiability = loan.lending_amount + loan.interest_amount;
                  const progress = (loanRecov / loanLiability) * 100;
                  
                  return (
                    <div key={loan.loan_id} className="p-10 hover:bg-white/30 transition-all group">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                             <span className="text-[10px] font-black text-[#13747d] bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 uppercase tracking-tighter">{loan.loan_status}</span>
                             <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">ID: #{loan.loan_id.slice(0, 8)}</span>
                          </div>
                          <h4 className="text-xl font-black text-[#1a2e35]">₹{loan.lending_amount.toLocaleString()} Deployment</h4>
                        </div>
                        <div className="flex gap-4">
                           <div className="text-right">
                              <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Contract Maturity</p>
                              <p className="text-xs font-black text-[#1a2e35]">{loan.end_date}</p>
                           </div>
                           <button onClick={() => { setSelectedGroupId(null); navigate('/loans'); }} className="p-3 bg-white border border-slate-100 text-[#13747d] rounded-2xl shadow-sm hover:scale-110 transition-transform">
                             <ChevronRight size={20} />
                           </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8">
                         <div className="p-4 bg-white/50 rounded-2xl border border-white">
                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Gross Yield</p>
                            <p className="text-sm font-black text-amber-600">₹{loan.interest_amount.toLocaleString()}</p>
                         </div>
                         <div className="p-4 bg-white/50 rounded-2xl border border-white">
                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">EMI Unit</p>
                            <p className="text-sm font-black text-indigo-600">₹{loan.emi_amount.toLocaleString()}</p>
                         </div>
                         <div className="p-4 bg-white/50 rounded-2xl border border-white">
                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Tenure</p>
                            <p className="text-sm font-black text-[#1a2e35]">{loan.emi_count} {loan.tenure_type}</p>
                         </div>
                         <div className="p-4 bg-white/50 rounded-2xl border border-white">
                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Outstanding</p>
                            <p className="text-sm font-black text-rose-500">₹{(loanLiability - loanRecov).toLocaleString()}</p>
                         </div>
                      </div>

                      <div className="space-y-3">
                         <div className="flex justify-between items-end">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Fulfillment Progress</p>
                            <p className="text-xs font-black text-[#13747d]">{progress.toFixed(1)}% RECOVERED</p>
                         </div>
                         <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden border border-white shadow-inner">
                            <div className="bg-[#13747d] h-full transition-all duration-1000" style={{ width: `${progress}%` }}></div>
                         </div>
                      </div>

                      {loan.distribution_ref && (
                        <div className="mt-8 p-6 bg-slate-50/50 rounded-[28px] border border-slate-100">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                             <Users size={12}/> Participant Split Matrix
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {Object.entries(loan.distribution_ref).map(([bid, amt]) => {
                              const b = data.borrowers.find(x => x.borrower_id === bid);
                              return (
                                <div key={bid} className="flex justify-between items-center bg-white px-4 py-2.5 rounded-xl border border-slate-100 shadow-sm">
                                  <span className="text-[11px] font-bold text-[#1a2e35] truncate">{b?.full_name}</span>
                                  <span className="text-[11px] font-black text-[#13747d]">₹{amt.toLocaleString()}</span>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                {groupLoans.length === 0 && (
                  <div className="p-24 text-center text-slate-400 italic text-xs font-medium glass-card border-none">No master financial deployments found for this group portfolio.</div>
                )}
              </div>
            </div>

            {/* Member List */}
            <div className="glass-card rounded-[40px] overflow-hidden">
              <div className="p-8 border-b border-white/20 bg-white/20 flex justify-between items-center">
                <h3 className="text-sm font-bold text-[#1a2e35] uppercase tracking-widest flex items-center gap-2">
                  <Star size={16} className="text-[#13747d]" /> Portfolio Custodians
                </h3>
              </div>
              <div className="divide-y divide-white/10">
                {groupMembers.map(member => (
                  <div key={member.borrower_id} className="p-6 flex items-center justify-between hover:bg-white/40 transition-colors group/row">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-slate-50 overflow-hidden shadow-sm flex-shrink-0 group-hover/row:scale-110 transition-transform">
                        <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${member.full_name}`} alt="avatar" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1a2e35] flex items-center gap-2 truncate">
                          {member.full_name} 
                          {member.borrower_id === selectedGroup.group_leader_id && <span className="text-[9px] bg-[#13747d] text-white px-3 py-1 rounded-full flex-shrink-0 font-black tracking-widest shadow-sm">LEADER</span>}
                        </p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{member.phone_number}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => handleDeleteMemberCompletely(member.borrower_id)} 
                        title="Soft-delete from system"
                        className="p-3 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-2xl transition-all"
                      >
                        <Trash size={18} />
                      </button>
                      {member.borrower_id !== selectedGroup.group_leader_id && (
                        <button 
                          onClick={() => handleRemoveMember(member.borrower_id)} 
                          title="Remove from group"
                          className="p-3 text-slate-300 hover:text-indigo-500 hover:bg-indigo-50 rounded-2xl transition-all"
                        >
                          <UserMinus size={20} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-8">
             {/* Unassigned Borrowers Pool */}
             <div className="glass-card p-8 rounded-[32px] border border-white">
                <div className="flex justify-between items-center mb-6">
                   <h4 className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest">Unassigned Asset Pool</h4>
                   <span className="text-[10px] font-black text-[#13747d] bg-[#13747d]/10 px-2 py-0.5 rounded-full">{unassignedBorrowers.length}</span>
                </div>
                <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
                   {unassignedBorrowers.map(b => (
                     <div key={b.borrower_id} className="flex items-center justify-between bg-white/40 p-4 rounded-[24px] border border-white hover:bg-white transition-all group/member shadow-sm">
                        <div className="flex items-center gap-3">
                           <div className="w-10 h-10 rounded-xl bg-slate-50 overflow-hidden flex-shrink-0 group-hover/member:scale-105 transition-transform">
                              <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${b.full_name}`} alt="avatar" />
                           </div>
                           <div className="min-w-0">
                              <p className="text-[11px] font-black text-[#1a2e35] truncate">{b.full_name}</p>
                              <p className="text-[9px] font-bold text-slate-400 uppercase">{b.phone_number}</p>
                           </div>
                        </div>
                        <button onClick={() => handleAddMember(b.borrower_id)} className="p-2.5 bg-[#13747d] text-white rounded-xl hover:scale-110 transition-all opacity-0 group-hover/member:opacity-100 flex-shrink-0 shadow-lg shadow-[#13747d]/20">
                          <UserPlus size={14} />
                        </button>
                     </div>
                   ))}
                   {unassignedBorrowers.length === 0 && (
                     <div className="text-center py-12">
                        <UserCheck size={32} className="mx-auto text-slate-200 mb-3" />
                        <p className="text-[10px] text-slate-400 italic font-medium">Regional Center pool is currently empty.</p>
                     </div>
                   )}
                </div>
             </div>

             {/* Leadership Control Card */}
             <div className="glass-card p-10 rounded-[40px] bg-slate-900 text-white shadow-2xl relative overflow-hidden group">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-10">Administrative Protocol</p>
                <div className="space-y-4 relative z-10">
                   <button className="w-full bg-white/5 hover:bg-white/10 py-5 rounded-2xl text-[10px] font-bold text-white transition-all uppercase tracking-widest border border-white/10 shadow-inner flex items-center justify-center gap-2">
                     <Edit2 size={14} /> Update Meta Registry
                   </button>
                   <button 
                    onClick={() => { if(confirm("Permanently terminate this entire group portfolio and associated active contracts?")) { dataStore.softDelete('group', selectedGroupId!); setData(dataStore.get()); setActiveTab('list'); }}}
                    className="w-full bg-rose-500/10 hover:bg-rose-500 hover:text-white py-5 rounded-2xl text-[10px] font-bold text-rose-500 transition-all uppercase tracking-widest border border-rose-500/10 flex items-center justify-center gap-2"
                   >
                     <Trash size={14} /> Terminate Portfolio Hub
                   </button>
                </div>
                <Shield size={140} className="absolute right-[-10%] bottom-[-10%] opacity-5 rotate-12 transition-transform group-hover:rotate-0 duration-1000" />
             </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col md:flex-row justify-between items-center gap-6 mb-10">
        <div className="relative w-full md:w-72">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
          <input 
            className="w-full pl-12 pr-4 py-3 bg-white/60 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35] shadow-sm focus:ring-4 focus:ring-[#13747d]/5 transition-all" 
            placeholder="Filter groups..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <button 
          onClick={() => setIsAdding(!isAdding)}
          className="w-full md:w-auto bg-[#13747d] text-white px-10 py-4 rounded-[24px] font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 shadow-2xl shadow-[#13747d]/20 hover:scale-105 transition-transform"
        >
          <Plus size={18} />
          Initiate Group Hub
        </button>
      </header>

      {isAdding && (
        <div className="glass-card p-12 rounded-[48px] animate-in slide-in-from-top-6 mb-12 border border-white shadow-sm overflow-hidden relative">
          <div className="relative z-10">
            <h3 className="text-2xl font-black text-[#1a2e35] mb-10 tracking-tight">Portfolio Asset Protocol</h3>
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Portfolio Label</label>
                <input 
                  className="w-full px-6 py-5 bg-white/50 border border-white rounded-[24px] text-sm text-[#1a2e35] font-black outline-none focus:bg-white focus:ring-4 focus:ring-[#13747d]/5 transition-all"
                  value={form.group_name}
                  onChange={e => setForm({...form, group_name: e.target.value})}
                  placeholder="e.g. Blue Chip Mumbai"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Regional Center</label>
                <select 
                  className="w-full px-6 py-5 bg-white/50 border border-white rounded-[24px] text-sm text-[#1a2e35] font-black outline-none focus:bg-white focus:ring-4 focus:ring-[#13747d]/5 transition-all appearance-none cursor-pointer"
                  value={form.town_id}
                  onChange={e => setForm({...form, town_id: e.target.value})}
                  required
                >
                  <option value="">Choose Town...</option>
                  {data.towns.filter(t => t.status !== 'Deleted').map(t => <option value={t.town_id} key={t.town_id}>{t.town_name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Lead Custodian</label>
                <select 
                  className="w-full px-6 py-5 bg-white/50 border border-white rounded-[24px] text-sm text-[#1a2e35] font-black outline-none focus:bg-white focus:ring-4 focus:ring-[#13747d]/5 transition-all appearance-none cursor-pointer"
                  value={form.group_leader_id}
                  onChange={e => setForm({...form, group_leader_id: e.target.value})}
                  required
                >
                  <option value="">Select Leader...</option>
                  {availableLeaders.map(b => <option value={b.borrower_id} key={b.borrower_id}>{b.full_name}</option>)}
                </select>
              </div>
              <div className="md:col-span-3 flex flex-col md:flex-row gap-6 pt-10 border-t border-slate-100">
                <button type="submit" className="flex-1 bg-[#13747d] text-white font-black py-6 rounded-[24px] shadow-2xl shadow-[#13747d]/20 uppercase tracking-widest text-xs flex items-center justify-center gap-3 group-hover:scale-105 transition-all">Authorize Hub Formation</button>
                <button type="button" onClick={() => setIsAdding(false)} className="px-12 py-6 bg-white text-slate-400 font-black rounded-[24px] border border-slate-100 uppercase tracking-widest text-[10px] hover:bg-slate-50 transition-colors">Abort</button>
              </div>
            </form>
          </div>
          <Users size={200} className="absolute right-[-5%] top-[-10%] opacity-[0.03] rotate-12 pointer-events-none" />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {filteredGroups.map(group => {
          const town = data.towns.find(t => t.town_id === group.town_id);
          const leader = getLeader(group.group_leader_id);
          const activeLoans = data.loans.filter(l => l.group_id === group.group_id && l.loan_status === 'Active');
          
          return (
            <div key={group.group_id} className="glass-card p-10 rounded-[56px] hover:shadow-2xl transition-all group border border-white relative overflow-hidden">
              <div className="flex justify-between items-start mb-8 relative z-10">
                <div className="w-16 h-16 bg-[#13747d] rounded-[24px] flex items-center justify-center text-white shadow-2xl shadow-[#13747d]/20 group-hover:scale-110 transition-transform duration-500">
                  <Users size={32} />
                </div>
                <div className="flex items-center gap-1 text-[10px] font-black text-emerald-500 uppercase bg-emerald-50 px-4 py-2 rounded-full border border-emerald-100 shadow-sm">
                  <Shield size={12} /> HUB ACTIVE
                </div>
              </div>
              <h4 className="text-2xl font-black text-[#1a2e35] mb-1 truncate relative z-10">{group.group_name}</h4>
              <p className="text-xs font-bold text-[#6a848c] uppercase flex items-center gap-1.5 mt-1 opacity-70 relative z-10">
                <MapPin size={14} className="text-[#13747d]" /> {town?.town_name || 'N/A'}
              </p>

              <div className="mt-10 p-6 bg-white/50 rounded-[32px] border border-white space-y-5 shadow-sm group-hover:bg-white transition-colors relative z-10">
                <div className="flex items-center gap-2 mb-1">
                  <UserCheck size={18} className="text-[#13747d]" />
                  <p className="text-[10px] font-black text-[#6a848c] uppercase tracking-widest">Lead Custodian</p>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-black text-[#1a2e35]">{leader?.full_name || 'No Leader'}</span>
                  <span className="text-[10px] font-black text-slate-500 bg-slate-50 px-3 py-1 rounded-lg border border-slate-100">{leader?.phone_number || 'N/A'}</span>
                </div>
              </div>

              <div className="mt-10 flex justify-between items-center border-t border-slate-100 pt-8 relative z-10">
                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest opacity-60 mb-1">Portfolio Pool</span>
                  <span className="text-xs font-black text-[#1a2e35] flex items-center gap-1.5"><Briefcase size={12} className="text-[#13747d]"/> {activeLoans.length} ASSETS DEPLOYED</span>
                </div>
                <button 
                  onClick={() => { setSelectedGroupId(group.group_id); setActiveTab('detail'); }}
                  className="bg-[#1a2e35] text-white text-[10px] font-black px-8 py-4 rounded-[20px] hover:bg-[#13747d] transition-all shadow-xl hover:shadow-[#13747d]/20 uppercase tracking-widest"
                >
                  ACCESS HUB
                </button>
              </div>
              <div className="absolute left-[-10%] bottom-[-10%] opacity-[0.02] rotate-12 group-hover:rotate-0 transition-transform duration-1000 pointer-events-none">
                 <Users size={200} />
              </div>
            </div>
          );
        })}
        {filteredGroups.length === 0 && (
          <div className="col-span-full py-24 text-center glass-card rounded-[48px] border-dashed border-2 border-slate-100 flex flex-col items-center gap-4">
            <Users size={48} className="text-slate-200" />
            <p className="text-sm font-bold text-slate-400 italic">No active group portfolios registered in the hub.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Groups;
