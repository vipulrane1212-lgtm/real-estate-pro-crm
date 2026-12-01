'use client';

import React from 'react';
import Link from 'next/link';
import {
  Briefcase,
  CalendarRange,
  Receipt,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { OwnerDashboardFinancials } from '@/lib/supabase/types';

interface OwnerFinancialBoxesProps {
  financials: OwnerDashboardFinancials | null;
  isLoading: boolean;
}

function formatINR(amount: number): string {
  const absFormatted = Math.round(Math.abs(amount || 0)).toLocaleString('en-IN');
  return amount < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function OwnerFinancialBoxes({ financials, isLoading }: OwnerFinancialBoxesProps) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <Card key={idx} className="p-5">
            <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-8 w-36 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-3 w-44 animate-pulse rounded bg-slate-100" />
          </Card>
        ))}
      </div>
    );
  }

  if (!financials) {
    return null;
  }

  const isLoss = financials.netProfitLoss < 0;
  const absNet = Math.abs(financials.netProfitLoss);
  const salaryAndIncentives =
    financials.payrollFixed + financials.payrollIncentives + financials.payrollBonus;
  const cycleLabel = `${formatShortDate(financials.cycleStartDate)} – ${formatShortDate(financials.cycleEndDate)}`;
  const basisLabel =
    financials.businessSource === 'paid_brokerage' ? 'Net Brokerage Received' : 'Closed Brokerage';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
          <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
          <span>Owner Executive Financial Summary</span>
        </div>
        <span className="text-[11px] text-slate-500">
          Cycle: <strong className="text-slate-700">{cycleLabel}</strong> &bull; Basis:{' '}
          <strong className="text-slate-700">{basisLabel}</strong>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Overall Business */}
        <Card className="relative overflow-hidden border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Overall Business
              </p>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatINR(financials.overallBusiness)}
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <Briefcase className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
            Total company business since CRM launch
          </div>
        </Card>

        {/* 2. Current Month Business (30th to 30th) */}
        <Card className="relative overflow-hidden border-amber-200/80 bg-gradient-to-br from-amber-50/40 via-white to-white p-5 shadow-2xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Current Month Business
              </p>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatINR(financials.currentCycleBusiness)}
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <CalendarRange className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-amber-100 pt-2.5 text-[11px] text-slate-600">
            <span>Cycle: {cycleLabel}</span>
            <Link href="/brokerage" className="font-semibold text-amber-700 hover:underline">
              Ledger →
            </Link>
          </div>
        </Card>

        {/* 3. Total Expenses (Rent + Office + Salary + Incentives) */}
        <Card className="relative overflow-hidden border-slate-200 bg-white p-5 shadow-2xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total Expenses
              </p>
              <div className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">
                {formatINR(financials.totalExpenses)}
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Receipt className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
            <span className="truncate" title="Office & Rent Expenses + Staff Salary & Incentives">
              Office/Rent: <strong className="text-slate-700">{formatINR(financials.officeExpenses)}</strong> &bull;
              Payroll: <strong className="text-slate-700">{formatINR(salaryAndIncentives)}</strong>
            </span>
            <Link href="/accounts" className="shrink-0 font-semibold text-slate-700 hover:underline">
              Details →
            </Link>
          </div>
        </Card>

        {/* 4. Net Profit / Loss */}
        <Card
          className={`relative overflow-hidden p-5 shadow-2xs ${
            isLoss
              ? 'border-rose-200 bg-gradient-to-br from-rose-50/70 via-white to-white'
              : 'border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <p
                  className={`text-[11px] font-bold uppercase tracking-wider ${
                    isLoss ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {isLoss ? 'Net Loss' : 'Net Profit'}
                </p>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isLoss
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {isLoss ? `${formatINR(absNet)} Loss` : 'Profit'}
                </span>
              </div>
              <div
                className={`mt-2 text-2xl font-extrabold tracking-tight ${
                  isLoss ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatINR(financials.netProfitLoss)}
              </div>
            </div>
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isLoss
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isLoss ? <TrendingDown className="h-5 w-5" /> : <TrendingUp className="h-5 w-5" />}
            </div>
          </div>
          <div
            className={`mt-3 border-t pt-2.5 text-[11px] ${
              isLoss ? 'border-rose-100 text-rose-700' : 'border-emerald-100 text-emerald-700'
            }`}
          >
            {isLoss
              ? `Expenses exceed business by ${formatINR(absNet)}`
              : `Remaining profit after all expenses & payroll`}
          </div>
        </Card>
      </div>
    </div>
  );
}
