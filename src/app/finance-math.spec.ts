import { describe, expect, it } from 'vitest';
import {
  addMonthsYmd, advanceNextDate, budgetStatuses, buildInsights, categoryBreakdown,
  computeMainBalance, computeSavingsBalance, dueDates, estimateCompletion, goalTotal,
  healthIndicators, monthlyTotals, nextRecurringDate, savingsPlanFor, shiftMonth,
  targetDateFor, validateBackup,
} from './finance-math';
import { Budget, RecurringRule, SavingsEntry, SavingsGoal, Transaction } from './models';

/* Test data factory helpers */
let seq = 0;
function tx(partial: Partial<Transaction> & { type: Transaction['type']; amount: number; date: string; title?: string }): Transaction {
  seq++;
  return {
    id: `tx-${seq}`, type: partial.type, title: partial.title ?? 'T', amount: partial.amount,
    category: partial.category ?? 'Makanan', date: partial.date,
    createdAt: partial.date + 'T08:00:00.000Z',
  };
}
function entry(goalId: string, type: 'deposit' | 'withdrawal', amount: number, date: string): SavingsEntry {
  return { id: `e-${goalId}-${type}-${amount}-${date}`, goalId, type, amount, date, createdAt: date + 'T08:00:00.000Z' };
}
function goal(partial: Partial<SavingsGoal> & { target: number }): SavingsGoal {
  return {
    id: partial.id ?? 'g1', title: partial.title ?? 'Target', target: partial.target,
    targetDate: partial.targetDate, startDate: partial.startDate,
    durationValue: partial.durationValue, durationUnit: partial.durationUnit,
    completedAt: partial.completedAt, createdAt: partial.createdAt ?? '2026-01-01T00:00:00.000Z',
    archived: partial.archived,
  };
}

describe('aturan akuntansi saldo', () => {
  const transactions = [
    tx({ type: 'income', amount: 5_000_000, date: '2026-01-05' }),
    tx({ type: 'expense', amount: 1_500_000, date: '2026-01-10' }),
  ];
  const entries = [
    entry('g1', 'deposit', 1_000_000, '2026-01-12'),
    entry('g1', 'withdrawal', 400_000, '2026-01-20'),
    entry('g2', 'deposit', 300_000, '2026-01-25'),
  ];

  it('saldo utama = pemasukan − pengeluaran − setoran + penarikan', () => {
    // 5.000.000 − 1.500.000 − (1.000.000 + 300.000) + 400.000 = 2.600.000
    expect(computeMainBalance(transactions, entries)).toBe(2_600_000);
  });

  it('saldo tabungan = setoran − penarikan (seluruh target)', () => {
    expect(computeSavingsBalance(entries)).toBe(900_000);
  });

  it('saldo per target dihitung terpisah', () => {
    expect(goalTotal('g1', entries)).toBe(600_000);
    expect(goalTotal('g2', entries)).toBe(300_000);
  });

  it('setoran bukan pengeluaran — tidak ada double counting', () => {
    const totals = monthlyTotals('2026-01', transactions, entries);
    expect(totals.income).toBe(5_000_000);
    expect(totals.expense).toBe(1_500_000);
    expect(totals.savingsDeposits).toBe(1_300_000);
    expect(totals.savingsWithdrawals).toBe(400_000);
    expect(totals.savingsNet).toBe(900_000);
    expect(totals.balance).toBe(3_500_000); // income - expense, tidak dipengaruhi tabungan
  });

  it('perubahan kekayaan bersih = arus kas − alokasi tabungan', () => {
    const totals = monthlyTotals('2026-01', transactions, entries);
    expect(totals.netWorthChange).toBe(3_500_000 - 900_000);
  });
});

describe('anggaran', () => {
  const transactions = [
    tx({ type: 'expense', amount: 800_000, date: '2026-02-01', category: 'Makanan' }),
    tx({ type: 'expense', amount: 400_000, date: '2026-02-05', category: 'Makanan' }),
    tx({ type: 'expense', amount: 100_000, date: '2026-02-06', category: 'Transportasi' }),
    tx({ type: 'expense', amount: 50_000, date: '2026-01-30', category: 'Makanan' }), // bulan lain
  ];
  const budgets: Budget[] = [
    { id: 'b1', category: 'Makanan', amount: 1_000_000, month: '2026-02' },
    { id: 'b2', category: 'Transportasi', amount: 200_000, month: '2026-02' },
  ];

  it('utilisasi, sisa, dan indikator terlewati dihitung dari transaksi bulan itu saja', () => {
    const statuses = budgetStatuses(budgets, transactions, '2026-02');
    const makanan = statuses.find(s => s.category === 'Makanan')!;
    expect(makanan.used).toBe(1_200_000);
    expect(makanan.remaining).toBe(-200_000);
    expect(makanan.over).toBe(true);
    expect(makanan.percent).toBe(100); // capped
    const transport = statuses.find(s => s.category === 'Transportasi')!;
    expect(transport.used).toBe(100_000);
    expect(transport.remaining).toBe(100_000);
    expect(transport.over).toBe(false);
    expect(transport.percent).toBe(50);
  });

  it('breakdown kategori memisahkan jenis dan bulan', () => {
    expect(categoryBreakdown(transactions, '2026-02')).toEqual([['Makanan', 1_200_000], ['Transportasi', 100_000]]);
    expect(categoryBreakdown(transactions, '2026-01')).toEqual([['Makanan', 50_000]]);
    expect(categoryBreakdown(transactions, '2026-02', 'income')).toEqual([]);
  });
});

describe('rencana & estimasi target tabungan', () => {
  it('plan: kebutuhan harian dan status sesuai rencana', () => {
    const g = goal({ target: 3_000_000, startDate: '2026-01-01', durationValue: 3, durationUnit: 'months', targetDate: targetDateFor('2026-01-01', 3, 'months'), createdAt: '2026-01-01T00:00:00Z' });
    const entries = [entry('g1', 'deposit', 1_000_000, '2026-01-10')];
    const plan = savingsPlanFor(g, 1_000_000, '2026-01-15')!;
    expect(plan.totalDays).toBe(90);
    expect(plan.perDay).toBe(33_334); // ceil(3.000.000 / 90)
    expect(plan.saved).toBe(1_000_000);
    expect(plan.remaining).toBe(2_000_000);
    expect(['on-track', 'slightly-behind']).toContain(plan.status);
  });

  it('estimasi selesai dihitung dari ritme setoran aktual', () => {
    const g = goal({ target: 2_800_000 });
    // 700.000 dalam 2 minggu pertama → 350.000/minggu → sisa 2.100.000 = 6 minggu
    const entries = [entry('g1', 'deposit', 700_000, '2026-02-01')];
    const est = estimateCompletion(g, entries, '2026-02-15')!;
    expect(est.weeklyRate).toBe(350_000);
    expect(est.weeksRemaining).toBe(6);
    expect(est.estimatedDate).toBe('2026-03-29');
  });

  it('tanpa setoran belum ada estimasi', () => {
    expect(estimateCompletion(goal({ target: 1_000_000 }), [], '2026-02-01')).toBeNull();
  });
});

describe('transaksi berulang', () => {
  it('frekuensi harian/mingguan/bulanan menambah periode dengan benar', () => {
    expect(nextRecurringDate('2026-01-31', 'daily')).toBe('2026-02-01');
    expect(nextRecurringDate('2026-01-01', 'weekly')).toBe('2026-01-08');
    expect(nextRecurringDate('2026-01-31', 'monthly')).toBe('2026-02-28'); // clamp akhir bulan
  });

  it('tanggal jatuh tempo mengejar ketertinggalan hingga hari ini (max 60)', () => {
    const rule: RecurringRule = {
      id: 'r1', type: 'expense', title: 'Sewa', amount: 500_000, category: 'Tagihan',
      frequency: 'monthly', startDate: '2025-01-01', nextDate: '2026-01-01', endDate: null, active: true,
      createdAt: '2025-01-01T00:00:00Z',
    };
    expect(dueDates(rule, '2026-03-01')).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']);
    expect(advanceNextDate(rule, '2026-03-01')).toBe('2026-04-01');
  });

  it('batas 60 kejadian mencegah loop tanpa batas', () => {
    const rule: RecurringRule = {
      id: 'r2', type: 'expense', title: 'Kopi', amount: 20_000, category: 'Makanan',
      frequency: 'daily', startDate: '2020-01-01', nextDate: '2020-01-01', endDate: null, active: true,
      createdAt: '2020-01-01T00:00:00Z',
    };
    expect(dueDates(rule, '2026-01-01').length).toBe(60);
  });

  it('endDate menghentikan materialisasi', () => {
    const rule: RecurringRule = {
      id: 'r3', type: 'income', title: 'Proyek', amount: 1_000_000, category: 'Freelance',
      frequency: 'monthly', startDate: '2026-01-01', nextDate: '2026-01-01', endDate: '2026-02-01', active: true,
      createdAt: '2026-01-01T00:00:00Z',
    };
    expect(dueDates(rule, '2026-06-01')).toEqual(['2026-01-01', '2026-02-01']);
    expect(advanceNextDate(rule, '2026-06-01')).toBe('2026-03-01'); // berhenti setelah endDate (inklusif)
  });
});

describe('tren & indikator kesehatan', () => {
  it('shiftMonth menangani pergantian tahun', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('addMonthsYmd clamp tanggal akhir bulan', () => {
    expect(addMonthsYmd('2026-01-31', 1)).toBe('2026-02-28');
    expect(targetDateFor('2026-01-15', 1, 'years')).toBe('2027-01-15');
  });

  it('indikator kesehatan: rasio tabungan dan dana darurat', () => {
    const transactions = [
      tx({ type: 'income', amount: 4_000_000, date: '2026-03-01' }),
      tx({ type: 'expense', amount: 3_000_000, date: '2026-03-02' }),
    ];
    const h = healthIndicators('2026-03', transactions, [], 9_000_000);
    expect(h.expenseRatio).toBe(75);
    expect(h.savingsRate).toBe(25);
    expect(h.savingsMonthsCovered).toBe(3); // 9.000.000 / 3.000.000
    expect(h.state).toBe('warning');
  });
});

describe('insight dari data nyata', () => {
  it('tidak membuat insight saat tidak ada data', () => {
    expect(buildInsights([], [], [], [], '2026-04-01')).toEqual([]);
  });

  it('mendeteksi anggaran terlewati dan kenaikan pengeluaran', () => {
    const transactions = [
      tx({ type: 'expense', amount: 2_000_000, date: '2026-04-10', category: 'Belanja' }),
      tx({ type: 'expense', amount: 1_000_000, date: '2026-03-10', category: 'Belanja' }),
    ];
    const budgets: Budget[] = [{ id: 'b', category: 'Belanja', amount: 1_500_000, month: '2026-04' }];
    const insights = buildInsights(transactions, [], [], budgets, '2026-04-15');
    const titles = insights.map(i => i.id);
    expect(titles).toContain('mom-spending');
    expect(titles).toContain('budget-breach');
  });
});

describe('validasi backup', () => {
  const validBackup = {
    app: 'Monetra',
    backupVersion: 2,
    createdAt: '2026-04-01T00:00:00Z',
    data: {
      transactions: [tx({ type: 'income', amount: 1_000, date: '2026-01-01' })],
      goals: [goal({ target: 5_000 })],
      entries: [entry('g1', 'deposit', 1_000, '2026-01-02')],
      budgets: [{ id: 'b', category: 'Makanan', amount: 500, month: '2026-01' }],
      recurring: [],
      attachments: [],
      settings: [],
    },
  };

  it('backup valid lolos dan menghitung baris per tabel', () => {
    const counts = validateBackup(validBackup);
    expect(counts['transactions']).toBe(1);
    expect(counts['goals']).toBe(1);
    expect(counts['entries']).toBe(1);
  });

  it('backup v1 (tanpa recurring) tetap diterima', () => {
    const v1 = JSON.parse(JSON.stringify(validBackup));
    delete v1.data.recurring;
    expect(() => validateBackup(v1)).not.toThrow();
  });

  it('non-JSON / struktur salah ditolak dengan pesan Indonesia', () => {
    expect(() => validateBackup(null)).toThrow('File backup kosong atau tidak valid.');
    expect(() => validateBackup({ app: 'Lain' })).toThrow('Format backup tidak dikenali.');
    const broken = JSON.parse(JSON.stringify(validBackup));
    broken.data.transactions[0].amount = -5;
    expect(() => validateBackup(broken)).toThrow(/tidak valid/);
    const badDate = JSON.parse(JSON.stringify(validBackup));
    badDate.data.transactions[0].date = '31-01-2026';
    expect(() => validateBackup(badDate)).toThrow(/Tanggal transaksi/);
    const orphan = JSON.parse(JSON.stringify(validBackup));
    orphan.data.entries[0].goalId = 'tidak-ada';
    expect(() => validateBackup(orphan)).toThrow(/setoran tanpa target/);
  });
});
