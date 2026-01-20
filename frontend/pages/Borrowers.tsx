
import React, { useState } from 'react';
import { dataStore } from '../services/dataStore';
import { UserPlus, Search, ShieldCheck, MapPin, Trash2, Edit2, Phone, Briefcase, UserMinus, Upload, FileText, X, Eye, ArrowLeft, Save } from 'lucide-react';
import { Borrower } from '../types';

const MAX_FILE_SIZE = 1 * 1024 * 1024; // 1MB

const Borrowers = () => {
  const [data, setData] = useState(dataStore.get());
  const [isAdding, setIsAdding] = useState(false);
  const [editingBorrowerId, setEditingBorrowerId] = useState<string | null>(null);
  const [selectedBorrowerId, setSelectedBorrowerId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'unassigned'>('all');
  const [uploadedDocs, setUploadedDocs] = useState<string[]>([]);
  
  const [form, setForm] = useState({
    full_name: '',
    parent_name: '',
    spouse_name: '',
    age: 18,
    phone_number: '',
    aadhaar_number: '',
    address: '',
    town_id: ''
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach((file: File) => {
      if (file.size > MAX_FILE_SIZE) {
        alert(`File "${file.name}" exceeds the 1MB limit and was skipped.`);
        return;
      }

      const reader = new FileReader();
      reader.onloadend = () => {
        setUploadedDocs(prev => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const removeDoc = (index: number) => {
    setUploadedDocs(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (form.aadhaar_number.length !== 12) {
      alert("Please enter a valid 12-digit Aadhaar number.");
      return;
    }

    try {
      if (editingBorrowerId) {
        dataStore.updateBorrower(editingBorrowerId, {
          ...form,
          documents: uploadedDocs
        });
      } else {
        dataStore.addBorrower({
          ...form,
          group_id: null,
          documents: uploadedDocs,
          status: 'Active'
        });
      }
      setData(dataStore.get());
      resetForm();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const resetForm = () => {
    setIsAdding(false);
    setEditingBorrowerId(null);
    setUploadedDocs([]);
    setForm({ 
      full_name: '', 
      parent_name: '', 
      spouse_name: '', 
      age: 18, 
      phone_number: '', 
      aadhaar_number: '',
      address: '', 
      town_id: '' 
    });
  };

  const startEditing = (borrower: Borrower) => {
    setForm({
      full_name: borrower.full_name,
      parent_name: borrower.parent_name,
      spouse_name: borrower.spouse_name || '',
      age: borrower.age,
      phone_number: borrower.phone_number,
      aadhaar_number: borrower.aadhaar_number,
      address: borrower.address,
      town_id: borrower.town_id
    });
    setUploadedDocs(borrower.documents);
    setEditingBorrowerId(borrower.borrower_id);
    setIsAdding(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredBorrowers = data.borrowers.filter(b => {
    if (b.status === 'Deleted') return false;
    const matchesSearch = b.full_name.toLowerCase().includes(search.toLowerCase()) || 
                         b.phone_number.includes(search) ||
                         b.aadhaar_number?.includes(search);
    if (!matchesSearch) return false;
    
    if (activeTab === 'unassigned') return b.group_id === null;
    return true;
  });

  const selectedBorrower = data.borrowers.find(b => b.borrower_id === selectedBorrowerId);

  return (
    <div className="space-y-8 pb-20">
      {/* Borrower Profile View Modal */}
      {selectedBorrower && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md animate-in fade-in duration-300">
          <div className="glass-card w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-[48px] p-8 md:p-12 border border-white relative shadow-2xl">
            <button onClick={() => setSelectedBorrowerId(null)} className="absolute top-8 right-8 p-3 hover:bg-slate-100 rounded-full transition-colors text-slate-400"><X size={24} /></button>
            
            <div className="flex flex-col md:flex-row gap-12 items-start mb-12">
              <div className="w-32 h-32 rounded-[40px] bg-slate-100 overflow-hidden shadow-xl border-4 border-white flex-shrink-0">
                <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${selectedBorrower.full_name}`} className="w-full h-full object-cover" />
              </div>
              <div className="flex-1 space-y-4">
                <div className="flex items-center gap-3">
                   <h2 className="text-3xl font-black text-[#1a2e35]">{selectedBorrower.full_name}</h2>
                   <span className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-100">{selectedBorrower.status}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Guardian/Parent</p>
                    <p className="text-sm font-bold text-[#1a2e35]">{selectedBorrower.parent_name}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Contact Details</p>
                    <p className="text-sm font-bold text-[#1a2e35] flex items-center gap-2"><Phone size={14} className="text-[#13747d]" /> {selectedBorrower.phone_number}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Aadhaar Protocol</p>
                    <p className="text-sm font-bold text-[#1a2e35] flex items-center gap-2"><ShieldCheck size={14} className="text-[#13747d]" /> {selectedBorrower.aadhaar_number.replace(/(.{4})/g, '$1 ')}</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Assigned Region</p>
                    <p className="text-sm font-bold text-[#1a2e35] flex items-center gap-2"><MapPin size={14} className="text-[#13747d]" /> {data.towns.find(t => t.town_id === selectedBorrower.town_id)?.town_name || 'N/A'}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
              <div className="space-y-6">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><FileText size={16} /> KYC Verification Vault</h4>
                <div className="grid grid-cols-2 gap-4">
                  {selectedBorrower.documents.map((doc, i) => (
                    <div key={i} className="aspect-[4/3] rounded-3xl overflow-hidden border border-slate-100 shadow-sm relative group">
                       {doc.startsWith('data:image/') ? <img src={doc} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center bg-slate-50 text-slate-300 font-bold text-xs uppercase">PDF Document</div>}
                       <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition-all flex items-center justify-center">
                          <Eye size={20} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                       </div>
                    </div>
                  ))}
                  {selectedBorrower.documents.length === 0 && <div className="col-span-2 py-10 text-center border-2 border-dashed border-slate-100 rounded-3xl text-slate-300 font-bold text-[10px] uppercase">No vault assets found</div>}
                </div>
              </div>
              <div className="space-y-6">
                 <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2"><Briefcase size={16} /> Transaction Protocol Hub</h4>
                 <div className="space-y-4">
                    {data.loans.filter(l => l.borrower_id === selectedBorrower.borrower_id && l.loan_status !== 'Deleted').map(l => (
                      <div key={l.loan_id} className="p-5 bg-slate-50 rounded-3xl border border-slate-100 flex justify-between items-center group/loan">
                        <div>
                          <p className="text-[9px] font-bold text-[#13747d] uppercase tracking-tighter">{l.loan_status}</p>
                          <p className="text-sm font-black text-[#1a2e35]">₹{l.lending_amount.toLocaleString()}</p>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase">{l.end_date}</span>
                      </div>
                    ))}
                    {data.loans.filter(l => l.borrower_id === selectedBorrower.borrower_id).length === 0 && (
                      <div className="py-10 text-center text-slate-300 font-bold text-[10px] uppercase">No active asset exposure</div>
                    )}
                 </div>
              </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-100 flex justify-end gap-4">
              <button onClick={() => { startEditing(selectedBorrower); setSelectedBorrowerId(null); }} className="px-8 py-3.5 bg-[#13747d] text-white rounded-2xl font-bold text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-[#1a2e35] transition-all"><Edit2 size={16} /> Edit Profile</button>
              <button onClick={() => setSelectedBorrowerId(null)} className="px-8 py-3.5 bg-white border border-slate-100 text-slate-400 rounded-2xl font-bold text-xs uppercase tracking-widest">Close Registry</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-6">
        <div className="flex gap-2 p-1 bg-white/40 backdrop-blur rounded-2xl border border-white/50">
          <button onClick={() => setActiveTab('all')} className={`px-6 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'all' ? 'bg-[#13747d] text-white shadow-lg' : 'text-slate-500 hover:bg-white/40'}`}>All Borrowers</button>
          <button onClick={() => setActiveTab('unassigned')} className={`px-6 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === 'unassigned' ? 'bg-[#13747d] text-white shadow-lg' : 'text-slate-500 hover:bg-white/40'}`}>Unassigned Pool</button>
        </div>

        <div className="flex gap-4 w-full md:w-auto">
          <div className="relative flex-1 md:w-64 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[#6a848c]" size={18} />
            <input type="text" placeholder="Search by name or Aadhaar..." className="w-full pl-12 pr-4 py-3 bg-white/60 border border-white rounded-2xl outline-none text-sm font-medium focus:ring-2 focus:ring-[#13747d]/20 transition-all" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button onClick={() => { resetForm(); setIsAdding(!isAdding); }} className="bg-[#13747d] text-white px-8 py-3 rounded-2xl font-bold text-sm shadow-lg flex items-center gap-2 hover:scale-105 transition-transform"><UserPlus size={18} /> Register</button>
        </div>
      </div>

      {isAdding && (
        <div className="glass-card rounded-[32px] p-8 animate-in fade-in slide-in-from-top-4 mb-10">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-2xl bg-[#13747d] flex items-center justify-center text-white">
              {editingBorrowerId ? <Edit2 size={20} /> : <ShieldCheck size={20} />}
            </div>
            <h3 className="text-xl font-bold text-[#1a2e35]">{editingBorrowerId ? 'Modify Custodian Profile' : 'KYC Onboarding'}</h3>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Full Name *</label>
              <input className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.full_name} onChange={e => setForm({...form, full_name: e.target.value})} required />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Parent Name *</label>
              <input className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.parent_name} onChange={e => setForm({...form, parent_name: e.target.value})} required />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Phone Number *</label>
              <input type="tel" className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.phone_number} onChange={e => setForm({...form, phone_number: e.target.value})} required />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Aadhaar Number * (12 Digits)</label>
              <input type="text" maxLength={12} className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.aadhaar_number} onChange={e => setForm({...form, aadhaar_number: e.target.value.replace(/\D/g, '')})} placeholder="0000 0000 0000" required />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Town Region *</label>
              <select className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.town_id} onChange={e => setForm({...form, town_id: e.target.value})} required>
                <option value="">Select Region...</option>
                {data.towns.map(t => <option key={t.town_id} value={t.town_id}>{t.town_name}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Age *</label>
              <input type="number" className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all" value={form.age} onChange={e => setForm({...form, age: Number(e.target.value)})} required />
            </div>

            <div className="md:col-span-3 space-y-2">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1">Full Address</label>
              <textarea className="w-full px-5 py-3.5 bg-white/50 border border-white rounded-2xl text-sm text-[#1a2e35] font-semibold outline-none focus:bg-white transition-all min-h-[80px]" value={form.address} onChange={e => setForm({...form, address: e.target.value})} required />
            </div>

            <div className="md:col-span-3 space-y-4">
              <label className="text-[10px] font-bold text-[#6a848c] uppercase tracking-widest pl-1 block">KYC Documents (Max 1MB per file)</label>
              <div className="flex flex-wrap gap-4">
                <label className="w-40 h-32 border-2 border-dashed border-slate-200 rounded-3xl flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#13747d] hover:bg-[#13747d]/5 transition-all">
                  <Upload size={24} className="text-[#13747d]" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Upload File</span>
                  <input type="file" multiple accept="image/*,.pdf" className="hidden" onChange={handleFileChange} />
                </label>
                
                {uploadedDocs.map((doc, idx) => (
                  <div key={idx} className="w-40 h-32 bg-white border border-slate-100 rounded-3xl relative group overflow-hidden shadow-sm">
                    {doc.startsWith('data:image/') ? <img src={doc} className="w-full h-full object-cover opacity-80" /> : <div className="w-full h-full flex items-center justify-center bg-slate-50"><FileText size={32} className="text-slate-300" /></div>}
                    <button type="button" onClick={() => removeDoc(idx)} className="absolute top-2 right-2 p-1.5 bg-rose-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg"><X size={12} /></button>
                  </div>
                ))}
              </div>
            </div>

            <div className="md:col-span-3 flex gap-4 pt-4">
              <button type="submit" className="flex-1 bg-[#13747d] text-white font-bold py-4 rounded-2xl shadow-xl hover:bg-[#1e929c] transition-all flex items-center justify-center gap-2">
                {editingBorrowerId ? <><Save size={18}/> Update Profile</> : 'Submit Onboarding'}
              </button>
              <button type="button" onClick={resetForm} className="px-10 py-4 bg-white text-[#6a848c] font-bold rounded-2xl hover:bg-slate-50 transition-colors border border-slate-100">Cancel</button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {filteredBorrowers.map(b => {
          const town = data.towns.find(t => t.town_id === b.town_id);
          const loanCount = data.loans.filter(l => l.borrower_id === b.borrower_id && l.loan_status !== 'Deleted').length;
          return (
            <div key={b.borrower_id} className="glass-card rounded-[32px] p-8 flex flex-col items-center text-center group hover:bg-white transition-all duration-300 border border-white">
              <div className="w-16 h-16 rounded-3xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-300 mb-6 overflow-hidden shadow-sm group-hover:scale-105 transition-transform">
                <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${b.full_name}`} alt="user" className="w-full h-full object-cover" />
              </div>
              <h4 className="font-bold text-[#1a2e35] text-base mb-1 truncate w-full">{b.full_name}</h4>
              <p className="text-[9px] font-bold text-[#6a848c] uppercase tracking-widest mb-4">{b.group_id ? 'Assigned Member' : 'Unassigned Pool'}</p>
              
              <div className="w-full space-y-3 mb-6">
                 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                    <span>Contact</span>
                    <span className="text-[#1a2e35]">{b.phone_number}</span>
                 </div>
                 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                    <span>Aadhaar</span>
                    <span className="text-[#1a2e35]">{b.aadhaar_number?.replace(/(.{4})/g, '$1 ') || 'N/A'}</span>
                 </div>
                 <div className="flex justify-between items-center text-[10px] font-bold text-slate-500 uppercase">
                    <span>Active Loans</span>
                    <span className="text-[#1a2e35]">{loanCount}</span>
                 </div>
              </div>

              <div className="w-full pt-4 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-[10px] font-bold text-[#6a848c] uppercase tracking-tight truncate flex-1 pr-2">
                  <MapPin size={12} className="text-[#13747d] flex-shrink-0" />
                  {town?.town_name || 'N/A'}
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button onClick={() => setSelectedBorrowerId(b.borrower_id)} title="View Profile" className="p-2 text-slate-400 hover:text-indigo-600 transition-all"><Eye size={16}/></button>
                  <button onClick={() => startEditing(b)} title="Edit Details" className="p-2 text-slate-400 hover:text-[#13747d] transition-all"><Edit2 size={16}/></button>
                  <button onClick={() => { if(confirm(`Soft delete ${b.full_name}?`)) { dataStore.softDelete('borrower', b.borrower_id); setData(dataStore.get()); } }} className="p-2 text-slate-400 hover:text-rose-500 transition-all"><Trash2 size={16}/></button>
                </div>
              </div>
            </div>
          );
        })}
        {filteredBorrowers.length === 0 && <div className="col-span-full py-20 text-center text-slate-400 font-medium italic glass-card rounded-[32px] border border-white border-dashed">No borrowers matching your current criteria.</div>}
      </div>
    </div>
  );
};

export default Borrowers;
