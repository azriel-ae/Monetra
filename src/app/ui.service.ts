import { Injectable, signal } from '@angular/core';
import { Budget, RecurringRule, SavingsGoal, Transaction } from './models';

export type Page =
  | 'dashboard' | 'transactions' | 'savings' | 'budget' | 'analytics'
  | 'calendar' | 'recurring' | 'ai' | 'notifications' | 'settings';

export const PAGES: Page[] = [
  'dashboard', 'transactions', 'savings', 'budget', 'analytics',
  'calendar', 'recurring', 'ai', 'notifications', 'settings',
];

export const PAGE_TITLES: Record<Page, string> = {
  dashboard: 'Ringkasan',
  transactions: 'Transaksi',
  savings: 'Tabungan',
  budget: 'Anggaran',
  analytics: 'Analisis',
  calendar: 'Kalender',
  recurring: 'Berulang',
  ai: 'Asisten AI',
  notifications: 'Notifikasi',
  settings: 'Pengaturan',
};

export type ModalKind =
  | 'transaction' | 'goal' | 'deposit' | 'budget' | 'recurring' | 'tx-detail' | 'goal-history' | 'restore-mode';

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  resolve: (ok: boolean) => void;
}

/** Single source of truth for navigation, shared month, and open modal. */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly page = signal<Page>('dashboard');
  readonly moreMenu = signal(false);
  readonly modal = signal<ModalKind | null>(null);

  /** Selected month "YYYY-MM" shared by dashboard/transactions/budget/analytics/calendar. */
  readonly month = signal('');

  // Modal contexts
  readonly editingTx = signal<Transaction | null>(null);
  readonly newTxType = signal<'income' | 'expense'>('expense');
  readonly selectedGoal = signal<SavingsGoal | null>(null);
  readonly depositMode = signal<'deposit' | 'withdraw'>('deposit');
  readonly editingBudgetCategory = signal<string | null>(null);
  readonly editingRule = signal<RecurringRule | null>(null);
  readonly detailTx = signal<Transaction | null>(null);
  readonly restoreFile = signal<File | null>(null);

  // Confirm dialog
  readonly confirmRequest = signal<ConfirmRequest | null>(null);

  readonly online = signal(navigator.onLine);

  go(p: Page): void {
    this.page.set(p);
    this.moreMenu.set(false);
    const target = '#/' + p;
    if (location.hash !== target) location.hash = target;
  }

  openModal(kind: ModalKind): void { this.modal.set(kind); }
  closeModal(): void { this.modal.set(null); }

  /** Promise-based confirmation dialog. Resolves when the user answers. */
  confirm(title: string, message: string, options?: Partial<Pick<ConfirmRequest, 'confirmLabel' | 'cancelLabel' | 'danger'>>): Promise<boolean> {
    return new Promise(resolve => {
      this.confirmRequest.set({
        title, message,
        confirmLabel: options?.confirmLabel ?? 'Ya, lanjutkan',
        cancelLabel: options?.cancelLabel ?? 'Batal',
        danger: options?.danger ?? false,
        resolve,
      });
    });
  }

  settleConfirm(ok: boolean): void {
    const req = this.confirmRequest();
    this.confirmRequest.set(null);
    req?.resolve(ok);
  }

  openTransaction(type: 'income' | 'expense' = 'expense', tx?: Transaction): void {
    this.newTxType.set(type);
    this.editingTx.set(tx ?? null);
    this.openModal('transaction');
  }

  openDeposit(goal: SavingsGoal, mode: 'deposit' | 'withdraw' = 'deposit'): void {
    this.selectedGoal.set(goal);
    this.depositMode.set(mode);
    this.openModal('deposit');
  }
}
