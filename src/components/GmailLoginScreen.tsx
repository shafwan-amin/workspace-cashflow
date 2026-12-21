import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck, Layers, Settings2, ArrowRight, Check } from 'lucide-react';
import { User } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              width?: number | string;
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
            }
          ) => void;
        };
      };
    };
  }
}

interface Props {
  onLogin: (user: User) => void;
}

const CLIENT_ID_STORAGE_KEY = 'halden_google_client_id';

const DEMO_USERS: User[] = [
  {
    id: 'usr_amin',
    name: 'Amin',
    email: 'amin@gmail.com',
    avatarInitials: 'AM',
  },
  {
    id: 'usr_rama',
    name: 'Rama',
    email: 'rama@gmail.com',
    avatarInitials: 'RM',
  },
];

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export const GmailLoginScreen: React.FC<Props> = ({ onLogin }) => {
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';
  const [clientId, setClientId] = useState<string>(() => {
    return envClientId || localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '';
  });
  const [draftClientId, setDraftClientId] = useState(clientId);
  const [showConfig, setShowConfig] = useState(!clientId);
  const [showDemo, setShowDemo] = useState(false);
  const [gsiReady, setGsiReady] = useState(false);
  const [error, setError] = useState('');
  const buttonRef = useRef<HTMLDivElement | null>(null);

  // Wait for Google Identity Services script to load
  useEffect(() => {
    if (window.google?.accounts?.id) {
      setGsiReady(true);
      return;
    }
    const timer = setInterval(() => {
      if (window.google?.accounts?.id) {
        setGsiReady(true);
        clearInterval(timer);
      }
    }, 250);
    return () => clearInterval(timer);
  }, []);

  // Initialize & render official Google Sign-In button when clientId & GSI are ready
  useEffect(() => {
    if (!gsiReady || !clientId || !buttonRef.current || !window.google?.accounts?.id) return;

    try {
      buttonRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          const payload = decodeJwtPayload(response.credential);
          if (!payload || typeof payload.email !== 'string') {
            setError('Gagal membaca profil Google SSO. Silakan coba lagi.');
            return;
          }
          const fullName =
            (typeof payload.name === 'string' && payload.name) ||
            payload.email.split('@')[0];
          const initials = fullName
            .split(' ')
            .map((s) => s[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);

          let mcpToken: string | undefined;
          try {
            const res = await fetch(
              'https://workspace-cashflow-mcp.frametip-web.workers.dev/api/auth/token',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken: response.credential }),
              }
            );
            if (res.ok) {
              const data = (await res.json()) as { token?: string };
              mcpToken = data.token;
            }
          } catch {
            // Non-blocking fallback if offline
          }

          onLogin({
            id: `google_${String(payload.sub ?? payload.email)}`,
            name: fullName,
            email: payload.email.toLowerCase(),
            avatarInitials: initials || 'GG',
            avatarUrl: typeof payload.picture === 'string' ? payload.picture : undefined,
            googleIdToken: response.credential,
            mcpToken,
          });
        },
      });

      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: 320,
        text: 'continue_with',
        shape: 'rectangular',
      });
      setError('');
    } catch {
      setError('Google Client ID tidak valid. Periksa kembali konfigurasi OAuth.');
    }
  }, [gsiReady, clientId, onLogin]);

  const handleSaveClientId = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftClientId.trim();
    if (!trimmed) {
      localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
      setClientId('');
      return;
    }
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
    setClientId(trimmed);
    setShowConfig(false);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] bg-halden-grid flex flex-col justify-between p-5 sm:p-10">
      {/* Top Architectural Bar */}
      <header className="flex items-center justify-between border-b border-[#E5E5E5] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#0A0A0A] text-white flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <span className="font-semibold tracking-tight text-sm uppercase">HALDEN // CASHFLOW</span>
        </div>
        <span className="font-mono-tech text-[10px] sm:text-[11px] text-[#737373] uppercase tracking-widest">
          GOOGLE SSO // WORKSPACE
        </span>
      </header>

      {/* Main Centered Auth Grid */}
      <main className="max-w-4xl w-full mx-auto my-8 sm:my-12 grid grid-cols-1 md:grid-cols-12 border border-[#E5E5E5] bg-white">
        {/* Left Editorial Column */}
        <div className="md:col-span-6 p-7 sm:p-10 border-b md:border-b-0 md:border-r border-[#E5E5E5] flex flex-col justify-between bg-[#0A0A0A] text-white bg-halden-dark-grid">
          <div>
            <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-neutral-400 mb-5">
              NO_001 // TREASURY ARCHITECTURE
            </p>
            <h1 className="text-2xl sm:text-4xl font-light tracking-tight leading-[1.15] mb-4">
              Precision cashflow across every account.
            </h1>
            <p className="text-sm text-neutral-400 leading-relaxed">
              Kelola berbagai rekening, sub-transaksi tak terbatas, gamifikasi milestone goal,
              template, tagihan, dan kolaborasi workspace dalam satu ruang kerja minimalis.
            </p>
          </div>

          <div className="mt-8 pt-5 border-t border-white/15 space-y-2 font-mono-tech text-[10px] sm:text-[11px] text-neutral-400">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>GOOGLE SINGLE SIGN-ON (OAUTH 2.0 / OIDC)</span>
            </div>
            <div>AUTO-RESUME LATEST VISITED WORKSPACE</div>
          </div>
        </div>

        {/* Right Sign-in Column */}
        <div className="md:col-span-6 p-7 sm:p-10 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#737373]">
                SINGLE SIGN-ON
              </p>
              <button
                type="button"
                onClick={() => setShowConfig((v) => !v)}
                className="inline-flex items-center gap-1 font-mono-tech text-[10px] uppercase text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
              >
                <Settings2 className="w-3 h-3" />
                <span>{showConfig ? 'Tutup Config' : 'OAuth Config'}</span>
              </button>
            </div>
            <h2 className="text-xl font-medium tracking-tight mb-2">Sign in with Google</h2>
            <p className="text-xs text-[#737373] mb-6">
              Masuk dengan akun Google Anda untuk mengakses workspace dan mencatat audit log transaksi secara otomatis.
            </p>

            {/* Official Google Sign-In Button Area */}
            {clientId ? (
              <div className="space-y-3">
                <div className="min-h-[44px] flex items-center justify-start">
                  <div ref={buttonRef} />
                </div>
                {!gsiReady && (
                  <p className="font-mono-tech text-[10px] text-[#737373]">
                    Memuat Google Identity Services...
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 border border-[#E5E5E5] bg-[#FAFAFA] text-xs text-[#525252] space-y-2">
                <p className="font-medium text-[#0A0A0A]">
                  Google OAuth Client ID belum dikonfigurasi.
                </p>
                <p>
                  Masukkan <strong>Google Web Client ID</strong> di bawah (atau set{' '}
                  <code className="font-mono-tech text-[11px]">VITE_GOOGLE_CLIENT_ID</code>) dan
                  tambahkan origin <code className="font-mono-tech text-[11px]">{window.location.origin}</code>{' '}
                  di Google Cloud Console.
                </p>
              </div>
            )}

            {error && <p className="text-xs text-red-600 mt-3">{error}</p>}

            {/* OAuth Client ID Config Form */}
            {showConfig && (
              <form
                onSubmit={handleSaveClientId}
                className="mt-4 p-4 border border-[#E5E5E5] bg-[#FAFAFA] space-y-2.5"
              >
                <label className="block font-mono-tech text-[10px] uppercase tracking-wider text-[#737373]">
                  Google OAuth 2.0 Client ID
                </label>
                <input
                  type="text"
                  value={draftClientId}
                  onChange={(e) => setDraftClientId(e.target.value)}
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="w-full px-3 py-2 text-xs font-mono-tech border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none bg-white"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-3 bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase hover:bg-neutral-800 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan & Aktifkan Google SSO</span>
                </button>
              </form>
            )}
          </div>

          {/* Subtle Demo Fallback Toggle */}
          <div className="pt-5 border-t border-[#E5E5E5]">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] hover:text-[#0A0A0A] cursor-pointer"
            >
              {showDemo ? '− Sembunyikan Mode Demo' : '+ Mode Demo Cepat (Amin / Rama)'}
            </button>

            {showDemo && (
              <div className="mt-3 space-y-2">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => onLogin(u)}
                    className="w-full group flex items-center justify-between p-3 border border-[#E5E5E5] hover:border-[#0A0A0A] hover:bg-[#FAFAFA] transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-7 h-7 bg-[#0A0A0A] text-white font-mono-tech text-[11px] flex items-center justify-center">
                        {u.avatarInitials}
                      </div>
                      <div>
                        <div className="text-xs font-medium text-[#0A0A0A]">{u.name}</div>
                        <div className="font-mono-tech text-[10px] text-[#737373]">{u.email}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#A3A3A3] group-hover:text-[#0A0A0A]" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="flex items-center justify-between border-t border-[#E5E5E5] pt-4 font-mono-tech text-[10px] text-[#737373] uppercase">
        <span>HALDEN DESIGN SYSTEM // MINIMALIST TREASURY</span>
        <span>GOOGLE IDENTITY SERVICES</span>
      </footer>
    </div>
  );
};
