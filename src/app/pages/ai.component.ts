import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatabaseService } from '../database.service';
import { FinanceService } from '../finance.service';
import { ToastService } from '../toast.service';
import { UiService } from '../ui.service';
import { renderMarkdown } from '../markdown';
import { AppSettings } from '../models';

/** Server contract for /api/ai/chat — see api/ai/chat.js. */
interface AiContract { success?: boolean; data?: { reply?: unknown }; error?: { code?: unknown; message?: unknown; detail?: unknown } }

function friendlyAiError(status: number, serverMessage?: string): string {
  if (serverMessage) return serverMessage;
  const map: Record<number, string> = {
    400: 'Pertanyaan tidak dapat diproses. Coba rumuskan ulang.',
    401: 'Kunci API Gemini ditolak. Periksa GOOGLE_GEMINI_API di Vercel, lalu deploy ulang.',
    403: 'Akses ke layanan AI ditolak. Periksa pengaturan kunci API di Vercel.',
    404: 'Endpoint AI tidak ditemukan. Pastikan aplikasi di-deploy lewat Vercel agar fungsi /api/ai/chat aktif.',
    405: 'Permintaan AI salah metode. Muat ulang halaman.',
    413: 'Data keuangan terlalu besar untuk dikirim ke AI. Coba lagi nanti.',
    429: 'Terlalu banyak permintaan. Coba lagi beberapa saat.',
    500: 'Terjadi kesalahan di server AI. Coba lagi sebentar.',
    502: 'Layanan AI memberikan respons tidak valid. Coba lagi sebentar.',
    503: 'Fitur AI belum dikonfigurasi di server. Isi GOOGLE_GEMINI_API (atau GEMINI_API_KEY) di Vercel, lalu deploy ulang.',
    504: 'Layanan AI tidak merespons tepat waktu. Coba lagi sebentar.',
  };
  return map[status] || `Layanan AI tidak tersedia (HTTP ${status}). Periksa koneksi, lalu coba lagi.`;
}

@Component({
  selector: 'app-ai',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai.component.html',
})
export class AiComponent {
  aiQuestion = '';
  aiAnswer = signal('');
  aiHtml = computed(() => renderMarkdown(this.aiAnswer()));
  aiLoading = signal(false);
  aiError = signal('');

  settings: AppSettings = { id: 'main' as const, displayName: '', aiConsent: false };

  constructor(
    public finance: FinanceService,
    public ui: UiService,
    private db: DatabaseService,
    private toast: ToastService,
  ) {}

  async ngOnInit(): Promise<void> {
    this.settings = (await this.db.db.settings.get('main')) || this.settings;
  }

  money(n: number): string { return this.finance.format(n); }

  async askGemini(): Promise<void> {
    this.aiError.set(''); this.aiAnswer.set('');
    if (!this.settings.aiConsent) { this.aiError.set('Aktifkan persetujuan penggunaan data terlebih dahulu.'); return; }
    if (this.ui.online() === false) { this.aiError.set('Asisten AI membutuhkan koneksi internet. Seluruh fitur keuangan lainnya tetap bisa dipakai offline.'); return; }
    if (!this.aiQuestion.trim()) return;
    this.aiLoading.set(true);
    try {
      const month = this.ui.month();
      const totals = this.finance.totalsFor(month);
      const snapshot = {
        summary: {
          month,
          mainBalance: this.finance.mainBalance(),
          savingsBalance: this.finance.savingsBalance(),
          income: totals.income, expense: totals.expense,
          spendingRate: Math.round(totals.spendingRate),
        },
        topExpenseCategories: this.finance.breakdownFor(month).map(([category, amount]) => ({ category, amount })),
        goals: this.finance.goals().filter(g => !g.archived).map(g => ({ title: g.title, target: g.target, current: this.finance.goalTotal(g.id), targetDate: g.targetDate })),
        budgets: this.finance.budgets().map(b => ({ category: b.category, amount: b.amount, month: b.month })),
        recentTransactions: this.finance.transactions().slice(0, 25).map(({ title, type, amount, category, date }) => ({ title, type, amount, category, date })),
      };
      const res = await fetch('/api/ai/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: this.aiQuestion, financialData: snapshot }),
      });
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      let json: AiContract | undefined;
      if (contentType.includes('json') || text.trim().startsWith('{')) { try { json = JSON.parse(text); } catch { json = undefined; } }
      if (json && json.success === true && typeof json.data?.reply === 'string' && json.data.reply.trim()) { this.aiAnswer.set(json.data.reply.trim()); return; }
      if (!res.ok) {
        const msg = friendlyAiError(res.status, typeof json?.error?.message === 'string' ? json.error.message : undefined);
        const detail = typeof json?.error?.detail === 'string' ? json.error.detail : '';
        throw new Error(detail ? `${msg} [${detail}]` : msg);
      }
      throw new Error('Endpoint /api/ai/chat tidak ditemukan di hosting ini. Fitur AI butuh fungsi backend — deploy aplikasi melalui Vercel (lihat README) agar AI aktif.');
    } catch (e) {
      if (e instanceof TypeError) this.aiError.set('Tidak dapat menghubungi server AI. Periksa koneksi internet.');
      else this.aiError.set(e instanceof Error ? e.message : 'Terjadi kesalahan.');
    } finally { this.aiLoading.set(false); }
  }

  async consentAI(accepted: boolean): Promise<void> {
    this.settings.aiConsent = accepted;
    this.settings.aiConsentAt = accepted ? new Date().toISOString() : undefined;
    await this.db.db.settings.put({ ...this.settings, id: 'main' as const });
    this.toast.show(accepted ? 'Persetujuan AI aktif.' : 'Persetujuan AI dicabut.');
  }
}
