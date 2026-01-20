
import React, { useState, useMemo } from 'react';
import { dataStore } from '../services/dataStore';
import { 
  Calendar, Printer, ListTodo, Search, Clock, Briefcase, User, Users, CreditCard, Trash2, Info, LogIn, LogOut, ShieldCheck, MapPin, Edit3
} from 'lucide-react';
import { format, isWithinInterval, parseISO, startOfDay, endOfDay } from 'date-fns';

const ActivityLogPage = () => {
  const [data] = useState(dataStore.get());
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState({
    start: '',
    end: ''
  });

  const logs = useMemo(() => {
    return [...data.auditLogs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [data.auditLogs]);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const matchesSearch = log.details.toLowerCase().includes(search.toLowerCase()) || 
                           log.action.toLowerCase().includes(search.toLowerCase());
      
      let matchesDate = true;
      if (dateRange.start || dateRange.end) {
        const logDate = parseISO(log.timestamp);
        const start = dateRange.start ? startOfDay(parseISO(dateRange.start)) : parseISO('2000-01-01');
        const end = dateRange.end ? endOfDay(parseISO(dateRange.end)) : new Date();
        matchesDate = isWithinInterval(logDate, { start, end });
      }

      return matchesSearch && matchesDate;
    });
  }, [logs, search, dateRange]);

  const handlePrint = () => {
    window.print();
  };

  const getActionIcon = (action: string) => {
    if (action.includes('PAYMENT')) return <CreditCard size={14} className="text-emerald-500" />;
    if (action.includes('LOAN')) return <Briefcase size={14} className="text-[#13747d]" />;
    if (action.includes('DELETE')) return <Trash2 size={14} className="text-rose-500" />;
    if (action.includes('MEMBER') || action.includes('GROUP')) return <Users size={14} className="text-indigo-500" />;
    if (action.includes('BORROWER')) return <User size={14} className="text-amber-500" />;
    if (action.includes('TOWN')) return <MapPin size={14} className="text-slate-600" />;
    if (action.includes('LOGIN')) return <LogIn size={14} className="text-emerald-600" />;
    if (action.includes('LOGOUT')) return <LogOut size={14} className="text-slate-400" />;
    if (action.includes('UPDATE')) return <Edit3 size={14} className="text-indigo-400" />;
    return <Info size={14} className="text-slate-400" />;
  };

  return (
    <div className="space-y-8 pb-10">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-10 print:hidden">
        <div>
          <h2 className="text-sm font-bold text-[#13747d] uppercase tracking-widest">Protocol Audit Registry</h2>
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Universal transaction and management history</p>
        </div>
        <div className="flex gap-4">
           <button 
             onClick={handlePrint}
             className="bg-white text-slate-700 px-6 py-3 rounded-2xl font-bold text-xs shadow-sm border border-slate-100 flex items-center gap-2 hover:bg-slate-50 transition-all"
           >
             <Printer size={16} /> Print Document
           </button>
        </div>
      </header>

      {/* Control Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
        <div className="lg:col-span-12 glass-card p-8 rounded-[32px] border border-white flex flex-col md:flex-row gap-8 items-end">
           <div className="flex-1 space-y-2 w-full">
              <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Global Filter</label>
              <div className="relative">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" />
                <input 
                  type="text" 
                  className="w-full pl-12 pr-4 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35]"
                  placeholder="Search actions, dates, or context..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>
           </div>
           
           <div className="space-y-2 w-full md:w-auto">
              <label className="text-[10px] font-bold text-slate-400 uppercase px-1">Start Date</label>
              <input 
                type="date" 
                className="w-full px-6 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35]"
                value={dateRange.start}
                onChange={e => setDateRange({...dateRange, start: e.target.value})}
              />
           </div>
           
           <div className="space-y-2 w-full md:w-auto">
              <label className="text-[10px] font-bold text-slate-400 uppercase px-1">End Date</label>
              <input 
                type="date" 
                className="w-full px-6 py-3 bg-white/50 border border-white rounded-2xl outline-none text-xs font-bold text-[#1a2e35]"
                value={dateRange.end}
                onChange={e => setDateRange({...dateRange, end: e.target.value})}
              />
           </div>

           <button 
             onClick={() => setDateRange({start: '', end: ''})}
             className="px-6 py-3 bg-slate-100 text-slate-500 rounded-2xl text-[10px] font-bold uppercase hover:bg-slate-200 transition-all"
           >
             Clear
           </button>
        </div>
      </div>

      {/* Log Display */}
      <div className="glass-card rounded-[40px] overflow-hidden border border-white shadow-sm bg-white/40">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-white/60 border-b border-white">
              <tr className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                <th className="px-10 py-6">Timeline</th>
                <th className="px-10 py-6">Protocol Action</th>
                <th className="px-10 py-6">Event Context</th>
                <th className="px-10 py-6 text-right">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/20">
              {filteredLogs.map(log => (
                <tr key={log.id} className="hover:bg-white/40 transition-colors group">
                  <td className="px-10 py-6 whitespace-nowrap">
                    <div className="flex flex-col">
                       <span className="text-xs font-black text-[#1a2e35]">{format(parseISO(log.timestamp), 'dd MMM yyyy')}</span>
                       <span className="text-[10px] font-bold text-slate-400">{format(parseISO(log.timestamp), 'hh:mm:ss a')}</span>
                    </div>
                  </td>
                  <td className="px-10 py-6">
                    <div className="flex items-center gap-2">
                       <div className="w-8 h-8 rounded-xl bg-white border border-slate-100 flex items-center justify-center shadow-sm">
                          {getActionIcon(log.action)}
                       </div>
                       <span className={`text-[10px] font-black uppercase bg-white/50 px-3 py-1 rounded-full border border-slate-100 ${
                         log.action.includes('DELETE') ? 'text-rose-500' :
                         log.action.includes('LOGIN') ? 'text-emerald-600' : 'text-[#13747d]'
                       }`}>
                         {log.action.replace(/_/g, ' ')}
                       </span>
                    </div>
                  </td>
                  <td className="px-10 py-6">
                    <p className="text-xs font-bold text-slate-600 line-clamp-2 max-w-md">{log.details}</p>
                  </td>
                  <td className="px-10 py-6 text-right">
                    <code className="text-[9px] font-mono text-slate-300 bg-slate-50/50 px-2 py-0.5 rounded">#{log.entity_id.slice(0, 8)}</code>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-10 py-24 text-center">
                    <div className="flex flex-col items-center gap-4 opacity-30">
                       <ListTodo size={48} />
                       <p className="text-sm font-bold uppercase tracking-widest">Registry is clean</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="hidden print:block mt-20 pt-10 border-t border-slate-100 text-center">
         <p className="text-[10px] font-bold text-slate-400 uppercase">FinTrack System Audit Document</p>
         <p className="text-[8px] font-medium text-slate-300 mt-1">Generated on {format(new Date(), 'eeee, dd MMMM yyyy hh:mm:ss a')}</p>
      </div>

      <style>{`
        @media print {
          body { background: white !important; }
          .glass-card { background: transparent !important; border: none !important; box-shadow: none !important; }
          aside, header, footer, .print\\:hidden { display: none !important; }
          main { margin-left: 0 !important; padding: 0 !important; }
          table { width: 100% !important; border-collapse: collapse !important; }
          th, td { border-bottom: 1px solid #f1f5f9 !important; }
        }
      `}</style>
    </div>
  );
};

export default ActivityLogPage;
