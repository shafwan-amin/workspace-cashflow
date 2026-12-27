import React, { useState } from 'react';
import { Pencil, Check, X, Trophy, Quote } from 'lucide-react';
import { Account, Goal, Pocket, Transaction } from '../types';
import { BankLogo } from './BankIconPicker';
import {
  MAIN_POCKET_ID,
  computeGoalMilestones,
  computeHistoricalMonthlyIncrement,
  formatIDR,
} from '../utils/format';

interface Props {
  goals: Goal[];
  accounts: Account[];
  pockets: Pocket[];
  transactions: Transaction[];
  quote: string;
  onUpdateQuote: (nextQuote: string) => void;
  onOpenGoalsTab: () => void;
}

const DEFAULT_QUOTE = 'Alhamdulillah ya Allah atas kenikmatan ini';

export const OverviewGoalsCard: React.FC<Props> = ({
  goals,
  accounts,
  pockets,
  transactions,
  quote,
  onUpdateQuote,
  onOpenGoalsTab,
}) => {
  const [editingQuote, setEditingQuote] = useState(false);
  const [draftQuote, setDraftQuote] = useState(quote || DEFAULT_QUOTE);

  const activeGoals = goals.filter((g) => !g.archived);
  const displayQuote = quote.trim() || DEFAULT_QUOTE;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateQuote(draftQuote.trim() || DEFAULT_QUOTE);
    setEditingQuote(false);
  };

  return (
    <div className="bg-white border border-[#E5E5E5] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight flex items-center gap-2">
            <Trophy className="w-4 h-4" />
            <span>Progress Goals</span>
          </h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Ringkasan milestone terakhir yang terlewati dan target berikutnya.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenGoalsTab}
          className="self-start sm:self-auto px-3 py-1.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] hover:border-[#0A0A0A] cursor-pointer"
        >
          Kelola Goals
        </button>
      </div>

      {/* Editable Quote */}
      <div className="border-l-2 border-[#0A0A0A] pl-3.5 py-1 bg-[#FAFAFA]/70">
        {editingQuote ? (
          <form onSubmit={handleSave} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={draftQuote}
              onChange={(e) => setDraftQuote(e.target.value)}
              placeholder={DEFAULT_QUOTE}
              autoFocus
              className="flex-1 px-3 py-1.5 text-sm italic border border-[#E5E5E5] bg-white"
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="submit"
                className="px-2.5 py-1.5 text-xs font-mono-tech uppercase bg-[#0A0A0A] text-white flex items-center gap-1 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftQuote(displayQuote);
                  setEditingQuote(false);
                }}
                className="px-2.5 py-1.5 text-xs font-mono-tech uppercase border border-[#E5E5E5] bg-white flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <blockquote className="flex items-start gap-2 text-sm italic text-[#404040]">
              <Quote className="w-3.5 h-3.5 shrink-0 mt-1 opacity-50" />
              <span>“{displayQuote}”</span>
            </blockquote>
            <button
              type="button"
              onClick={() => {
                setDraftQuote(displayQuote);
                setEditingQuote(true);
              }}
              title="Edit Quote"
              className="p-1 text-[#737373] hover:text-[#0A0A0A] shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 1 Row per 1 Goal */}
      {activeGoals.length === 0 ? (
        <p className="text-xs text-[#737373] py-2">
          Belum ada goal aktif. Buat goal di tab Goals untuk memantau milestone.
        </p>
      ) : (
        <div className="divide-y divide-[#E5E5E5] border border-[#E5E5E5]">
          {activeGoals.map((goal) => {
            const acc = accounts.find((a) => a.id === goal.accountId);
            const allocated = goal.allocatedAmount ?? 0;
            const hist = acc ? computeHistoricalMonthlyIncrement(acc.id, transactions) : 1_000_000;
            const stats = computeGoalMilestones(goal, allocated, hist);
            const lastPassed = [...stats.milestones]
              .reverse()
              .find((m) => m.status === 'completed');

            return (
              <div
                key={goal.id}
                onClick={onOpenGoalsTab}
                className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 hover:bg-[#FAFAFA] cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{goal.title}</span>
                    <span className="font-mono-tech text-[10px] px-1.5 py-0.5 bg-[#FAFAFA] border border-[#E5E5E5] text-[#525252]">
                      {stats.progressPercent.toFixed(1)}%
                    </span>
                  </div>
                  {acc && (
                    <div className="font-mono-tech text-[10px] text-[#737373] mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <BankLogo iconId={acc.iconId} accentColor={acc.accentColor} size="sm" />
                      <span>
                        {acc.name}
                        {goal.pocketId
                          ? ` (${
                              goal.pocketId === MAIN_POCKET_ID
                                ? 'Pocket Utama'
                                : pockets.find((p) => p.id === goal.pocketId)?.name ?? 'Pocket'
                            })`
                          : ''}{' '}
                        • EXP {formatIDR(allocated)} / {formatIDR(goal.targetAmount)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:gap-6 shrink-0 font-mono-tech text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-[#737373]">Terlewati</div>
                    <div className="font-semibold text-emerald-700 mt-0.5">
                      {lastPassed
                        ? `Lv.${lastPassed.level} • ${formatIDR(lastPassed.targetAmount)}`
                        : 'Belum ada'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#737373]">Next Milestone</div>
                    <div className="font-semibold mt-0.5">
                      {stats.nextMilestone
                        ? `Lv.${stats.nextMilestone.level} • ${formatIDR(stats.nextMilestone.targetAmount)}`
                        : 'Tercapai'}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
