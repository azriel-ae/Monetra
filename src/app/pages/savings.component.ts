import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { DatabaseService } from '../database.service';
import { FinanceService } from '../finance.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { ymd } from '../finance-math';
import { SavingsEntry, SavingsGoal } from '../models';

@Component({
  selector: 'app-savings',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './savings.component.html',
})
export class SavingsComponent implements OnInit, OnDestroy {
  readonly today = ymd(new Date());
  readonly historyGoal = signal<SavingsGoal | null>(null);
  readonly goalImageUrls = signal<Record<string, string>>({});

  goals = computed(() => this.finance.goals().filter(g => !g.archived));
  completed = computed(() => this.finance.goals().filter(g => g.archived));
  monthSavings = computed(() => this.finance.totalsFor(this.ui.month()).savingsNet);

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private toast: ToastService,
    private db: DatabaseService,
  ) {}

  money(n: number): string { return this.finance.format(n); }

  progress(goal: SavingsGoal): number {
    return Math.min(100, goal.target ? this.finance.goalTotal(goal.id) / goal.target * 100 : 0);
  }

  plan(goal: SavingsGoal) { return this.finance.planFor(goal, this.today); }

  estimate(goal: SavingsGoal) { return this.finance.estimateFor(goal, this.today); }

  entryCount(goalId: string): number {
    return this.finance.entries().filter(e => e.goalId === goalId).length;
  }

  entriesFor(goalId: string): SavingsEntry[] {
    return this.finance.entries().filter(e => e.goalId === goalId);
  }

  async ngOnInit(): Promise<void> {
    await this.loadGoalImages();
  }

  async ngOnDestroy(): Promise<void> {
    for (const url of Object.values(this.goalImageUrls())) URL.revokeObjectURL(url);
  }

  async loadGoalImages(): Promise<void> {
    const next: Record<string, string> = {};
    for (const goal of this.finance.goals()) {
      const url = await this.db.attachmentUrl(goal.imageId);
      if (url) next[goal.id] = url;
    }
    for (const url of Object.values(this.goalImageUrls())) URL.revokeObjectURL(url);
    this.goalImageUrls.set(next);
  }

  planStatus(plan: { status: string }): { label: string; cls: string } {
    return ({
      completed: { label: 'Tercapai', cls: 'done' },
      'not-started': { label: 'Belum dimulai', cls: 'neutral' },
      'on-track': { label: 'Sesuai rencana', cls: 'ok' },
      'slightly-behind': { label: 'Sedikit tertinggal', cls: 'warn' },
      behind: { label: 'Di bawah rencana', cls: 'behind' },
    } as Record<string, { label: string; cls: string }>)[plan.status] ?? { label: 'Tanpa rencana', cls: 'neutral' };
  }

  imageFor(goalId: string): string | undefined { return this.goalImageUrls()[goalId]; }

  openHistory(goal: SavingsGoal): void { this.historyGoal.set(goal); }
  closeHistory(): void { this.historyGoal.set(null); }

  async archiveGoal(goal: SavingsGoal): Promise<void> {
    const ok = await this.ui.confirm(`Arsipkan target "${goal.title}"?`, 'Target tidak lagi muncul di daftar utama, tetapi datanya tetap tersimpan dan bisa dipulihkan kapan saja.', { confirmLabel: 'Arsipkan' });
    if (!ok) return;
    await this.finance.archiveGoal(goal.id);
    this.toast.show('Target diarsipkan.');
  }

  async restoreGoal(goal: SavingsGoal): Promise<void> {
    await this.finance.restoreGoal(goal.id);
    this.toast.show('Target dikembalikan ke daftar utama.');
  }

  async removeHistoryEntry(entry: SavingsEntry): Promise<void> {
    const ok = await this.ui.confirm('Hapus catatan setoran ini?', 'Saldo tabungan akan dikembalikan sesuai jenis catatan (setoran/penarikan).', { confirmLabel: 'Hapus', danger: true });
    if (!ok) return;
    await this.db.db.entries.delete(entry.id);
    await this.finance.refresh();
    this.toast.show('Catatan dihapus.');
  }
}
