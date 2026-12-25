import { Injectable, signal } from '@angular/core';
import { DatabaseService } from './database.service';
import { FinanceService } from './finance.service';
import { ToastService } from './toast.service';
import { UiService } from './ui.service';
import { validateBackup } from './finance-math';
import { AppSettings, Budget, RecurringRule, SavingsEntry, SavingsGoal, Transaction } from './models';

export interface MonetraBackup {
  app: string;
  backupVersion: number;
  createdAt: string;
  data: {
    transactions: Transaction[];
    goals: SavingsGoal[];
    entries: SavingsEntry[];
    budgets: Budget[];
    recurring?: RecurringRule[];
    attachments: { id: string; name: string; mime: string; createdAt: string; data: string }[];
    settings?: AppSettings[];
  };
}

export interface PendingRestore {
  file: File;
  parsed: MonetraBackup;
  counts: Record<string, number>;
  createdAt: string;
}

export type RestoreMode = 'merge' | 'replace';

@Injectable({ providedIn: 'root' })
export class BackupService {
  readonly pendingRestore = signal<PendingRestore | null>(null);

  constructor(
    private db: DatabaseService,
    private finance: FinanceService,
    private toast: ToastService,
    private ui: UiService,
  ) {}

  today(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  download(blob: Blob, name: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name; a.click();
    URL.revokeObjectURL(url);
  }

  /* ---------- Export ---------- */

  async backup(): Promise<void> {
    const [transactions, goals, entries, budgets, recurring, attachments, settings] = await Promise.all([
      this.db.db.transactions.toArray(), this.db.db.goals.toArray(), this.db.db.entries.toArray(),
      this.db.db.budgets.toArray(), this.db.db.recurring.toArray(), this.db.db.attachments.toArray(),
      this.db.db.settings.toArray(),
    ]);
    const attachmentData: MonetraBackup['data']['attachments'] = [];
    for (const a of attachments) {
      attachmentData.push({ id: a.id, name: a.name, mime: a.mime, createdAt: a.createdAt, data: await this.blobToData(a.blob) });
    }
    const payload: MonetraBackup = {
      app: 'Monetra', backupVersion: 2, createdAt: new Date().toISOString(),
      data: { transactions, goals, entries, budgets, recurring, attachments: attachmentData, settings },
    };
    this.download(new Blob([JSON.stringify(payload)], { type: 'application/json' }), `monetra-backup-${this.today()}.json`);
    this.toast.show('Backup berhasil dibuat.');
  }

  blobToData(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
  }

  /* ---------- Restore (two-step: pick → confirm → import) ---------- */

  /** Step 1: read + validate the file, then ask the user for a mode. */
  async pickRestore(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      let parsed: unknown;
      try { parsed = JSON.parse(await file.text()); } catch { throw new Error('File backup bukan JSON yang valid.'); }
      const counts = validateBackup(parsed);
      const data = parsed as MonetraBackup;
      this.pendingRestore.set({ file, parsed: data, counts, createdAt: data.createdAt || '' });
      this.ui.openModal('restore-mode');
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'File backup tidak valid.', 4200);
    }
  }

  /** Step 2: import with the chosen mode after explicit confirmation. */
  async doRestore(mode: RestoreMode): Promise<void> {
    const pending = this.pendingRestore();
    if (!pending) return;
    const d = pending.parsed.data;
    try {
      if (mode === 'replace') {
        const ok = await this.ui.confirm(
          'Ganti seluruh data?',
          'Semua data yang ada sekarang dihapus, lalu diganti dengan isi backup. Tindakan ini tidak dapat dibatalkan — pastikan Anda sudah membuat backup data saat ini.',
          { confirmLabel: 'Ya, ganti semua', danger: true },
        );
        if (!ok) return;
        await this.backup(); // auto-backup of the current data before replacing
        await this.db.db.transaction('rw', this.db.db.tables, async () => {
          for (const t of this.db.db.tables) if (t.name !== 'notifications') await t.clear();
        });
      }
      await this.db.db.transaction('rw', this.db.db.tables, async () => {
        for (const x of d.transactions) await this.db.db.transactions.put(x);
        for (const x of d.goals) await this.db.db.goals.put(x);
        for (const x of d.entries) await this.db.db.entries.put(x);
        for (const x of d.budgets) await this.db.db.budgets.put(x);
        for (const x of d.recurring || []) await this.db.db.recurring.put(x);
        for (const x of d.settings || []) await this.db.db.settings.put(x);
        for (const x of d.attachments) {
          const bytes = Uint8Array.from(atob(x.data), c => c.charCodeAt(0));
          await this.db.db.attachments.put({ id: x.id, name: x.name, mime: x.mime, createdAt: x.createdAt, blob: new Blob([bytes], { type: x.mime }) });
        }
      });
      await this.finance.refresh();
      this.pendingRestore.set(null);
      this.ui.closeModal();
      this.toast.show(mode === 'replace' ? 'Restore berhasil — data diganti dari backup.' : 'Restore berhasil — data digabungkan.');
    } catch (e) {
      this.toast.show(e instanceof Error ? e.message : 'Import gagal.', 4200);
    }
  }

  cancelRestore(): void {
    this.pendingRestore.set(null);
    this.ui.closeModal();
  }

  /* ---------- CSV ---------- */

  exportCsv(): void {
    const rows = this.finance.transactions();
    const q = (value: string | number | null | undefined) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = [
      'Tanggal,Jenis,Nama,Kategori,Nominal,Catatan,Berulang',
      ...rows.map(t => [
        t.date, t.type, t.title, t.category, t.amount, t.note || '', t.recurringId ? 'Ya' : 'Tidak',
      ].map(q).join(',')),
    ].join('\n');
    this.download(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), `monetra-transaksi-${this.today()}.csv`);
    this.toast.show('CSV berhasil diunduh.');
  }

  /* ---------- Printable monthly report ---------- */

  printReport(): void {
    const month = this.ui.month();
    const tx = this.finance.transactions().filter(t => t.date.startsWith(month));
    const t = this.finance.totalsFor(month);
    const m = (n: number) => this.finance.format(n);
    const rows = tx.map(x => `<tr><td>${x.date}</td><td>${x.title.replace(/[<>]/g, '')}</td><td>${x.category}</td><td>${x.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}</td><td style="text-align:right">${m(x.amount)}</td></tr>`).join('');
    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) { this.toast.show('Izinkan pop-up untuk mencetak laporan.'); return; }
    const label = new Date(month + '-02').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    w.document.write(`<!doctype html><html lang="id"><head><title>Laporan Monetra</title><style>body{font:13px Arial;padding:35px;color:#23272E}h1{color:#1E3A5F}p{color:#6B7480}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{text-align:left;border-bottom:1px solid #E7E4DC;padding:9px}th{background:#F4F2EC}.summary{display:flex;gap:30px;margin-top:25px}.summary b{display:block;font-size:18px;margin-top:5px}</style></head><body><h1>MONETRA</h1><p>Laporan keuangan · ${label}</p><div class="summary"><div>Pemasukan<b>${m(t.income)}</b></div><div>Pengeluaran<b>${m(t.expense)}</b></div><div>Arus kas<b>${m(t.balance)}</b></div></div><table><thead><tr><th>Tanggal</th><th>Transaksi</th><th>Kategori</th><th>Jenis</th><th>Nominal</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  }
}
