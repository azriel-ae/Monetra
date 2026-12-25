/** Monetra data models — IndexedDB (Dexie) backed. All money values are integer Rupiah. */

export type TxType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TxType;
  title: string;
  amount: number;
  category: string;
  date: string;            // YYYY-MM-DD
  note?: string;
  attachmentId?: string;
  /** Set when this transaction was generated from a recurring rule (duplicate prevention). */
  recurringId?: string;
  createdAt: string;      // ISO timestamp
}

export type DurationUnit = 'months' | 'years';

export interface SavingsGoal {
  id: string;
  title: string;
  target: number;
  targetDate?: string;
  /** Plan fields. A goal with these gets daily/weekly/monthly needs computed. */
  startDate?: string;
  durationValue?: number;
  durationUnit?: DurationUnit;
  /** Set when the saved total first reached the target. */
  completedAt?: string;
  imageId?: string;
  note?: string;
  createdAt: string;
  archived?: boolean;
}

export interface SavingsEntry {
  id: string;
  goalId: string;
  type: 'deposit' | 'withdrawal';
  amount: number;
  date: string;
  note?: string;
  attachmentId?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  category: string;
  amount: number;
  month: string;          // YYYY-MM
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly';

export interface RecurringRule {
  id: string;
  type: TxType;
  title: string;
  amount: number;
  category: string;
  frequency: RecurringFrequency;
  /** Inclusive start date, YYYY-MM-DD. */
  startDate: string;
  /** Next date that has not been materialised yet. */
  nextDate: string;
  /** null = open-ended, otherwise the last allowed date (inclusive). */
  endDate?: string | null;
  note?: string;
  active: boolean;
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  mime: string;
  blob: Blob;
  createdAt: string;
}

export type NotificationKind = 'budget-warning' | 'overspending' | 'savings' | 'goal' | 'recurring' | 'info';

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  kind: NotificationKind;
}

export interface AppSettings {
  id: 'main';
  displayName: string;
  reminderEnabled?: boolean;
  dailyReminderEnabled?: boolean;
  goalReminderEnabled?: boolean;
  reminderTime?: string;
  soundEnabled?: boolean;
  soundVolume?: number;
  aiConsent: boolean;
  aiConsentAt?: string;
  lastReminderDate?: string;
  lastGoalReminderDate?: string;
}

/** Computed savings plan for a goal, derived from real calendar dates. */
export interface SavingsPlan {
  startDate: string;
  targetDate: string;
  totalDays: number;
  elapsedDays: number;
  perDay: number;
  perWeek: number;
  perMonth: number;
  saved: number;
  remaining: number;
  progress: number;       // 0..100
  /** Amount the user should have saved by today to stay on plan. */
  expectedByNow: number;
  status: 'completed' | 'not-started' | 'on-track' | 'slightly-behind' | 'behind';
}

/** Estimated completion of a goal from the actual deposit pace. */
export interface CompletionEstimate {
  /** Average saved per week based on all deposits so far. */
  weeklyRate: number;
  weeksRemaining: number;
  /** YYYY-MM-DD or null when the pace is zero / no deposits yet. */
  estimatedDate: string | null;
}

/** Budget utilisation for one category in one month. */
export interface BudgetStatus {
  category: string;
  amount: number;
  used: number;
  remaining: number;
  percent: number;        // 0..100 (capped)
  over: boolean;
}

export interface MonthlyTotals {
  month: string;          // YYYY-MM
  income: number;
  expense: number;
  balance: number;        // income − expense
  savingsDeposits: number;
  savingsWithdrawals: number;
  savingsNet: number;     // deposits − withdrawals
  netWorthChange: number; // balance − savingsNet
  spendingRate: number;   // expense / income * 100 (0 when no income)
}

export interface MonthPoint extends MonthlyTotals { }

/** A data-driven insight. Never fabricated: every line is derived from real rows. */
export interface FinanceInsight {
  id: string;
  tone: 'positive' | 'warning' | 'neutral';
  title: string;
  detail: string;
}
