'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  IndianRupee,
  Save,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Sliders,
  Info,
  X,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  CompensationTier,
  IncentiveMode,
  IncentiveScope,
  PayrollSettings,
} from '@/lib/supabase/types';
import { resolveTierPresetValues } from '@/lib/payroll/incentive-calculator';

interface EditableEmployeeComp {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  role: string;
  designation: string;
  is_active: boolean;
  compensation_tier: CompensationTier;
  fixed_salary: number;
  incentive_scope: IncentiveScope;
  incentive_mode: IncentiveMode;
  incentive_threshold: number;
  incentive_block_size: number;
  incentive_percentage: number;
  incentive_block_reward: number | null;
  is_incentive_percentage_locked: boolean;
  include_in_payroll: boolean;
  enable_attendance_deduction: boolean;
}

export function SalaryIncentiveSettings() {
  const [settings, setSettings] = useState<PayrollSettings | null>(null);
  const [employees, setEmployees] = useState<EditableEmployeeComp[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showGlobalInfo, setShowGlobalInfo] = useState(false);
  const [showTableInfo, setShowTableInfo] = useState(false);
  const [showTemplateDefaults, setShowTemplateDefaults] = useState(false);

  const loadConfig = useCallback(async () => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/payroll/settings');
      if (res.ok) {
        const json = await res.json();
        setSettings(json.settings || null);
        setEmployees(json.employees || []);
      } else {
        const err = await res.json();
        setErrorMsg(err.error || 'Access restricted to Owner');
      }
    } catch {
      setErrorMsg('Failed to load payroll controls');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const updateEmpField = <K extends keyof EditableEmployeeComp>(
    id: string,
    field: K,
    value: EditableEmployeeComp[K]
  ) => {
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id !== id) return emp;
        const next = { ...emp, [field]: value };
        // Clear explicit flat reward override when threshold block size or percentage changes so ₹ scales dynamically
        if (field === 'incentive_block_size' || field === 'incentive_percentage') {
          next.incentive_block_reward = null;
        }
        return next;
      })
    );
  };

  const applyPresetToEmployee = (id: string, tier: CompensationTier) => {
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id !== id) return emp;
        if (tier === 'custom') {
          return { ...emp, compensation_tier: 'custom', include_in_payroll: true };
        }
        const preset = resolveTierPresetValues(tier, settings);
        return {
          ...emp,
          compensation_tier: preset.compensationTier,
          fixed_salary: preset.fixedSalary,
          incentive_scope: preset.incentiveScope,
          incentive_mode: preset.incentiveMode,
          incentive_threshold: preset.incentiveThreshold,
          incentive_block_size: preset.incentiveBlockSize,
          incentive_percentage: preset.incentivePercentage,
          incentive_block_reward: preset.incentiveBlockReward,
          include_in_payroll: true,
        };
      })
    );
  };

  const handleSaveAll = async () => {
    if (!settings) return;
    setIsSaving(true);
    setSavedNotice('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/payroll/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings,
          employeeUpdates: employees.map((e) => ({
            employee_id: e.id,
            compensation_tier: e.compensation_tier,
            fixed_salary: e.fixed_salary,
            incentive_scope: e.incentive_scope,
            incentive_mode: e.incentive_mode,
            incentive_threshold: e.incentive_threshold,
            incentive_block_size: e.incentive_block_size,
            incentive_percentage: e.incentive_percentage,
            incentive_block_reward: e.incentive_block_reward,
            is_incentive_percentage_locked: e.is_incentive_percentage_locked,
            include_in_payroll: e.include_in_payroll,
            enable_attendance_deduction: e.enable_attendance_deduction,
          })),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Save failed');
      }
      setSavedNotice('All Salary, Threshold & Incentive Rules saved and audit logged.');
      await loadConfig();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed saving payroll configuration');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading Owner salary & threshold controls...
      </div>
    );
  }

  if (errorMsg && !settings) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        {errorMsg}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">
              Owner Salary &amp; Incentive Threshold Controls
            </h2>
            <Badge variant="gold" className="text-[10px]">
              Owner Only
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Configure each employee&apos;s Fixed Salary, Exempt Threshold, Milestone Block Size, and Incentive Percentage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadConfig}>
            <RefreshCw className="h-3.5 w-3.5" />
            Reload
          </Button>
          <Button variant="gold" size="sm" isLoading={isSaving} onClick={handleSaveAll}>
            <Save className="h-4 w-4" />
            Save All Rules
          </Button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {savedNotice}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Global Cycle & Business Rules */}
      {settings && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Sliders className="h-4 w-4 text-amber-600" />
              <span>Global Payroll Engine Policy</span>
              <button
                type="button"
                onClick={() => setShowGlobalInfo((prev) => !prev)}
                aria-label="Explain Global Payroll Engine Policy"
                title="Click for Global Payroll Policy Information"
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  showGlobalInfo
                    ? 'border-amber-500 bg-amber-100 text-amber-900'
                    : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-amber-50 hover:border-amber-400'
                }`}
              >
                <span aria-hidden="true">ℹ️</span>
                <Info className="h-3 w-3 text-amber-700" />
                <span>Info</span>
              </button>
            </div>
          </div>

          {showGlobalInfo && (
            <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-slate-800 shadow-xs space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-amber-950 flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>How Global Payroll Engine Policy Works</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGlobalInfo(false)}
                  className="rounded p-0.5 text-slate-500 hover:bg-amber-200/60 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-white p-3 border border-amber-200/80">
                  <p className="font-bold text-slate-900">1. What Counts as &ldquo;Business&rdquo;</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    • <strong>Collected / Paid Net Brokerage Receipts (Default):</strong> Credits employee &amp; company business only after net brokerage payments are actually received and recorded in <strong>Sale Property Brokerage</strong>, plus any Owner manual entries.<br />
                    • <strong>Closed Brokerage &amp; Rental Commission:</strong> Counts gross brokerage immediately upon closing a deal or activating a rental.
                  </p>
                </div>
                <div className="rounded-lg bg-white p-3 border border-amber-200/80">
                  <p className="font-bold text-slate-900">2. Monthly Closing Day (Feb auto 28/29)</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                    • On the selected closing day (default <strong>30th</strong>; automatically <strong>28th or 29th</strong> in February), final Fixed Salary + Earned Incentive are locked and saved into <strong>6+ Months History</strong>.<br />
                    • On the <strong>1st of the next month</strong>, every employee&apos;s current business &amp; incentive counter resets automatically to <strong>₹0</strong> while old months stay permanently archived.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                What Counts as &ldquo;Business&rdquo;
              </label>
              <select
                value={settings.business_source}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    business_source: e.target.value as 'closed_brokerage' | 'paid_brokerage',
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value="paid_brokerage">Collected / Paid Net Brokerage Receipts Only (Default)</option>
                <option value="closed_brokerage">Closed Brokerage &amp; Rental Commission</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Monthly Closing Day (Feb auto 28/29)
              </label>
              <select
                value={settings.closing_day}
                onChange={(e) =>
                  setSettings({ ...settings, closing_day: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
              >
                <option value={28}>28th of Month</option>
                <option value={29}>29th of Month</option>
                <option value={30}>30th of Month (Owner Default)</option>
                <option value={31}>Last Calendar Day</option>
              </select>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  1st of Month Counter Reset
                </div>
                <button
                  type="button"
                  onClick={() => setShowTemplateDefaults((prev) => !prev)}
                  className="text-[11px] font-bold text-amber-800 underline hover:text-amber-950 cursor-pointer"
                >
                  {showTemplateDefaults ? 'Hide Preset Defaults' : 'Edit Preset Defaults'}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-amber-800">
                Active: On the 1st, incentive &amp; business reset to ₹0 automatically while 6+ months archive stays untouched.
              </p>
            </div>
          </div>

          {/* Office Timing & Automatic Attendance Deduction Policy */}
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Office Timing &amp; Per-Employee Attendance Deduction Policy (IST)
                </h4>
                <p className="text-[11px] text-slate-500">
                  Default: 10:00 AM – 7:00 PM &bull; 15m Grace (10:16 AM = Late Mark) &bull; &lt; 7:00 PM = Early Leaving &bull; Applies only to employees with <strong>Late/Early Deduct</strong> checked below.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEmployees((prev) =>
                      prev.map((e) => ({ ...e, enable_attendance_deduction: true }))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Opt-In All
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEmployees((prev) =>
                      prev.map((e) => ({ ...e, enable_attendance_deduction: false }))
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="text-[10px] font-semibold text-slate-600 block">Office Start (Hr:Min)</label>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.office_start_hour ?? 10}
                    onChange={(e) =>
                      setSettings({ ...settings, office_start_hour: Number(e.target.value) })
                    }
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                  <span>:</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={settings.office_start_minute ?? 0}
                    onChange={(e) =>
                      setSettings({ ...settings, office_start_minute: Number(e.target.value) })
                    }
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-600 block">Grace Minutes</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={settings.late_grace_minutes ?? 15}
                  onChange={(e) =>
                    setSettings({ ...settings, late_grace_minutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-600 block">Office End (24h Hr:Min)</label>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    value={settings.office_end_hour ?? 19}
                    onChange={(e) =>
                      setSettings({ ...settings, office_end_hour: Number(e.target.value) })
                    }
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                  <span>:</span>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={settings.office_end_minute ?? 0}
                    onChange={(e) =>
                      setSettings({ ...settings, office_end_minute: Number(e.target.value) })
                    }
                    className="w-14 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-600 block">Late Marks / 1 Day Cut</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settings.late_marks_per_day ?? 5}
                  onChange={(e) =>
                    setSettings({ ...settings, late_marks_per_day: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="text-[10px] font-semibold text-slate-600 block">Early Marks / 1 Day Cut</label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={settings.early_marks_per_day ?? 5}
                  onChange={(e) =>
                    setSettings({ ...settings, early_marks_per_day: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          {showTemplateDefaults && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900">
                    Customize Default Preset Templates (Owner Control)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Edit the default Salary, Target &amp; % used whenever you assign a structure preset to staff.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="text-[11px] font-bold text-amber-800">1. Management (Company)</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-500 block">Salary ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={settings.management_default_fixed_salary}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            management_default_fixed_salary: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Target ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={10000}
                        value={settings.management_default_threshold}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            management_default_threshold: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Rate %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={settings.management_default_percentage}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            management_default_percentage: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-800">2A. Field Exec — Option A</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-500 block">Salary ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={settings.field_default_fixed_salary}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_default_fixed_salary: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Target ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={settings.field_default_threshold}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_default_threshold: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Rate %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={settings.field_fixed_incentive_percentage}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_fixed_incentive_percentage: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-800">2B. Field Exec — Option B</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-500 block">Salary ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={settings.field_option_b_fixed_salary}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_option_b_fixed_salary: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Target ₹</label>
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={settings.field_option_b_threshold}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_option_b_threshold: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Rate %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={settings.field_option_b_percentage}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            field_option_b_percentage: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="text-[11px] font-bold text-emerald-800">3. Only Incentive (₹0 Salary)</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-500 block">Target</label>
                      <div className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-500">
                        ₹0 (No limit)
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-500 block">Rate %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={settings.only_incentive_percentage}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            only_incentive_percentage: Number(e.target.value),
                          })
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Per-Employee Compensation & Threshold Table */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
                <IndianRupee className="h-4 w-4 text-amber-600" />
                <span>Per-Employee Salary, Threshold &amp; Block Controls</span>
                <button
                  type="button"
                  onClick={() => setShowTableInfo((prev) => !prev)}
                  aria-label="Explain Per-Employee Salary and Block Controls"
                  title="Click for Column Guide & Examples"
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                    showTableInfo
                      ? 'border-amber-500 bg-amber-100 text-amber-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-amber-50 hover:border-amber-400'
                  }`}
                >
                  <span aria-hidden="true">ℹ️</span>
                  <Info className="h-3 w-3 text-amber-700" />
                  <span>Info &amp; Examples</span>
                </button>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Completed Blocks mode pays ONLY per full completed block (e.g. 3% per full ₹1L or ₹2L after exemption).
              </p>
            </div>
          </div>

          {showTableInfo && (
            <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50/80 p-4 text-xs text-slate-800 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-amber-950 flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-amber-700 shrink-0" />
                  <span>Complete Column &amp; Formula Guide</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTableInfo(false)}
                  className="rounded p-0.5 text-slate-500 hover:bg-amber-200/60 hover:text-slate-900 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 text-[11px]">
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Staff Member &amp; Active:</strong> Staff profile + checkbox to include/exclude them in monthly auto-payroll.
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Preset &amp; Fixed (₹):</strong> Choose <em>Management</em> (₹20k), <em>Field Staff</em> (₹10k–₹15k), or <em>Custom</em>, and edit exact base monthly salary.
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Scope:</strong> <em>Company Total</em> uses all agency brokerage combined; <em>Own</em> uses only deals/rentals closed by that person.
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Mode:</strong> <em>Blocks (Step)</em> pays only for each <strong>100% completed</strong> block (no partial payout); <em>% Threshold</em> (Continuous) pays % on every ₹ above Exempt.
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Exempt (₹) &amp; Block (₹):</strong> Target free zone with ₹0 incentive (e.g. ₹1,00,000 or ₹50,000), plus milestone step size (e.g. ₹1,00,000 or ₹2,00,000).
                </div>
                <div className="rounded-lg bg-white p-2.5 border border-amber-200/70">
                  <strong>Rate (%) &amp; Formula Preview:</strong> Commission % applied after Exempt threshold and instant live preview of payout math.
                </div>
              </div>

              <div className="rounded-lg border border-amber-200 bg-white overflow-hidden">
                <div className="bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-amber-300">
                  Live Configuration Examples
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-1.5">Staff Member</th>
                        <th className="px-2 py-1.5">Fixed (₹)</th>
                        <th className="px-2 py-1.5">Scope</th>
                        <th className="px-2 py-1.5">Mode</th>
                        <th className="px-2 py-1.5">Exempt (₹)</th>
                        <th className="px-2 py-1.5">Block (₹)</th>
                        <th className="px-2 py-1.5">Rate (%)</th>
                        <th className="px-3 py-1.5">Formula Preview &amp; Example</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">1. Priyanka (Management)</div>
                          <div className="text-[10px] text-slate-500">Overall Company Business</div>
                        </td>
                        <td className="px-2 py-2 font-semibold">₹20,000</td>
                        <td className="px-2 py-2">Company</td>
                        <td className="px-2 py-2">% Threshold</td>
                        <td className="px-2 py-2">₹2,00,000</td>
                        <td className="px-2 py-2 text-slate-400">Continuous</td>
                        <td className="px-2 py-2 font-bold">2%</td>
                        <td className="px-3 py-2 text-slate-700">
                          <strong>First ₹2,00,000 → ₹0; then fixed 2% on excess Company Net Brokerage.</strong>
                          <span className="block text-[10px] text-amber-800">
                            Ex: At ₹5,00,000 company brokerage = 2% of ₹3,00,000 excess = ₹6,000 incentive (₹26,000 total).
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">2A. Field Exec — Option A</div>
                          <div className="text-[10px] text-slate-500">Fixed + Incentive</div>
                        </td>
                        <td className="px-2 py-2 font-semibold">₹10,000</td>
                        <td className="px-2 py-2">Own</td>
                        <td className="px-2 py-2">% Threshold</td>
                        <td className="px-2 py-2">₹50,000</td>
                        <td className="px-2 py-2 text-slate-400">Continuous</td>
                        <td className="px-2 py-2 font-bold">10%</td>
                        <td className="px-3 py-2 text-slate-700">
                          <strong>First ₹50,000 → ₹0; then 10% on additional business.</strong>
                          <span className="block text-[10px] text-emerald-700">
                            Ex: At ₹1,50,000 own brokerage = 10% of ₹1,00,000 excess = ₹10,000 incentive (₹20,000 total).
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">2B. Field Exec — Option B</div>
                          <div className="text-[10px] text-slate-500">Fixed + Incentive</div>
                        </td>
                        <td className="px-2 py-2 font-semibold">₹15,000</td>
                        <td className="px-2 py-2">Own</td>
                        <td className="px-2 py-2">% Threshold</td>
                        <td className="px-2 py-2">₹1,00,000</td>
                        <td className="px-2 py-2 text-slate-400">Continuous</td>
                        <td className="px-2 py-2 font-bold">10%</td>
                        <td className="px-3 py-2 text-slate-700">
                          <strong>First ₹1,00,000 → ₹0; then 10% on additional business.</strong>
                          <span className="block text-[10px] text-emerald-700">
                            Ex: At ₹2,50,000 own brokerage = 10% of ₹1,50,000 excess = ₹15,000 incentive (₹30,000 total).
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">3. Only Incentive Basis</div>
                          <div className="text-[10px] text-slate-500">Zero Fixed Salary</div>
                        </td>
                        <td className="px-2 py-2 font-semibold">₹0</td>
                        <td className="px-2 py-2">Own</td>
                        <td className="px-2 py-2">% Threshold</td>
                        <td className="px-2 py-2">₹0</td>
                        <td className="px-2 py-2 text-slate-400">Continuous</td>
                        <td className="px-2 py-2 font-bold">25%</td>
                        <td className="px-3 py-2 text-slate-700">
                          <strong>No minimum target — flat 25% on all own Net Brokerage received.</strong>
                          <span className="block text-[10px] text-emerald-700">
                            Ex: At ₹1,00,000 own net brokerage = ₹25,000 incentive (₹25,000 total).
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 font-semibold uppercase tracking-wider text-slate-500 text-[10px]">
              <tr>
                <th className="px-3 py-2.5">Staff Member</th>
                <th className="px-2 py-2.5 text-center">Active</th>
                <th className="px-2 py-2.5 text-center" title="Apply late check-in / early check-out salary deduction for this employee">
                  Late/Early Deduct
                </th>
                <th className="px-2 py-2.5">Preset</th>
                <th className="px-2 py-2.5">Fixed (₹)</th>
                <th className="px-2 py-2.5">Scope</th>
                <th className="px-2 py-2.5">Mode</th>
                <th className="px-2 py-2.5">Exempt (₹)</th>
                <th className="px-2 py-2.5">Block (₹)</th>
                <th className="px-2 py-2.5">Rate (%)</th>
                <th className="px-3 py-2.5">Formula Preview</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {employees.map((emp) => {
                const blockRewardPreview =
                  emp.incentive_block_reward && emp.incentive_block_reward > 0
                    ? emp.incentive_block_reward
                    : Math.round((emp.incentive_block_size * emp.incentive_percentage) / 100);

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/50">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{emp.full_name}</div>
                      <div className="text-[10px] text-slate-500">{emp.designation}</div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={emp.include_in_payroll}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'include_in_payroll', e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(emp.enable_attendance_deduction)}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'enable_attendance_deduction', e.target.checked)
                        }
                        title={
                          emp.enable_attendance_deduction
                            ? 'Late/Early attendance deduction enabled for this employee'
                            : 'Exempt from Late/Early attendance deduction'
                        }
                        className="h-4 w-4 rounded border-slate-300 text-amber-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <select
                        value={emp.compensation_tier}
                        onChange={(e) =>
                          applyPresetToEmployee(emp.id, e.target.value as CompensationTier)
                        }
                        className="w-36 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="management">1. Management (₹20k / 2%)</option>
                        <option value="field_option_a">2A. Field Opt A (₹10k / 10%)</option>
                        <option value="field_option_b">2B. Field Opt B (₹15k / 10%)</option>
                        <option value="only_incentive">3. Only Incentive (₹0 / 25%)</option>
                        {emp.compensation_tier === 'field_staff' && (
                          <option value="field_staff">Field Staff (Legacy)</option>
                        )}
                        <option value="custom">Custom Rule</option>
                      </select>
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={emp.fixed_salary}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'fixed_salary', Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      <select
                        value={emp.incentive_scope}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'incentive_scope', e.target.value as IncentiveScope)
                        }
                        className="w-24 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="company">Company</option>
                        <option value="individual">Own</option>
                      </select>
                    </td>
                    <td className="px-2 py-2.5">
                      <select
                        value={emp.incentive_mode}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'incentive_mode', e.target.value as IncentiveMode)
                        }
                        className="w-28 rounded-md border border-slate-300 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="completed_blocks">Blocks (Step)</option>
                        <option value="percentage_above_threshold">% Threshold</option>
                      </select>
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        min={0}
                        step={5000}
                        value={emp.incentive_threshold}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'incentive_threshold', Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="px-2 py-2.5">
                      {emp.incentive_mode === 'completed_blocks' ? (
                        <input
                          type="number"
                          min={1000}
                          step={10000}
                          value={emp.incentive_block_size || 100000}
                          onChange={(e) =>
                            updateEmpField(emp.id, 'incentive_block_size', Number(e.target.value))
                          }
                          className="w-20 rounded-md border border-amber-300 bg-amber-50/40 px-1.5 py-1 text-xs font-semibold"
                        />
                      ) : (
                        <span className="text-[11px] text-slate-400">Continuous</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={emp.incentive_percentage}
                        onChange={(e) =>
                          updateEmpField(emp.id, 'incentive_percentage', Number(e.target.value))
                        }
                        className="w-14 rounded-md border border-slate-300 px-1.5 py-1 text-xs font-semibold"
                      />
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-slate-600 min-w-[155px]">
                      {!emp.include_in_payroll ? (
                        <span className="text-slate-400">Excluded from payroll</span>
                      ) : emp.incentive_mode === 'completed_blocks' ? (
                        <span>
                          First ₹{emp.incentive_threshold.toLocaleString('en-IN')} → ₹0; then{' '}
                          <strong>
                            {emp.incentive_percentage}% (₹{blockRewardPreview.toLocaleString('en-IN')})
                          </strong>{' '}
                          per complete ₹{(emp.incentive_block_size || 100000).toLocaleString('en-IN')} block
                        </span>
                      ) : emp.incentive_threshold === 0 ? (
                        <span>
                          No min target — flat <strong>{emp.incentive_percentage}%</strong> on all business
                        </span>
                      ) : (
                        <span>
                          First ₹{emp.incentive_threshold.toLocaleString('en-IN')} → ₹0; then{' '}
                          <strong>{emp.incentive_percentage}%</strong> on excess
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
