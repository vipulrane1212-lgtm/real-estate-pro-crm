'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  IndianRupee,
  Clock,
  ArrowRight,
  Settings,
  TrendingUp,
  CheckCircle2,
  ShieldCheck,
  Award,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MonthlySalaryRecord } from '@/lib/supabase/types';
import { getCompensationTierLabel } from '@/lib/payroll/incentive-calculator';
import { useDemoData } from '@/modules/demo/demo-data-context';

interface PayrollSummaryResponse {
  monthYear: string;
  todayDate: string;
  dayOfMonth: number;
  effectiveClosingDay: number;
  daysRemainingToClosing: number;
  isCurrentMonthFinalized: boolean;
  businessSource: string;
  companySummary: {
    totalCompanyBusiness: number | null;
    totalDealValue: number | null;
    closedDealsCount: number | null;
    rentalsCount: number | null;
    totalPayrollFixed: number;
    totalPayrollIncentive: number;
    totalPayrollPayout: number;
  };
  records: MonthlySalaryRecord[];
  canManageSettings: boolean;
  isSuperAdmin: boolean;
}

function formatINR(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

function formatMonthLabel(ym: string): string {
  if (!ym || !ym.includes('-')) return ym;
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, 1));
  return dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function SalaryIncentiveWidget() {
  const { showDemoData } = useDemoData();
  const [data, setData] = useState<PayrollSummaryResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch(`/api/payroll/summary?include_demo=${showDemoData}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to load salary widget:', err);
    } finally {
      setIsLoading(false);
    }
  }, [showDemoData]);

  useEffect(() => {
    loadSummary();
    const handler = () => loadSummary();
    window.addEventListener('diksha_demo_toggle', handler);
    return () => window.removeEventListener('diksha_demo_toggle', handler);
  }, [loadSummary]);

  if (isLoading) {
    return (
      <Card className="p-6">
        <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
        </div>
      </Card>
    );
  }

  if (!data || data.records.length === 0) {
    return null;
  }

  const monthLabel = formatMonthLabel(data.monthYear);
  const cycleText = data.isCurrentMonthFinalized
    ? `Closed (${data.effectiveClosingDay}th Locked)`
    : `${data.daysRemainingToClosing}d left until ${data.effectiveClosingDay}th Closing`;

  return (
    <Card className="overflow-hidden border-slate-200 p-0 shadow-xs">
      {/* Header Strip */}
      <div className="flex flex-col gap-3 border-b border-slate-200 bg-gradient-to-r from-[#0f172a] via-slate-900 to-slate-800 px-5 py-4 text-white sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
              <IndianRupee className="h-4 w-4" />
            </div>
            <h2 className="text-sm font-bold tracking-tight sm:text-base">
              {data.isSuperAdmin
                ? `Auto Salary & Incentive Ledger (${monthLabel})`
                : `My Salary & Live Incentive (${monthLabel})`}
            </h2>
            <span className="inline-flex items-center rounded-full border border-amber-400/50 bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
              <Clock className="mr-1 h-3 w-3" />
              {cycleText}
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Basis:{' '}
            <strong className="text-white">
              {data.businessSource === 'paid_brokerage'
                ? 'Net Brokerage Received'
                : 'Closed Deals & Rentals Brokerage'}
            </strong>{' '}
            &bull; Auto ₹0 reset on 1st of every month &bull; 6+ Months History preserved
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.companySummary.totalCompanyBusiness !== null && (
            <div className="rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs">
              <span className="text-slate-400">Company Business: </span>
              <span className="font-bold text-amber-300">
                {formatINR(data.companySummary.totalCompanyBusiness)}
              </span>
            </div>
          )}

          <Link
            href="/salary-incentives"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
          >
            <span>6 Months History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          {data.canManageSettings && (
            <Link
              href="/settings?tab=payroll"
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Rules</span>
            </Link>
          )}
        </div>
      </div>

      {/* Summary Bar (Super Admin only sees totals across team; self user sees own card) */}
      {data.isSuperAdmin && (
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2.5">
            <span className="text-xs font-medium text-slate-500">Total Fixed Salaries</span>
            <span className="text-sm font-bold text-slate-900">
              {formatINR(data.companySummary.totalPayrollFixed)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-emerald-700">Live Incentives Earned</span>
            <span className="text-sm font-bold text-emerald-700">
              {formatINR(data.companySummary.totalPayrollIncentive)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-amber-800">Month-End Total Payout</span>
            <span className="text-sm font-extrabold text-amber-900">
              {formatINR(data.companySummary.totalPayrollPayout)}
            </span>
          </div>
        </div>
      )}

      {/* Mobile View (< md) */}
      <div className="divide-y divide-slate-100 md:hidden">
        {data.records.map((rec) => (
          <div key={rec.employee_id} className="space-y-3 p-4 bg-white">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-slate-900">{rec.employee_name}</div>
                <div className="text-[11px] text-slate-500">
                  {rec.designation} •{' '}
                  <span className="font-semibold text-amber-700 uppercase">
                    {getCompensationTierLabel(rec.compensation_tier)}
                  </span>
                </div>
              </div>
              <Badge
                variant={rec.status === 'paid' ? 'success' : rec.status === 'finalized' ? 'gold' : 'default'}
                className="text-[10px]"
              >
                {rec.status === 'paid' ? 'Paid' : rec.status === 'finalized' ? 'Finalized' : 'Live Cycle'}
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-center">
              <div>
                <span className="block text-[10px] text-slate-500">Fixed Salary</span>
                <strong className="text-xs text-slate-900">{formatINR(rec.fixed_salary)}</strong>
              </div>
              <div>
                <span className="block text-[10px] text-emerald-700">Incentive</span>
                <strong className="text-xs text-emerald-700">{formatINR(rec.incentive_amount)}</strong>
              </div>
              <div>
                <span className="block text-[10px] text-amber-800">Final Total</span>
                <strong className="text-xs font-extrabold text-slate-900">
                  {formatINR(rec.final_total_amount)}
                </strong>
              </div>
            </div>

            <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
              <span>
                Business: <strong>{formatINR(rec.applicable_business)}</strong> (Exempt{' '}
                {formatINR(rec.applicable_threshold)})
              </span>
            </div>
            {rec.next_milestone_label && (
              <div className="rounded-md bg-amber-50/70 border border-amber-200/70 px-2.5 py-1.5 text-[11px] text-amber-900">
                {rec.next_milestone_label}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Desktop View (>= md) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3">Employee & Rule</th>
              <th className="px-4 py-3 text-right">Fixed Salary</th>
              <th className="px-4 py-3">Business & Next Block Progress</th>
              <th className="px-4 py-3 text-right">Current Incentive</th>
              <th className="px-5 py-3 text-right">Final Payout Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {data.records.map((rec) => {
              const scopeLabel =
                rec.incentive_scope === 'company'
                  ? 'Company Net Brokerage'
                  : data.businessSource === 'paid_brokerage'
                  ? 'Own Net Received'
                  : 'Own Closed Business';
              const isBlocks = rec.incentive_mode === 'completed_blocks';

              return (
                <tr key={rec.employee_id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{rec.employee_name}</span>
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rec.compensation_tier === 'management'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : rec.compensation_tier === 'only_incentive'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {getCompensationTierLabel(rec.compensation_tier)}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {rec.formula_summary} ({scopeLabel})
                    </div>
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    {rec.fixed_salary === 0 ? (
                      <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        ₹0 (Only Incentive)
                      </span>
                    ) : (
                      <div>
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-1 font-bold text-slate-800">
                          {formatINR(rec.fixed_salary)}
                        </span>
                        {(rec.attendance_deduction_amount || 0) > 0 && (
                          <div className="mt-1 text-[10px] font-semibold text-rose-600">
                            -{formatINR(rec.attendance_deduction_amount || 0)} ({rec.attendance_deducted_days}d cut: L:{rec.late_marks_count || 0} E:{rec.early_leave_marks_count || 0})
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3.5 min-w-[230px]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-900">
                        {formatINR(rec.applicable_business)}
                      </span>
                      <span className="text-slate-500">
                        {isBlocks ? `${rec.completed_blocks} block(s) won` : `Exempt ${formatINR(rec.applicable_threshold)}`}
                      </span>
                    </div>
                    {rec.next_milestone_label && (
                      <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
                        <TrendingUp className="h-3 w-3 shrink-0" />
                        <span>{rec.next_milestone_label}</span>
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-bold ${
                        rec.incentive_amount > 0
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-50 text-slate-500 border border-slate-200'
                      }`}
                    >
                      {rec.incentive_amount > 0 && <Award className="h-3 w-3" />}
                      {formatINR(rec.incentive_amount)}
                    </span>
                  </td>

                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="text-sm font-extrabold text-slate-900">
                      {formatINR(rec.final_total_amount)}
                    </div>
                    <div className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-slate-500">
                      {rec.status === 'paid' ? (
                        <span className="inline-flex items-center gap-0.5 text-emerald-600 font-semibold">
                          <CheckCircle2 className="h-3 w-3" /> Paid
                        </span>
                      ) : rec.status === 'finalized' ? (
                        <span className="inline-flex items-center gap-0.5 text-amber-700 font-semibold">
                          <ShieldCheck className="h-3 w-3" /> Finalized ({data.effectiveClosingDay}th)
                        </span>
                      ) : (
                        <span>Projected Month-End</span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
