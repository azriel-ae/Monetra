import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BackupService } from '../backup.service';
import { FinanceService } from '../finance.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { Transaction } from '../models';

type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc';

@Component({
  selector: 'app-transactions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './transactions.component.html',
})
export class TransactionsComponent {
  readonly categories = ['Makanan', 'Transportasi', 'Belanja', 'Tagihan', 'Pendidikan', 'Kesehatan', 'Hiburan', 'Tempat tinggal', 'Gaji', 'Freelance', 'Bonus', 'Lainnya'];

  search = signal('');
  typeFilter = signal<'all' | 'income' | 'expense'>('all');
  categoryFilter = signal('all');
  from = signal('');
  to = signal('');
  sortKey = signal<SortKey>('date-desc');

  totals = computed(() => this.finance.totalsFor(this.ui.month()));

  filtered = computed<Transaction[]>(() => {
    const q = this.search().trim().toLowerCase();
    const type = this.typeFilter();
    const cat = this.categoryFilter();
    const from = this.from();
    const to = this.to();
    let rows = this.finance.transactions().filter(t => {
      if (q && !t.title.toLowerCase().includes(q) && !t.category.toLowerCase().includes(q) && !(t.note || '').toLowerCase().includes(q)) return false;
      if (type !== 'all' && t.type !== type) return false;
      if (cat !== 'all' && t.category !== cat) return false;
      if (from && t.date < from) return false;
      if (to && t.date > to) return false;
      return true;
    });
    switch (this.sortKey()) {
      case 'date-asc': rows = [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)); break;
      case 'amount-desc': rows = [...rows].sort((a, b) => b.amount - a.amount); break;
      case 'amount-asc': rows = [...rows].sort((a, b) => a.amount - b.amount); break;
      default: rows = [...rows].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    }
    return rows;
  });

  filteredIncome = computed(() => this.filtered().filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0));
  filteredExpense = computed(() => this.filtered().filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0));

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private toast: ToastService,
    public backup: BackupService,
  ) {}

  money(n: number): string { return this.finance.format(n); }

  monthLabel(): string {
    return new Date(this.ui.month() + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  }

  async removeTransaction(tx: Transaction): Promise<void> {
    const ok = await this.ui.confirm(`Hapus transaksi "${tx.title}"?`, 'Transaksi akan dihapus permanen dari perangkat ini.', { confirmLabel: 'Hapus', danger: true });
    if (!ok) return;
    await this.finance.deleteTransaction(tx.id);
    this.toast.show('Transaksi dihapus.');
  }

  resetFilters(): void {
    this.search.set(''); this.typeFilter.set('all'); this.categoryFilter.set('all');
    this.from.set(''); this.to.set(''); this.sortKey.set('date-desc');
  }

  hasActiveFilter(): boolean {
    return Boolean(this.search() || this.typeFilter() !== 'all' || this.categoryFilter() !== 'all' || this.from() || this.to());
  }
}
