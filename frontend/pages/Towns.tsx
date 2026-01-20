
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { MapPin, Plus, Trash2, Building2, Wallet, Clock } from 'lucide-react';
import { LoanStatus } from '../types';

const Towns = () => {
  const [data, setData] = useState(dataStore.get());
  const [name, setName] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;
    await dataStore.addTown(name);
    setData(dataStore.get());
    setName('');
  };

  const townStats = useMemo(() => {
    const stats: Record<string, any> = {};
    data.towns.forEach(t => {
      const groups = data.groups.filter(g => g.town_id === t.town_id);
      const loans = data.loans.filter(l => {
        const group = data.groups.find(g => g.group_id === l.group_id);
        const borrower = data.borrowers.find(b => b.borrower_id === l.borrower_id);
        return group?.town_id === t.town_id || borrower?.town_id === t.town_id;
      });

      let principal = 0;
      let outstanding = 0;
      loans.forEach(l => {
        principal += l.lending_amount;
        l.schedule.forEach(e => {
          if (e.status !== 'Paid') outstanding += (e.principal_component + e.interest_component);
        });
      });

      stats[t.town_id] = {
        groupCount: groups.length,
        loanCount: loans.length,
        principal,
        outstanding
      };
    });
    return stats;
  }, [data]);

  return (
    <div className="space-y-6 md:space-y-8 pb-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-start">

        {/* Registration Column */}
        <div className="lg:col-span-4 w-full">
          <div className="glass-card p-6 md:p-8 rounded-[32px] shadow-sm border border-white">
            <h3 className="text-sm md:text-base font-bold text-[#1a2e35] mb-6 uppercase tracking-widest flex items-center gap-2">
              <Plus size={16} className="text-[#13747d]" />
              Register Town
            </h3>
            <form onSubmit={handleAdd} className="space-y-6">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Town Name</label>
                <input
                  className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white focus:ring-4 focus:ring-[#13747d]/5 transition-all"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. South End City"
                  required
                />
              </div>
              <button className="w-full bg-[#1a2e35] text-white font-bold py-4 rounded-2xl shadow-xl hover:bg-[#2a3e45] transition-all uppercase tracking-widest text-xs">
                Register Area
              </button>
            </form>
          </div>
        </div>

        {/* Display Grid Column */}
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 md:gap-6">
          {data.towns.map(t => (
            <div key={t.town_id} className="glass-card p-6 md:p-8 rounded-[32px] border border-white shadow-sm hover:shadow-xl transition-all group">
              <div className="flex justify-between items-start mb-6">
                <div className="p-3 bg-white border border-slate-100 rounded-2xl text-[#13747d] shadow-sm group-hover:scale-110 transition-transform">
                  <MapPin size={24} />
                </div>
                <button
                  onClick={async () => {
                    if (confirm("Are you sure?")) {
                      await dataStore.softDelete('town', t.town_id);
                      setData(dataStore.get());
                    }
                  }}
                  className="text-slate-300 hover:text-rose-500 transition-colors p-1"
                >
                  <Trash2 size={18} />
                </button>
              </div>
              <h4 className="text-lg md:text-xl font-bold text-[#1a2e35] mb-6">{t.town_name}</h4>

              <div className="grid grid-cols-2 gap-4 border-t border-white/20 pt-6">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#6a848c] uppercase">
                    <Building2 size={12} /> Groups
                  </div>
                  <span className="text-sm font-bold text-[#1a2e35]">{townStats[t.town_id]?.groupCount || 0} Areas</span>
                </div>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#6a848c] uppercase">
                    <Wallet size={12} /> Lent
                  </div>
                  <span className="text-sm font-bold text-[#1a2e35]">₹{(townStats[t.town_id]?.principal || 0).toLocaleString()}</span>
                </div>
                <div className="col-span-2 mt-2 pt-4 border-t border-white/10">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#6a848c] uppercase">
                      <Clock size={12} className="text-amber-500" /> Outstanding
                    </div>
                    <span className="text-sm font-bold text-rose-500">₹{(townStats[t.town_id]?.outstanding || 0).toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {data.towns.length === 0 && (
            <div className="col-span-full py-20 text-center glass-card rounded-[32px] p-8 border border-white border-dashed">
              <p className="text-[#6a848c] font-medium italic">No regions registered yet. Start by adding a town from the sidebar.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Towns;
