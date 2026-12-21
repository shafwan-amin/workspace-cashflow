import React, { useState } from 'react';
import { X, Plus, UserPlus, Check, KeyRound, Copy } from 'lucide-react';
import { User, Workspace } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  currentUser: User | null;
  workspaces: Workspace[];
  activeWorkspaceId: string | null;
  onSelectWorkspace: (id: string) => void;
  onCreateWorkspace: (name: string) => void;
  onInviteMember: (workspaceId: string, name: string, email: string) => void;
}

export const WorkspaceModal: React.FC<Props> = ({
  open,
  onClose,
  currentUser,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  onInviteMember,
}) => {
  const [newWsName, setNewWsName] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [copiedToken, setCopiedToken] = useState(false);

  if (!open) return null;

  const activeWs = workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    onCreateWorkspace(newWsName.trim());
    setNewWsName('');
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWs) return;
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!inviteName.trim() || !cleanEmail.endsWith('@gmail.com')) {
      setInviteError('Masukkan nama dan alamat @gmail.com yang valid.');
      return;
    }
    onInviteMember(activeWs.id, inviteName.trim(), cleanEmail);
    setInviteName('');
    setInviteEmail('');
    setInviteError('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-[#0A0A0A] w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E5E5]">
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-widest text-[#737373]">
              WORKSPACE DIRECTORY
            </p>
            <h3 className="text-base font-medium">Switch, Create & Invite Members</h3>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-neutral-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-8">
          {/* Switch Workspace */}
          <div>
            <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-3">
              YOUR WORKSPACES (LATEST VISIT AUTO-SAVED)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <button
                    key={ws.id}
                    onClick={() => {
                      onSelectWorkspace(ws.id);
                      onClose();
                    }}
                    className={`p-4 border text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                        : 'border-[#E5E5E5] hover:border-[#0A0A0A] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono-tech text-[10px] opacity-70">{ws.code}</span>
                      {isActive && <Check className="w-3.5 h-3.5" />}
                    </div>
                    <div className="font-medium text-sm">{ws.name}</div>
                    <div className="font-mono-tech text-[10px] opacity-70 mt-1">
                      {ws.members.length} member(s)
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Create New Workspace */}
          <form onSubmit={handleCreate} className="pt-6 border-t border-[#E5E5E5]">
            <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-3">
              CREATE NEW WORKSPACE
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={newWsName}
                onChange={(e) => setNewWsName(e.target.value)}
                placeholder="Nama workspace baru (mis. Bisnis Kopi, Keluarga)"
                className="flex-1 px-3.5 py-2 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#0A0A0A] text-white text-sm font-medium hover:bg-neutral-800 flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Buat</span>
              </button>
            </div>
          </form>

          {/* Invite Member to Active Workspace */}
          {activeWs && (
            <div className="pt-6 border-t border-[#E5E5E5]">
              <p className="font-mono-tech text-[10px] uppercase tracking-wider text-[#737373] mb-3">
                MEMBERS IN "{activeWs.name.toUpperCase()}" (NO RBAC — EQUAL ACCESS)
              </p>
              <div className="space-y-2 mb-4">
                {activeWs.members.map((m) => (
                  <div
                    key={m.email}
                    className="flex items-center justify-between px-3.5 py-2 border border-[#E5E5E5] bg-[#FAFAFA] text-sm"
                  >
                    <div>
                      <span className="font-medium">{m.name}</span>
                      <span className="font-mono-tech text-xs text-[#737373] ml-2">{m.email}</span>
                    </div>
                    <span className="font-mono-tech text-[10px] uppercase text-emerald-700">
                      ACTIVE
                    </span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => {
                    setInviteName(e.target.value);
                    setInviteError('');
                  }}
                  placeholder="Nama member"
                  className="sm:col-span-4 px-3 py-2 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    setInviteError('');
                  }}
                  placeholder="member@gmail.com"
                  className="sm:col-span-5 px-3 py-2 text-sm border border-[#E5E5E5] focus:border-[#0A0A0A] focus:outline-none"
                />
                <button
                  type="submit"
                  className="sm:col-span-3 px-3 py-2 border border-[#0A0A0A] bg-white hover:bg-[#0A0A0A] hover:text-white text-sm font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Invite</span>
                </button>
              </form>
              {inviteError && <p className="text-xs text-red-600 mt-2">{inviteError}</p>}
            </div>
          )}

          {/* Personal Scoped MCP Access */}
          {currentUser && (
            <div className="pt-6 border-t border-[#E5E5E5] space-y-2.5">
              <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-wider text-[#737373]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>PERSONAL MCP TOKEN (SCOPED TO {currentUser.email.toUpperCase()})</span>
              </div>
              <p className="text-xs text-[#737373]">
                Gunakan Bearer Token ini saat menghubungkan{' '}
                <code className="font-mono-tech text-[11px]">
                  https://workspace-cashflow-mcp.frametip-web.workers.dev/mcp
                </code>{' '}
                di Gemini / ChatGPT agar akses dibatasi hanya ke workspace milik akun Anda.
              </p>
              {currentUser.mcpToken ? (
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={currentUser.mcpToken}
                    className="flex-1 px-3 py-2 text-xs font-mono-tech border border-[#E5E5E5] bg-[#FAFAFA]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(currentUser.mcpToken ?? '');
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2000);
                    }}
                    className="px-3 py-2 border border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-mono-tech uppercase flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedToken ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs font-mono-tech text-amber-700 bg-amber-50 border border-amber-200 p-2.5">
                  Login menggunakan Google SSO untuk menerbitkan Personal MCP Token otomatis.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
