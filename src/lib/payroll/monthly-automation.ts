import { query } from '@/lib/db';
import {
  CompanyMonthlyBusiness,
  CompensationTier,
  IncentiveMode,
  IncentiveScope,
  MonthlySalaryRecord,
  PayrollSettings,
  UserRole,
} from '@/lib/supabase/types';
import { calculateEmployeeCompensation } from './incentive-calculator';

export interface ISTDateInfo {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  monthYear: string; // 'YYYY-MM'
  daysInMonth: number;
  dateStr: string; // 'YYYY-MM-DD'
}

export function getISTDateInfo(referenceDate = new Date()): ISTDateInfo {
  // IST is UTC + 5h30m
  const istMs = referenceDate.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStr = String(month).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');

  return {
    year,
    month,
    day,
    monthYear: `${year}-${monthStr}`,
    daysInMonth,
    dateStr: `${year}-${monthStr}-${dayStr}`,
  };
}

export function getMonthBounds(monthYear: string): {
  monthYear: string;
  monthStart: string;
  monthEnd: string;
  daysInMonth: number;
} {
  const [yStr, mStr] = monthYear.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    monthYear,
    monthStart: `${yStr}-${mStr}-01`,
    monthEnd: `${yStr}-${mStr}-${String(daysInMonth).padStart(2, '0')}`,
    daysInMonth,
  };
}

export function getEffectiveClosingDay(monthYear: string, configuredClosingDay = 30): number {
  const { daysInMonth } = getMonthBounds(monthYear);
  return Math.min(Math.max(28, configuredClosingDay), daysInMonth);
}

export function getRecentMonthList(currentMonthYear: string, count = 6): string[] {
  const [yStr, mStr] = currentMonthYear.split('-');
  let year = parseInt(yStr, 10);
  let month = parseInt(mStr, 10);
  const months: string[] = [];

  for (let i = 0; i < count; i++) {
    months.push(`${year}-${String(month).padStart(2, '0')}`);
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  return months;
}

export async function getPayrollSettings(): Promise<PayrollSettings> {
  const rows = await query<PayrollSettings>(
    `SELECT * FROM public.payroll_settings ORDER BY created_at ASC LIMIT 1`
  );
  if (rows.length > 0) {
    const s = rows[0];
    return {
      ...s,
      closing_day: Number(s.closing_day || 30),
      reset_day: Number(s.reset_day || 1),
      management_default_fixed_salary: Number(s.management_default_fixed_salary ?? 20000),
      management_default_threshold: Number(s.management_default_threshold ?? 100000),
      management_default_block_size: Number(s.management_default_block_size ?? 100000),
      management_default_percentage: Number(s.management_default_percentage ?? 3),
      management_default_block_reward: Number(s.management_default_block_reward ?? 3000),
      field_default_fixed_salary: Number(s.field_default_fixed_salary ?? 12000),
      field_default_threshold: Number(s.field_default_threshold ?? 50000),
      field_fixed_incentive_percentage: Number(s.field_fixed_incentive_percentage ?? 10),
    };
  }

  return {
    id: 'default',
    business_source: 'closed_brokerage',
    closing_day: 30,
    reset_day: 1,
    management_default_fixed_salary: 20000,
    management_default_threshold: 100000,
    management_default_block_size: 100000,
    management_default_percentage: 3,
    management_default_block_reward: 3000,
    management_default_mode: 'completed_blocks',
    field_default_fixed_salary: 12000,
    field_default_threshold: 50000,
    field_fixed_incentive_percentage: 10,
    updated_at: new Date().toISOString(),
  };
}

export interface AggregatedMonthBusiness {
  monthYear: string;
  totalDealValue: number;
  totalCompanyBusiness: number;
  closedDealsCount: number;
  rentalsCount: number;
  byEmployeeBusiness: Record<string, number>;
}

/**
 * Aggregates real Agency Brokerage / Commission business for an exact YYYY-MM cycle.
 */
export async function aggregateMonthBusiness(
  monthYear: string,
  businessSource: 'closed_brokerage' | 'paid_brokerage',
  includeDemo: boolean
): Promise<AggregatedMonthBusiness> {
  const demoFilter = (alias: string) =>
    includeDemo ? '' : `AND (${alias}.is_demo IS FALSE OR ${alias}.is_demo IS NULL)`;

  const byEmployeeBusiness: Record<string, number> = {};
  let totalDealValue = 0;
  let totalCompanyBusiness = 0;
  let closedDealsCount = 0;
  let rentalsCount = 0;

  if (businessSource === 'paid_brokerage') {
    const paidRows = await query<{
      agent_id: string | null;
      paid_amt: string;
    }>(
      `SELECT
         b.agent_id,
         COALESCE(SUM(b.paid_brokerage), 0)::text AS paid_amt
       FROM public.brokerage b
       WHERE b.paid_brokerage > 0
         AND TO_CHAR(COALESCE(b.payment_date::timestamptz, b.updated_at, b.created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = $1
         ${demoFilter('b')}
       GROUP BY b.agent_id`,
      [monthYear]
    );

    for (const r of paidRows) {
      const amt = Math.round(Number(r.paid_amt) || 0);
      totalCompanyBusiness += amt;
      if (r.agent_id) {
        byEmployeeBusiness[r.agent_id] = (byEmployeeBusiness[r.agent_id] || 0) + amt;
      }
    }

    const dealMeta = await query<{ deal_val: string; cnt: string }>(
      `SELECT COALESCE(SUM(d.deal_value), 0)::text AS deal_val, COUNT(*)::text AS cnt
       FROM public.deals d
       WHERE d.status = 'closed_won'
         AND TO_CHAR(COALESCE(d.closed_date, d.deal_date, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date), 'YYYY-MM') = $1
         ${demoFilter('d')}`,
      [monthYear]
    );
    totalDealValue = Math.round(Number(dealMeta[0]?.deal_val || 0));
    closedDealsCount = parseInt(dealMeta[0]?.cnt || '0', 10);
  } else {
    // Default: Closed Deals commission + Active Rentals brokerage
    const dealRows = await query<{
      employee_id: string | null;
      deal_val: string;
      comm_amt: string;
      cnt: string;
    }>(
      `SELECT
         d.employee_id,
         COALESCE(SUM(d.deal_value), 0)::text AS deal_val,
         COALESCE(SUM(d.commission_amount), 0)::text AS comm_amt,
         COUNT(*)::text AS cnt
       FROM public.deals d
       WHERE d.status = 'closed_won'
         AND TO_CHAR(COALESCE(d.closed_date, d.deal_date, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date), 'YYYY-MM') = $1
         ${demoFilter('d')}
       GROUP BY d.employee_id`,
      [monthYear]
    );

    for (const r of dealRows) {
      const comm = Math.round(Number(r.comm_amt) || 0);
      const val = Math.round(Number(r.deal_val) || 0);
      const cnt = parseInt(r.cnt || '0', 10);
      totalDealValue += val;
      totalCompanyBusiness += comm;
      closedDealsCount += cnt;
      if (r.employee_id) {
        byEmployeeBusiness[r.employee_id] = (byEmployeeBusiness[r.employee_id] || 0) + comm;
      }
    }

    const rentalRows = await query<{
      agent_id: string | null;
      brok_amt: string;
      cnt: string;
    }>(
      `SELECT
         r.agent_id,
         COALESCE(SUM(r.brokerage_amount), 0)::text AS brok_amt,
         COUNT(*)::text AS cnt
       FROM public.rentals r
       WHERE r.status <> 'terminated'
         AND COALESCE(r.brokerage_amount, 0) > 0
         AND TO_CHAR(COALESCE(r.booking_date, r.agreement_start_date, (r.created_at AT TIME ZONE 'Asia/Kolkata')::date), 'YYYY-MM') = $1
         ${demoFilter('r')}
       GROUP BY r.agent_id`,
      [monthYear]
    );

    for (const r of rentalRows) {
      const brok = Math.round(Number(r.brok_amt) || 0);
      const cnt = parseInt(r.cnt || '0', 10);
      totalCompanyBusiness += brok;
      rentalsCount += cnt;
      if (r.agent_id) {
        byEmployeeBusiness[r.agent_id] = (byEmployeeBusiness[r.agent_id] || 0) + brok;
      }
    }
  }

  // Add Super Admin manual business adjustments
  const adjRows = await query<{
    employee_id: string | null;
    adjustment_type: 'company_only' | 'employee_and_company';
    amount: string;
  }>(
    `SELECT employee_id, adjustment_type, amount::text
     FROM public.business_adjustments ba
     WHERE ba.month_year = $1
       ${demoFilter('ba')}`,
    [monthYear]
  );

  for (const adj of adjRows) {
    const amt = Math.round(Number(adj.amount) || 0);
    totalCompanyBusiness += amt;
    if (adj.adjustment_type === 'employee_and_company' && adj.employee_id) {
      byEmployeeBusiness[adj.employee_id] = (byEmployeeBusiness[adj.employee_id] || 0) + amt;
    }
  }

  return {
    monthYear,
    totalDealValue: Math.max(0, totalDealValue),
    totalCompanyBusiness: Math.max(0, totalCompanyBusiness),
    closedDealsCount,
    rentalsCount,
    byEmployeeBusiness,
  };
}

interface PayrollEmployeeRow {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  designation: string;
  role: UserRole;
  is_active: boolean;
  joining_date: string;
  compensation_tier: CompensationTier;
  fixed_salary: string;
  incentive_scope: IncentiveScope;
  incentive_mode: IncentiveMode;
  incentive_threshold: string;
  incentive_block_size: string;
  incentive_percentage: string;
  incentive_block_reward: string | null;
  include_in_payroll: boolean;
}

async function fetchPayrollEmployees(onlyIncluded = true): Promise<PayrollEmployeeRow[]> {
  return query<PayrollEmployeeRow>(
    `SELECT
       e.id,
       e.user_id,
       p.full_name,
       u.email,
       e.designation,
       p.role,
       e.is_active,
       e.joining_date::text,
       e.compensation_tier,
       e.fixed_salary::text,
       e.incentive_scope,
       e.incentive_mode,
       e.incentive_threshold::text,
       e.incentive_block_size::text,
       e.incentive_percentage::text,
       e.incentive_block_reward::text,
       e.include_in_payroll
     FROM public.employees e
     JOIN public.profiles p ON e.user_id = p.id
     JOIN auth.users u ON e.user_id = u.id
     WHERE e.is_active = true
       ${onlyIncluded ? 'AND e.include_in_payroll = true' : ''}
     ORDER BY CASE WHEN e.compensation_tier = 'management' THEN 0 ELSE 1 END, p.full_name ASC`
  );
}

/**
 * Computes & returns live or finalized records for a target month WITHOUT overwriting
 * already-locked historical months unless explicitly persisting.
 */
export async function computeLiveMonthPayroll(
  monthYear: string,
  includeDemo: boolean,
  settings?: PayrollSettings
): Promise<{
  monthYear: string;
  agg: AggregatedMonthBusiness;
  records: MonthlySalaryRecord[];
}> {
  const activeSettings = settings || (await getPayrollSettings());
  const agg = await aggregateMonthBusiness(monthYear, activeSettings.business_source, includeDemo);
  const emps = await fetchPayrollEmployees(true);

  const existingSnapshots = await query<{
    employee_id: string;
    id: string;
    status: 'live' | 'finalized' | 'paid';
    bonus_adjustment: string;
    adjustment_note: string | null;
    paid_at: string | null;
    finalized_at: string | null;
  }>(
    `SELECT id, employee_id, status, bonus_adjustment::text, adjustment_note, paid_at, finalized_at
     FROM public.monthly_salary_records
     WHERE month_year = $1 AND is_demo = $2`,
    [monthYear, includeDemo]
  );

  const snapshotMap = new Map(existingSnapshots.map((s) => [s.employee_id, s]));

  const records: MonthlySalaryRecord[] = emps.map((emp) => {
    const existing = snapshotMap.get(emp.id);
    const indBiz = agg.byEmployeeBusiness[emp.id] || 0;
    const compBiz = agg.totalCompanyBusiness;
    const bonusAdj = existing ? Number(existing.bonus_adjustment || 0) : 0;

    const calc = calculateEmployeeCompensation(
      {
        compensationTier: emp.compensation_tier,
        fixedSalary: Number(emp.fixed_salary || 0),
        incentiveScope: emp.incentive_scope,
        incentiveMode: emp.incentive_mode,
        threshold: Number(emp.incentive_threshold || 0),
        blockSize: Number(emp.incentive_block_size || 0),
        percentage: Number(emp.incentive_percentage || 0),
        blockReward: emp.incentive_block_reward ? Number(emp.incentive_block_reward) : null,
      },
      indBiz,
      compBiz,
      bonusAdj
    );

    return {
      id: existing?.id,
      month_year: monthYear,
      employee_id: emp.id,
      employee_name: emp.full_name,
      employee_email: emp.email,
      designation: emp.designation,
      role: emp.role,
      compensation_tier: emp.compensation_tier,
      fixed_salary: calc.fixedSalary,
      individual_business: indBiz,
      company_business: compBiz,
      applicable_business: calc.applicableBusiness,
      applicable_threshold: calc.exemptThreshold,
      incentive_scope: emp.incentive_scope,
      incentive_mode: emp.incentive_mode,
      block_size_applied: calc.blockSizeApplied,
      completed_blocks: calc.completedBlocks,
      incentive_rate_applied: calc.incentiveRateApplied,
      incentive_amount: calc.incentiveAmount,
      bonus_adjustment: bonusAdj,
      adjustment_note: existing?.adjustment_note || null,
      final_total_amount: calc.finalTotalAmount,
      needed_for_next_milestone: calc.neededForNextMilestone,
      next_milestone_label: calc.nextMilestoneLabel,
      status: existing?.status || 'live',
      paid_at: existing?.paid_at || null,
      finalized_at: existing?.finalized_at || null,
      formula_summary: calc.formulaDescription,
    };
  });

  return { monthYear, agg, records };
}

/**
 * Locks a permanent monthly snapshot into company_monthly_business & monthly_salary_records.
 * Preserves any existing bonus_adjustment and 'paid' status if re-finalizing.
 */
export async function finalizeMonthSnapshot(
  monthYear: string,
  includeDemo: boolean,
  options: { forceRecalculate?: boolean } = {}
): Promise<void> {
  const { forceRecalculate = false } = options;

  // Check if already finalized (when not forcing recalculation, never rewrite past locked months!)
  const existingComp = await query<CompanyMonthlyBusiness>(
    `SELECT * FROM public.company_monthly_business WHERE month_year = $1 AND is_demo = $2 LIMIT 1`,
    [monthYear, includeDemo]
  );

  if (existingComp.length > 0 && existingComp[0].status === 'finalized' && !forceRecalculate) {
    return;
  }

  const settings = await getPayrollSettings();
  const { agg, records } = await computeLiveMonthPayroll(monthYear, includeDemo, settings);

  const totalPayrollFixed = records.reduce((sum, r) => sum + r.fixed_salary, 0);
  const totalPayrollIncentive = records.reduce((sum, r) => sum + r.incentive_amount, 0);
  const totalPayrollPayout = records.reduce((sum, r) => sum + r.final_total_amount, 0);

  await query(
    `INSERT INTO public.company_monthly_business (
       month_year, total_deal_value, total_company_business,
       closed_deals_count, rentals_count, total_payroll_fixed,
       total_payroll_incentive, total_payroll_payout,
       status, finalized_at, is_demo
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'finalized', now(), $9)
     ON CONFLICT (month_year, is_demo) DO UPDATE SET
       total_deal_value = EXCLUDED.total_deal_value,
       total_company_business = EXCLUDED.total_company_business,
       closed_deals_count = EXCLUDED.closed_deals_count,
       rentals_count = EXCLUDED.rentals_count,
       total_payroll_fixed = EXCLUDED.total_payroll_fixed,
       total_payroll_incentive = EXCLUDED.total_payroll_incentive,
       total_payroll_payout = EXCLUDED.total_payroll_payout,
       status = 'finalized',
       finalized_at = COALESCE(public.company_monthly_business.finalized_at, now()),
       updated_at = now()`,
    [
      monthYear,
      agg.totalDealValue,
      agg.totalCompanyBusiness,
      agg.closedDealsCount,
      agg.rentalsCount,
      totalPayrollFixed,
      totalPayrollIncentive,
      totalPayrollPayout,
      includeDemo,
    ]
  );

  for (const r of records) {
    const ruleSnapshot = {
      incentive_scope: r.incentive_scope,
      incentive_mode: r.incentive_mode,
      threshold: r.applicable_threshold,
      block_size: r.block_size_applied,
      rate: r.incentive_rate_applied,
      formula: r.formula_summary,
      business_source: settings.business_source,
    };

    await query(
      `INSERT INTO public.monthly_salary_records (
         month_year, employee_id, compensation_tier,
         fixed_salary, individual_business, company_business,
         applicable_business, applicable_threshold, block_size_applied,
         completed_blocks, incentive_rate_applied, incentive_mode_applied,
         incentive_amount, bonus_adjustment, adjustment_note,
         final_total_amount, rule_snapshot, status, finalized_at, is_demo
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'finalized', now(), $18
       )
       ON CONFLICT (month_year, employee_id, is_demo) DO UPDATE SET
         compensation_tier = EXCLUDED.compensation_tier,
         fixed_salary = EXCLUDED.fixed_salary,
         individual_business = EXCLUDED.individual_business,
         company_business = EXCLUDED.company_business,
         applicable_business = EXCLUDED.applicable_business,
         applicable_threshold = EXCLUDED.applicable_threshold,
         block_size_applied = EXCLUDED.block_size_applied,
         completed_blocks = EXCLUDED.completed_blocks,
         incentive_rate_applied = EXCLUDED.incentive_rate_applied,
         incentive_mode_applied = EXCLUDED.incentive_mode_applied,
         incentive_amount = EXCLUDED.incentive_amount,
         final_total_amount = EXCLUDED.fixed_salary + EXCLUDED.incentive_amount + public.monthly_salary_records.bonus_adjustment,
         rule_snapshot = EXCLUDED.rule_snapshot,
         status = CASE
           WHEN public.monthly_salary_records.status = 'paid' THEN 'paid'
           ELSE 'finalized'
         END,
         finalized_at = COALESCE(public.monthly_salary_records.finalized_at, now()),
         updated_at = now()`,
      [
        monthYear,
        r.employee_id,
        r.compensation_tier,
        r.fixed_salary,
        r.individual_business,
        r.company_business,
        r.applicable_business,
        r.applicable_threshold,
        r.block_size_applied,
        r.completed_blocks,
        r.incentive_rate_applied,
        r.incentive_mode,
        r.incentive_amount,
        r.bonus_adjustment,
        r.adjustment_note,
        r.final_total_amount,
        JSON.stringify(ruleSnapshot),
        includeDemo,
      ]
    );
  }
}

/**
 * Ensures automatic month-end closing (30th, or 28/29 for Feb) and 6-month archive backfill
 * without ever losing or deleting previous months' data.
 */
export async function ensureMonthlyRolloverAndClosing(includeDemo: boolean): Promise<{
  istToday: ISTDateInfo;
  effectiveClosingDay: number;
  isCurrentMonthFinalized: boolean;
}> {
  const istToday = getISTDateInfo();
  const settings = await getPayrollSettings();
  const effectiveClosingDay = getEffectiveClosingDay(istToday.monthYear, settings.closing_day);

  // Backfill last 6 past months if any aren't finalized yet (skip index 0 = current month)
  const last7Months = getRecentMonthList(istToday.monthYear, 7);
  const past6Months = last7Months.slice(1);

  for (const pastMonth of past6Months) {
    await finalizeMonthSnapshot(pastMonth, includeDemo, { forceRecalculate: false });
  }

  // Auto-finalize current month once today >= effective closing day (30th or Feb 28/29)
  let isCurrentMonthFinalized = false;
  if (istToday.day >= effectiveClosingDay) {
    await finalizeMonthSnapshot(istToday.monthYear, includeDemo, { forceRecalculate: true });
    isCurrentMonthFinalized = true;
  }

  return {
    istToday,
    effectiveClosingDay,
    isCurrentMonthFinalized,
  };
}
