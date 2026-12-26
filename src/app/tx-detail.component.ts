import { CommonModule } from '@angular/common';
import { Component, computed, effect, signal } from '@angular/core';
import { DatabaseService } from './database.service';
import { FinanceService } from './finance.service';
import { UiService } from './ui.service';
import { RecurringRule, Transaction } from './models';

/** Right-side drawer with the full detail of one transaction. */
@Component({
  selector: 'app-tx-detail',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tx-detail.component.html',
})
export class TxDetailComponent {
  readonly attachmentUrl = signal<string | null>(null);
  readonly rule = computed<RecurringRule | null>(() => {
    const tx = this.ui.detailTx();
    if (!tx?.recurringId) return null;
    return this.finance.recurring().find(r => r.id === tx.recurringId) ?? null;
  });

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private db: DatabaseService,
  ) {
    // Load the attachment preview whenever a new transaction is opened.
    effect(() => {
      const tx = this.ui.detailTx();
      const previous = this.attachmentUrl();
      if (previous) URL.revokeObjectURL(previous);
      this.attachmentUrl.set(null);
      if (tx?.attachmentId) {
        void this.db.attachmentUrl(tx.attachmentId).then(url => this.attachmentUrl.set(url ?? null));
      }
    });
  }

  get tx(): Transaction | null { return this.ui.detailTx(); }

  money(n: number): string { return this.finance.format(n); }

  close(): void { this.ui.detailTx.set(null); }

  edit(): void {
    const tx = this.tx;
    if (!tx) return;
    this.close();
    this.ui.openTransaction(tx.type, tx);
  }

  async remove(): Promise<void> {
    const tx = this.tx;
    if (!tx) return;
    this.close();
    const ok = await this.ui.confirm(`Hapus transaksi "${tx.title}"?`, 'Transaksi akan dihapus permanen dari perangkat ini.', { confirmLabel: 'Hapus', danger: true });
    if (!ok) return;
    await this.finance.deleteTransaction(tx.id);
  }
}

