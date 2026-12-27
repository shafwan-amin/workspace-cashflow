export interface User {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  avatarUrl?: string;
  googleIdToken?: string;
  mcpToken?: string;
}

export interface WorkspaceMember {
  email: string;
  name: string;
  invitedAt: string;
}

export interface Workspace {
  id: string;
  name: string;
  code: string;
  themeId?: string;
  goalQuote?: string;
  members: WorkspaceMember[];
  createdAt: string;
}

export interface AdminFeeConfig {
  enabled: boolean;
  amount: number;
  dayOfMonth: number; // 1 - 28
  lastGeneratedMonth?: string; // YYYY-MM
}

export interface Account {
  id: string;
  workspaceId: string;
  name: string;
  bank: string;
  initialBalance: number;
  accentColor: string;
  iconId?: string;
  adminFee: AdminFeeConfig;
  archived: boolean;
  createdAt: string;
}

export type TransactionType = 'in' | 'out';
export type TransactionStatus = 'draft' | 'done';

export interface TransactionLog {
  id: string;
  action: string; // e.g., "created", "updated", "marked as done", "marked as draft", "archived", "restored"
  by: string;
  at: string; // ISO string
}

export interface Category {
  id: string;
  workspaceId: string;
  name: string;
  type: TransactionType;
  color: string;
  createdAt: string;
}

export interface Pocket {
  id: string;
  workspaceId: string;
  accountId: string;
  name: string;
  color: string;
  archived: boolean;
  createdAt: string;
}

export interface PocketAllocation {
  pocketId: string; // '__main__' for main account pocket, or Pocket.id
  amount: number;
}

export interface Transaction {
  id: string;
  workspaceId: string;
  accountId: string;
  parentId: string | null; // null = top-level, otherwise nested inside parent transaction
  categoryId?: string | null;
  title: string;
  type: TransactionType;
  amount: number;
  notes?: string;
  // Checklist feature (optional, default false)
  checklistEnabled: boolean;
  status: TransactionStatus; // if checklistEnabled is false, always 'done'
  month: string; // YYYY-MM (always present; primary time field when checklistEnabled && draft)
  date: string | null; // YYYY-MM-DD (null when checklistEnabled && draft; set when checked/done)
  // Links
  movePairId?: string;
  moveTargetAccountId?: string;
  billGroupId?: string;
  billItemId?: string;
  isAdminFee?: boolean;
  pocketAllocations?: PocketAllocation[];
  archived: boolean;
  logs: TransactionLog[];
  createdAt: string;
}

export interface Goal {
  id: string;
  workspaceId: string;
  accountId: string;
  /** Optional pocket link; when set, EXP pool & level-ups track that pocket's balance */
  pocketId?: string | null;
  title: string;
  targetAmount: number;
  /** Optional manual monthly increment; if omitted, auto-computed from historical net inflow */
  monthlyIncrementOverride?: number;
  /** Manual EXP / balance allocated to this goal */
  allocatedAmount?: number;
  /** Highest milestone target previously reached (used to detect step-back) */
  highestReachedMilestone: number;
  archived: boolean;
  createdAt: string;
}

export interface ComputedMilestone {
  level: number;
  targetAmount: number;
  monthLabel: string; // e.g. "Jan 2027"
  status: 'completed' | 'current' | 'stepback' | 'locked';
}

export interface TemplateItem {
  id: string;
  title: string;
  type: 'in' | 'out';
  amount: number;
  categoryId?: string | null;
  checklistEnabled: boolean;
  children?: TemplateItem[];
}

export interface TransactionTemplate {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  items: TemplateItem[];
  createdAt: string;
}

export interface BillItem {
  id: string;
  title: string;
  amount: number;
  dueDay: number; // 1 - 31
  month?: string | null; // YYYY-MM
  status?: 'unpaid' | 'paid'; // default 'unpaid'
  paidAt?: string | null; // YYYY-MM-DD
  notes?: string | null;
}

export interface BillGroup {
  id: string;
  workspaceId: string;
  title: string;
  items: BillItem[];
  createdAt: string;
}

export interface AppState {
  currentUser: User | null;
  /** Maps user email -> latest visited workspaceId */
  latestWorkspaceByEmail: Record<string, string>;
  /** Maps `${accountId}:${parentId ?? 'root'}` -> whether Checklist Mode is ON for that level */
  checklistLevels?: Record<string, boolean>;
  workspaces: Workspace[];
  accounts: Account[];
  transactions: Transaction[];
  goals: Goal[];
  templates: TransactionTemplate[];
  billGroups: BillGroup[];
  categories?: Category[];
  pockets?: Pocket[];
}
