
import React, { useState } from 'react';
import { dataStore } from '../services/dataStore';
import { ShieldCheck, Lock, User, ArrowRight, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const navigate = useNavigate();

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoggingIn(true);

    // Minor delay for visual feedback of "verifying"
    setTimeout(() => {
      const success = dataStore.login(username, password);
      if (success) {
        // Navigate to dashboard. The ProtectedRoute in App.tsx 
        // will re-check authentication and allow access.
        navigate('/', { replace: true });
      } else {
        setError('Unauthorized: Invalid credentials provided.');
        setIsLoggingIn(false);
      }
    }, 600);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[#e0e9e9]">
      <div className="max-w-md w-full glass-card rounded-[56px] p-12 md:p-16 border border-white shadow-2xl animate-in zoom-in-95 duration-500">
        
        <div className="flex justify-center mb-8">
          <div className="w-20 h-20 bg-[#13747d] rounded-[32px] flex items-center justify-center text-white shadow-2xl shadow-[#13747d]/40">
            <ShieldCheck size={40} />
          </div>
        </div>

        <div className="text-center mb-10">
          <h1 className="text-3xl font-black text-[#1a2e35] tracking-tight">FinTrack Core</h1>
          <p className="text-[10px] font-bold text-[#6a848c] uppercase tracking-[0.3em] mt-2">Admin Protocol Login</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-6">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Identifier</label>
            <div className="relative">
              <User size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" />
              <input 
                type="text"
                className="w-full pl-16 pr-6 py-5 bg-white/50 border border-white rounded-[24px] text-sm font-black text-[#1a2e35] outline-none focus:bg-white transition-all"
                placeholder="Username"
                value={username}
                onChange={e => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-1">Secret Key</label>
            <div className="relative">
              <Lock size={18} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-300" />
              <input 
                type="password"
                className="w-full pl-16 pr-6 py-5 bg-white/50 border border-white rounded-[24px] text-sm font-black text-[#1a2e35] outline-none focus:bg-white transition-all"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl text-[10px] font-bold text-rose-500 uppercase tracking-widest text-center flex items-center justify-center gap-2 animate-in fade-in duration-300">
              <ShieldAlert size={14} />
              {error}
            </div>
          )}

          <button 
            type="submit" 
            disabled={isLoggingIn}
            className="w-full bg-[#13747d] text-white font-black py-6 rounded-[28px] shadow-2xl shadow-[#13747d]/20 uppercase tracking-widest text-xs flex items-center justify-center gap-3 hover:bg-[#1a2e35] transition-all disabled:opacity-50"
          >
            {isLoggingIn ? 'Verifying...' : (
              <>
                Authorize Entry
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <p className="mt-10 text-center text-[9px] font-bold text-slate-400 uppercase tracking-widest opacity-50">
          Secured Asset Management Hub v3.0
        </p>
      </div>
    </div>
  );
};

export default Login;
