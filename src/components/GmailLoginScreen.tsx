import React, { useState } from 'react';
import { ArrowRight, ShieldCheck, Layers } from 'lucide-react';
import { User } from '../types';

interface Props {
  onLogin: (user: User) => void;
}

const DEMO_USERS: User[] = [
  {
    id: 'usr_shafwan',
    name: 'Shafwan Amin',
    email: 'shafwan.amin@gmail.com',
    avatarInitials: 'SA',
  },
  {
    id: 'usr_nadia',
    name: 'Nadia Putri',
    email: 'nadia.putri@gmail.com',
    avatarInitials: 'NP',
  },
];

export const GmailLoginScreen: React.FC<Props> = ({ onLogin }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Masukkan nama lengkap Anda.');
      return;
    }
    if (!cleanEmail.endsWith('@gmail.com')) {
      setError('Gunakan alamat Gmail (@gmail.com) untuk masuk.');
      return;
    }
    const initials = cleanName
      .split(' ')
      .map((s) => s[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);

    onLogin({
      id: `usr_${cleanEmail.replace(/[^a-z0-9]/g, '_')}`,
      name: cleanName,
      email: cleanEmail,
      avatarInitials: initials || 'US',
    });
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] bg-halden-grid flex flex-col justify-between p-6 md:p-12">
      {/* Top Architectural Bar */}
      <header className="flex items-center justify-between border-b border-[#E5E5E5] pb-5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#0A0A0A] text-white flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-semibold tracking-tight text-sm uppercase">HALDEN // CASHFLOW</span>
        </div>
        <span className="font-mono-tech text-[11px] text-[#737373] uppercase tracking-widest">
          SYS_VER 1.0 // MULTI-WORKSPACE
        </span>
      </header>

      {/* Main Centered Auth Grid */}
      <main className="max-w-4xl w-full mx-auto my-12 grid grid-cols-1 md:grid-cols-12 border border-[#E5E5E5] bg-white">
        {/* Left Editorial Column */}
        <div className="md:col-span-6 p-8 md:p-10 border-b md:border-b-0 md:border-r border-[#E5E5E5] flex flex-col justify-between bg-[#0A0A0A] text-white bg-halden-dark-grid">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-neutral-400 mb-6">
              NO_001 // TREASURY ARCHITECTURE
            </p>
            <h1 className="text-3xl md:text-4xl font-light tracking-tight leading-[1.15] mb-5">
              Precision cashflow across every account.
            </h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Kelola berbagai rekening, sub-transaksi tak terbatas, gamifikasi milestone goal,
              template, tagihan, dan kolaborasi workspace dalam satu ruang kerja minimalis.
            </p>
          </div>

          <div className="mt-10 pt-6 border-t border-white/15 space-y-2 font-mono-tech text-[11px] text-neutral-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>AUTO-RESUME LATEST VISITED WORKSPACE</span>
            </div>
            <div>AUDIT TRAIL PER TRANSAKSI BERBASIS AKUN GMAIL</div>
          </div>
        </div>

        {/* Right Sign-in Column */}
        <div className="md:col-span-6 p-8 md:p-10 flex flex-col justify-between">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.18em] text-[#737373] mb-2">
              AUTHENTICATION
            </p>
            <h2 className="text-xl font-medium tracking-tight mb-6">Sign in with Gmail</h2>

            {/* Quick Demo Gmail Accounts */}
            <div className="space-y-2.5 mb-8">
              <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373]">
                QUICK ACCESS DEMO ACCOUNTS
              </p>
              {DEMO_USERS.map((u) => (
                <button
                  key={u.id}
                  onClick={() => onLogin(u)}
                  className="w-full group flex items-center justify-between p-3.5 border border-[#E5E5E5] hover:border-[#0A0A0A] hover:bg-[#FAFAFA] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-[#0A0A0A] text-white font-mono-tech text-xs flex items-center justify-center">
                      {u.avatarInitials}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-[#0A0A0A]">{u.name}</div>
                      <div className="font-mono-tech text-[11px] text-[#737373]">{u.email}</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#A3A3A3] group-hover:text-[#0A0A0A] group-hover:translate-x-0.5 transition-all" />
                </button>
              ))}
            </div>

            <div className="relative flex items-center my-6">
              <div className="flex-grow border-t border-[#E5E5E5]" />
              <span className="px-3 font-mono-tech text-[10px] text-[#A3A3A3] uppercase">
                ATAU GUNAKAN GMAIL LAIN
              </span>
              <div className="flex-grow border-t border-[#E5E5E5]" />
            </div>

            <form onSubmit={handleCustomSubmit} className="space-y-3.5">
              <div>
                <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError('');
                  }}
                  placeholder="e.g. Budi Santoso"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none bg-white"
                />
              </div>
              <div>
                <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-1">
                  Alamat Gmail
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError('');
                  }}
                  placeholder="nama@gmail.com"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none bg-white"
                />
              </div>
              {error && <p className="text-xs text-red-600">{error}</p>}
              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Continue with Gmail</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="flex items-center justify-between border-t border-[#E5E5E5] pt-4 font-mono-tech text-[10px] text-[#737373] uppercase">
        <span>HALDEN DESIGN SYSTEM // MINIMALIST TREASURY</span>
        <span>LOCALSTORAGE PERSISTENT ENGINE</span>
      </footer>
    </div>
  );
};
