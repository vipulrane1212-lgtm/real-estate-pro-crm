'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  Calendar,
  TrendingUp,
  History,
  Settings,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  RefreshCw,
  Award,
  Download,
  Lock,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/modal';
import {
  BusinessAdjustment,
  CompanyMonthlyBusiness,
  MonthlySalaryRecord,
} from '@/lib/supabase/types';
import { getCompensationTierLabel } from '@/lib/payroll/incentive-calculator';
import { useDemoData } from '@/modules/demo/demo-data-context';

function formatINR(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `₹${Math.round(Number(val) || 0).toLocaleString('en-IN')}`;
}

function formatMonthTitle(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatPaidDate(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export function SalaryHistoryView() {
  const { showDemoData } = useDemoData();
  const [activeTab, setActiveTab] = useState<'live' | 'history' | 'adjustments'>('live');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Live Summary State
  const [liveData, setLiveData] = useState<{
    monthYear: string;
    effectiveClosingDay: number;
    daysRemainingToClosing: number;
    isCurrentMonthFinalized: boolean;
    businessSource?: 'closed_brokerage' | 'paid_brokerage';
    companySummary: {
      totalCompanyBusiness: number | null;
      closedDealsCount: number | null;
      rentalsCount: number | null;
      totalPayrollFixed: number;
      totalPayrollIncentive: number;
      totalPayrollPayout: number;
    };
    records: MonthlySalaryRecord[];
    isSuperAdmin: boolean;
  } | null>(null);

  // 6+ Months History State
  const [monthsRange, setMonthsRange] = useState<number>(6);
  const [historyMonths, setHistoryMonths] = useState<CompanyMonthlyBusiness[]>([]);
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState<string>('');
  const [historyRecords, setHistoryRecords] = useState<MonthlySalaryRecord[]>([]);
  const [selfUsesCompanyScope, setSelfUsesCompanyScope] = useState(false);

  // Manual Business Ledger Entries (Super Admin only)
  const [businessEntries, setBusinessEntries] = useState<BusinessAdjustment[]>([]);
  const [entryForm, setEntryForm] = useState({
    title: '',
    amount: '',
    employeeId: '',
    adjustmentType: 'employee_and_company' as 'employee_and_company' | 'company_only',
    notes: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Bonus / Deduction Modal State
  const [bonusModalRecord, setBonusModalRecord] = useState<MonthlySalaryRecord | null>(null);
  const [bonusAmount, setBonusAmount] = useState('');
  const [bonusNote, setBonusNote] = useState('');

  const loadAll = useCallback(
    async (monthOverride?: string) => {
      try {
        setIsRefreshing(true);
        const histMonthQuery = monthOverride
          ? `&month=${encodeURIComponent(monthOverride)}`
          : selectedHistoryMonth
          ? `&month=${encodeURIComponent(selectedHistoryMonth)}`
          : '';

        const [sumRes, histRes] = await Promise.all([
          fetch(`/api/payroll/summary?include_demo=${showDemoData}`),
          fetch(`/api/payroll/history?months=${monthsRange}${histMonthQuery}&include_demo=${showDemoData}`),
        ]);

        let superFlag = false;
        if (sumRes.ok) {
          const sumJson = await sumRes.json();
          setLiveData(sumJson);
          superFlag = Boolean(sumJson.isSuperAdmin);
        }

        if (histRes.ok) {
          const histJson = await histRes.json();
          setHistoryMonths(histJson.months || []);
          setSelectedHistoryMonth(histJson.selectedMonth || '');
          setHistoryRecords(histJson.records || []);
          setSelfUsesCompanyScope(Boolean(histJson.selfUsesCompanyScope));
        }

        if (superFlag) {
          const entRes = await fetch(`/api/payroll/business-entries?include_demo=${showDemoData}`);
          if (entRes.ok) {
            const entJson = await entRes.json();
            setBusinessEntries(entJson.entries || []);
          }
        }
      } catch (err) {
        console.error('Failed loading salary & history:', err);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [monthsRange, selectedHistoryMonth, showDemoData]
  );

  useEffect(() => {
    loadAll();
    const handler = () => loadAll();
    window.addEventListener('diksha_demo_toggle', handler);
    return () => window.removeEventListener('diksha_demo_toggle', handler);
  }, [monthsRange, showDemoData]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectHistoryMonth = async (monthYear: string) => {
    setSelectedHistoryMonth(monthYear);
    await loadAll(monthYear);
  };

  const handleFinalizeMonth = async (targetMonth: string) => {
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/payroll/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'finalize',
          monthYear: targetMonth,
          includeDemo: showDemoData,
        }),
      });
      if (res.ok) {
        await loadAll(targetMonth);
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to finalize month');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMarkPaid = async (monthYear: string, employeeId: string) => {
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/payroll/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_paid',
          monthYear,
          employeeId,
          includeDemo: showDemoData,
        }),
      });
      if (res.ok) {
        await loadAll(selectedHistoryMonth || monthYear);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveBonus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bonusModalRecord) return;
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/payroll/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'adjust',
          monthYear: bonusModalRecord.month_year,
          employeeId: bonusModalRecord.employee_id,
          bonusAdjustment: Number(bonusAmount || 0),
          adjustmentNote: bonusNote,
          includeDemo: showDemoData,
        }),
      });
      if (res.ok) {
        setBonusModalRecord(null);
        await loadAll(bonusModalRecord.month_year);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddBusinessEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/payroll/business-entries?include_demo=${showDemoData}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthYear: liveData?.monthYear,
          title: entryForm.title,
          amount: Number(entryForm.amount),
          employeeId: entryForm.employeeId || null,
          adjustmentType: entryForm.adjustmentType,
          notes: entryForm.notes,
        }),
      });
      if (res.ok) {
        setEntryForm({
          title: '',
          amount: '',
          employeeId: '',
          adjustmentType: 'employee_and_company',
          notes: '',
        });
        await loadAll();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to record business entry');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBusinessEntry = async (id: string) => {
    const res = await fetch(`/api/payroll/business-entries?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await loadAll();
    }
  };

  const exportHistoryCsv = (records: MonthlySalaryRecord[], ym: string) => {
    const headers = [
      'Month',
      'Employee',
      'Designation',
      'Fixed Salary (INR)',
      'Applicable Business (INR)',
      'Threshold (INR)',
      'Incentive Earned (INR)',
      'Bonus/Adj (INR)',
      'Final Payout (INR)',
      'Status',
    ];
    const rows = records.map((r) =>
      [
        ym,
        `"${r.employee_name || ''}"`,
        `"${r.designation || ''}"`,
        r.fixed_salary,
        r.applicable_business,
        r.applicable_threshold,
        r.incentive_amount,
        r.bonus_adjustment,
        r.final_total_amount,
        r.status,
      ].join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Diksha-CRM-Payroll-${ym}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isSuperAdmin = Boolean(liveData?.isSuperAdmin);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              {isSuperAdmin ? 'Salary, Incentives & 6-Month Archive' : 'My Salary & 6-Month Payslips'}
            </h1>
            <Badge variant="gold" className="text-[10px]">
              Auto 30th Closing / 1st Reset
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {isSuperAdmin
              ? 'Automatic monthly calculations on the 30th, ₹0 reset on the 1st, and permanent multi-month business & payout archive.'
              : 'Your private Fixed Salary, live threshold progress, earned incentive counter, and personal 6-month payout archive.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadAll()}
            disabled={isRefreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {isSuperAdmin && (
            <>
              <Button
                variant="secondary"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => handleFinalizeMonth(liveData?.monthYear || '')}
              >
                <Lock className="h-3.5 w-3.5" />
                Snapshot Current Month
              </Button>
              <Link href="/settings?tab=payroll">
                <Button variant="primary" size="sm">
                  <Settings className="h-3.5 w-3.5" />
                  Owner Rules
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Top KPI Cards */}
      {liveData && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current Cycle ({formatMonthTitle(liveData.monthYear)})
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl font-bold text-slate-900">
                {liveData.isCurrentMonthFinalized ? 'Finalized' : `${liveData.daysRemainingToClosing} Days Left`}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Closes automatically on day {liveData.effectiveClosingDay}; resets 1st
            </p>
          </Card>

          {(isSuperAdmin || liveData.companySummary.totalCompanyBusiness !== null) && (
            <Card className="p-4 border-amber-200/80 bg-amber-50/30">
              <div className="flex items-center justify-between gap-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Company Brokerage Business
                </div>
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  {liveData.businessSource === 'paid_brokerage' ? 'Net Paid' : 'Closed'}
                </span>
              </div>
              <div className="mt-2 text-2xl font-extrabold text-slate-900">
                {formatINR(liveData.companySummary.totalCompanyBusiness)}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                {liveData.companySummary.closedDealsCount || 0} deals &bull;{' '}
                {liveData.companySummary.rentalsCount || 0} rentals
              </p>
            </Card>
          )}

          <Card className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {isSuperAdmin ? 'Total Fixed Payroll' : 'My Fixed Salary Base'}
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              {formatINR(liveData.companySummary.totalPayrollFixed)}
            </div>
            <p className="mt-1 text-xs text-slate-500">Monthly fixed component</p>
          </Card>

          <Card className="p-4 border-emerald-200/80 bg-emerald-50/30">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {isSuperAdmin ? 'Total Live Incentives' : 'My Live Incentive'}
            </div>
            <div className="mt-2 text-2xl font-extrabold text-emerald-700">
              {formatINR(liveData.companySummary.totalPayrollIncentive)}
            </div>
            <p className="mt-1 text-xs text-emerald-700/80">
              Total Payable: <strong>{formatINR(liveData.companySummary.totalPayrollPayout)}</strong>
            </p>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-slate-200 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('live')}
          className={`shrink-0 whitespace-nowrap pb-3 text-sm font-semibold border-b-2 -mb-px cursor-pointer transition-colors ${
            activeTab === 'live'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Live Monthly Calculation
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`shrink-0 whitespace-nowrap pb-3 text-sm font-semibold border-b-2 -mb-px cursor-pointer transition-colors flex items-center gap-1.5 ${
            activeTab === 'history'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="h-4 w-4" />
          6+ Months History ({historyMonths.length})
        </button>
        {isSuperAdmin && (
          <button
            onClick={() => setActiveTab('adjustments')}
            className={`shrink-0 whitespace-nowrap pb-3 text-sm font-semibold border-b-2 -mb-px cursor-pointer transition-colors ${
              activeTab === 'adjustments'
                ? 'border-amber-500 text-amber-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Off-CRM Business Credits ({businessEntries.length})
          </button>
        )}
      </div>

      {/* TAB 1: Live Cycle */}
      {activeTab === 'live' && (
        <Card className="overflow-hidden p-0">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Calculating live salaries and incentives...
            </div>
          ) : !liveData || liveData.records.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No payroll records"
                description="Employees added to payroll will appear here with automatic live incentive tracking."
                icon={IndianRupee}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Fixed Salary</th>
                    <th className="px-4 py-3 text-right">Business Achieved</th>
                    <th className="px-4 py-3">Threshold & Block Rule</th>
                    <th className="px-4 py-3 text-right">Incentive Earned</th>
                    <th className="px-4 py-3 text-right">Bonus/Adj</th>
                    <th className="px-5 py-3 text-right">Final Total</th>
                    {isSuperAdmin && <th className="px-4 py-3 text-right">Admin Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {liveData.records.map((rec) => (
                    <tr key={rec.employee_id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-slate-900">{rec.employee_name}</span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {getCompensationTierLabel(rec.compensation_tier)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500">{rec.designation}</div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-slate-800">
                        {rec.fixed_salary === 0 ? (
                          <span className="text-emerald-700 font-semibold">₹0 (Only Incentive)</span>
                        ) : (
                          <div>
                            <div>{formatINR(rec.fixed_salary)}</div>
                            {(rec.attendance_deduction_amount || 0) > 0 ? (
                              <div className="text-[10px] font-semibold text-rose-600">
                                -{formatINR(rec.attendance_deduction_amount || 0)} ({rec.attendance_deducted_days}d cut)
                              </div>
                            ) : ((rec.late_marks_count || 0) > 0 || (rec.early_leave_marks_count || 0) > 0) ? (
                              <div className="text-[10px] font-normal text-slate-400">
                                Late: {rec.late_marks_count || 0}/5 • Early: {rec.early_leave_marks_count || 0}/5
                              </div>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="font-bold text-slate-900">
                          {formatINR(rec.applicable_business)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {rec.incentive_scope === 'company'
                            ? 'Company Total'
                            : liveData.businessSource === 'paid_brokerage'
                            ? 'Own Net Received'
                            : 'Own Closed'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-xs">
                        <div className="text-[11px] text-slate-700 font-medium">
                          {rec.formula_summary}
                        </div>
                        {rec.next_milestone_label && (
                          <div className="mt-0.5 text-[11px] text-amber-700 flex items-center gap-1">
                            <TrendingUp className="h-3 w-3 shrink-0" />
                            <span>{rec.next_milestone_label}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-emerald-700">
                        {formatINR(rec.incentive_amount)}
                      </td>
                      <td className="px-4 py-3.5 text-right text-slate-600">
                        {formatINR(rec.bonus_adjustment)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="text-sm font-extrabold text-slate-900">
                          {formatINR(rec.final_total_amount)}
                        </span>
                        <div className="text-[10px] text-slate-500 capitalize">
                          {rec.status === 'paid' && rec.paid_at
                            ? `Paid on ${formatPaidDate(rec.paid_at)}`
                            : rec.status}
                        </div>
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setBonusModalRecord(rec);
                                setBonusAmount(String(rec.bonus_adjustment || 0));
                                setBonusNote(rec.adjustment_note || '');
                              }}
                            >
                              Adjust
                            </Button>
                            {rec.status !== 'paid' && (
                              <Button
                                variant="gold"
                                size="sm"
                                onClick={() => handleMarkPaid(rec.month_year, rec.employee_id)}
                              >
                                Mark Paid
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 2: 6+ Months History Explorer */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {historyMonths.map((hm) => {
                const isSelected = hm.month_year === selectedHistoryMonth;
                return (
                  <button
                    key={hm.month_year}
                    onClick={() => handleSelectHistoryMonth(hm.month_year)}
                    className={`rounded-xl border px-4 py-2.5 text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-slate-900 bg-[#0f172a] text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Calendar className="h-3.5 w-3.5 text-amber-400" />
                      {formatMonthTitle(hm.month_year)}
                    </div>
                    {(isSuperAdmin || selfUsesCompanyScope) && (
                      <div
                        className={`mt-1 text-[11px] ${
                          isSelected ? 'text-amber-300' : 'text-slate-500'
                        }`}
                      >
                        Business: {formatINR(hm.total_company_business)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={monthsRange}
                onChange={(e) => setMonthsRange(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value={6}>Last 6 Months</option>
                <option value={12}>Last 12 Months</option>
                <option value={24}>Last 24 Months</option>
              </select>
              {isSuperAdmin && historyRecords.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => exportHistoryCsv(historyRecords, selectedHistoryMonth)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </Button>
              )}
            </div>
          </div>

          <Card className="overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Month Archive: {formatMonthTitle(selectedHistoryMonth)}
                </h3>
                <p className="text-xs text-slate-500">
                  Saved immutable salary, incentive & business snapshot (never overwritten by future rate edits)
                </p>
              </div>
              {isSuperAdmin && selectedHistoryMonth && (
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={isSubmitting}
                  onClick={() => handleFinalizeMonth(selectedHistoryMonth)}
                >
                  Recalculate Month
                </Button>
              )}
            </div>

            {historyRecords.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No saved records for this month"
                  description="Historical monthly calculations appear automatically once deals close or month ends."
                  icon={Clock}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/70 font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Employee</th>
                      <th className="px-4 py-3 text-right">Fixed Salary</th>
                      <th className="px-4 py-3 text-right">Business</th>
                      <th className="px-4 py-3 text-right">Exempt Threshold</th>
                      <th className="px-4 py-3 text-right">Incentive</th>
                      <th className="px-4 py-3 text-right">Bonus/Adj</th>
                      <th className="px-5 py-3 text-right">Final Amount</th>
                      <th className="px-4 py-3">Status</th>
                      {isSuperAdmin && <th className="px-4 py-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {historyRecords.map((rec) => (
                      <tr key={rec.employee_id + rec.month_year} className="hover:bg-slate-50/60">
                        <td className="px-5 py-3.5">
                          <div className="font-bold text-sm text-slate-900">{rec.employee_name}</div>
                          <div className="text-[11px] text-slate-500">{rec.designation}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                          {formatINR(rec.fixed_salary)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-700">
                          {formatINR(rec.applicable_business)}
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-500">
                          {formatINR(rec.applicable_threshold)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-bold text-emerald-700">
                          <span className="inline-flex items-center gap-1">
                            {rec.incentive_amount > 0 && <Award className="h-3 w-3" />}
                            {formatINR(rec.incentive_amount)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-slate-600">
                          {formatINR(rec.bonus_adjustment)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-extrabold text-sm text-slate-900">
                          {formatINR(rec.final_total_amount)}
                        </td>
                        <td className="px-4 py-3.5">
                          {rec.status === 'paid' ? (
                            <div className="flex flex-col items-start gap-0.5">
                              <Badge variant="success" className="gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Paid
                              </Badge>
                              {rec.paid_at && (
                                <span className="text-[10px] font-medium text-emerald-700">
                                  {formatPaidDate(rec.paid_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Badge variant="gold">Finalized</Badge>
                          )}
                        </td>
                        {isSuperAdmin && (
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setBonusModalRecord(rec);
                                  setBonusAmount(String(rec.bonus_adjustment || 0));
                                  setBonusNote(rec.adjustment_note || '');
                                }}
                              >
                                Adjust
                              </Button>
                              {rec.status !== 'paid' && (
                                <Button
                                  variant="gold"
                                  size="sm"
                                  onClick={() => handleMarkPaid(rec.month_year, rec.employee_id)}
                                >
                                  Mark Paid
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: Off-CRM Business Entries (Super Admin Only) */}
      {activeTab === 'adjustments' && isSuperAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="p-5">
            <h3 className="text-sm font-bold text-slate-900">Record Off-CRM Brokerage Business</h3>
            <p className="mt-1 text-xs text-slate-500">
              Credit offline/direct business into current cycle calculations alongside closed deals.
            </p>
            <form onSubmit={handleAddBusinessEntry} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Title *</label>
                <input
                  type="text"
                  required
                  value={entryForm.title}
                  onChange={(e) => setEntryForm({ ...entryForm, title: e.target.value })}
                  placeholder="Direct Consultancy Brokerage"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Amount (INR) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={entryForm.amount}
                  onChange={(e) => setEntryForm({ ...entryForm, amount: e.target.value })}
                  placeholder="60000"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Credit Type</label>
                <select
                  value={entryForm.adjustmentType}
                  onChange={(e) =>
                    setEntryForm({
                      ...entryForm,
                      adjustmentType: e.target.value as 'employee_and_company' | 'company_only',
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="employee_and_company">Employee + Company Total</option>
                  <option value="company_only">Company Business Only</option>
                </select>
              </div>
              {entryForm.adjustmentType === 'employee_and_company' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">Employee</label>
                  <select
                    value={entryForm.employeeId}
                    onChange={(e) => setEntryForm({ ...entryForm, employeeId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Select employee...</option>
                    {liveData?.records.map((r) => (
                      <option key={r.employee_id} value={r.employee_id}>
                        {r.employee_name} ({r.designation})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700">Notes</label>
                <input
                  type="text"
                  value={entryForm.notes}
                  onChange={(e) => setEntryForm({ ...entryForm, notes: e.target.value })}
                  placeholder="Optional reference..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting} className="w-full">
                <Plus className="h-3.5 w-3.5" />
                Add Business Entry
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-2 overflow-hidden p-0">
            <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
              <h3 className="text-sm font-bold text-slate-900">
                Current Month Manual Entries ({formatMonthTitle(liveData?.monthYear || '')})
              </h3>
            </div>
            {businessEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No manual off-CRM business entries logged this month.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {businessEntries.map((ent) => (
                  <div key={ent.id} className="flex items-center justify-between px-5 py-3.5">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{ent.title}</div>
                      <div className="text-xs text-slate-500">
                        {ent.adjustment_type === 'company_only'
                          ? 'Company Only'
                          : `Credited to: ${ent.employee_name || 'Employee'}`}
                        {ent.notes ? ` • ${ent.notes}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-sm text-emerald-700">
                        {formatINR(ent.amount)}
                      </span>
                      <button
                        onClick={() => handleDeleteBusinessEntry(ent.id)}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete entry"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: Bonus / Deduction Adjustment */}
      <Modal
        isOpen={Boolean(bonusModalRecord)}
        onClose={() => setBonusModalRecord(null)}
        title={`Salary Bonus / Adjustment: ${bonusModalRecord?.employee_name || ''}`}
        description={`Month cycle: ${bonusModalRecord?.month_year || ''}`}
      >
        <form onSubmit={handleSaveBonus} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Adjustment Amount (positive for bonus, negative for deduction)
            </label>
            <input
              type="number"
              required
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Reason / Remark</label>
            <input
              type="text"
              value={bonusNote}
              onChange={(e) => setBonusNote(e.target.value)}
              placeholder="e.g. Special performance bonus"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setBonusModalRecord(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" size="sm" isLoading={isSubmitting}>
              Save Adjustment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
