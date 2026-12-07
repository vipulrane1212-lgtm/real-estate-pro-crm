import { query } from '@/lib/db';
import {
  CompanyMonthlyBusiness,
  CompensationTier,
  IncentiveMode,
  IncentiveScope,
  MonthlySalaryRecord,
  OwnerDashboardFinancials,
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

let payrollSchemaChecked = false;

async function ensurePayrollStructuresMigrated(): Promise<void> {
  if (payrollSchemaChecked) return;
  try {
    const colCheck = await query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'payroll_settings'
         AND column_name = 'field_option_b_fixed_salary'
       LIMIT 1`
    );

    if (colCheck.length === 0) {
      await query(`
        ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS chk_employees_comp_tier;
        ALTER TABLE public.employees ADD CONSTRAINT chk_employees_comp_tier
          CHECK (compensation_tier IN ('management', 'field_staff', 'field_option_a', 'field_option_b', 'only_incentive', 'custom'));

        ALTER TABLE public.employees
          ALTER COLUMN compensation_tier SET DEFAULT 'field_option_a',
          ALTER COLUMN fixed_salary SET DEFAULT 10000,
          ALTER COLUMN incentive_threshold SET DEFAULT 50000,
          ALTER COLUMN incentive_block_size SET DEFAULT 0,
          ALTER COLUMN incentive_percentage SET DEFAULT 10.00;

        ALTER TABLE public.payroll_settings
          ADD COLUMN IF NOT EXISTS field_option_b_fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 15000,
          ADD COLUMN IF NOT EXISTS field_option_b_threshold NUMERIC(14, 2) NOT NULL DEFAULT 100000,
          ADD COLUMN IF NOT EXISTS field_option_b_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
          ADD COLUMN IF NOT EXISTS only_incentive_percentage NUMERIC(5, 2) NOT NULL DEFAULT 25.00;

        ALTER TABLE public.payroll_settings
          ALTER COLUMN business_source SET DEFAULT 'paid_brokerage',
          ALTER COLUMN management_default_fixed_salary SET DEFAULT 20000,
          ALTER COLUMN management_default_threshold SET DEFAULT 200000,
          ALTER COLUMN management_default_block_size SET DEFAULT 0,
          ALTER COLUMN management_default_percentage SET DEFAULT 2.00,
          ALTER COLUMN management_default_block_reward SET DEFAULT 0,
          ALTER COLUMN management_default_mode SET DEFAULT 'percentage_above_threshold',
          ALTER COLUMN field_default_fixed_salary SET DEFAULT 10000,
          ALTER COLUMN field_default_threshold SET DEFAULT 50000,
          ALTER COLUMN field_fixed_incentive_percentage SET DEFAULT 10.00;

        UPDATE public.payroll_settings
        SET
          business_source = 'paid_brokerage',
          management_default_fixed_salary = 20000,
          management_default_threshold = 200000,
          management_default_block_size = 0,
          management_default_percentage = 2.00,
          management_default_block_reward = 0,
          management_default_mode = 'percentage_above_threshold',
          field_default_fixed_salary = 10000,
          field_default_threshold = 50000,
          field_fixed_incentive_percentage = 10.00,
          field_option_b_fixed_salary = 15000,
          field_option_b_threshold = 100000,
          field_option_b_percentage = 10.00,
          only_incentive_percentage = 25.00,
          updated_at = now();

        UPDATE public.employees e
        SET
          compensation_tier = 'management',
          fixed_salary = 20000,
          incentive_scope = 'company',
          incentive_mode = 'percentage_above_threshold',
          incentive_threshold = 200000,
          incentive_block_size = 0,
          incentive_percentage = 2.00,
          incentive_block_reward = NULL,
          updated_at = now()
        FROM auth.users u
        WHERE e.user_id = u.id
          AND (u.email = 'priyanka@diksharealestate.com' OR e.compensation_tier = 'management');
      `);
    }
    const attColCheck = await query<{ column_name: string }>(
      `SELECT column_name
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name = 'payroll_settings'
         AND column_name = 'enable_attendance_deduction'
       LIMIT 1`
    );

    if (attColCheck.length === 0) {
      await query(`
        ALTER TABLE public.attendance
          ADD COLUMN IF NOT EXISTS is_early_leave BOOLEAN NOT NULL DEFAULT false;

        ALTER TABLE public.payroll_settings
          ADD COLUMN IF NOT EXISTS enable_attendance_deduction BOOLEAN NOT NULL DEFAULT true,
          ADD COLUMN IF NOT EXISTS office_start_hour INTEGER NOT NULL DEFAULT 10,
          ADD COLUMN IF NOT EXISTS office_start_minute INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS late_grace_minutes INTEGER NOT NULL DEFAULT 15,
          ADD COLUMN IF NOT EXISTS office_end_hour INTEGER NOT NULL DEFAULT 19,
          ADD COLUMN IF NOT EXISTS office_end_minute INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS late_marks_per_day INTEGER NOT NULL DEFAULT 5,
          ADD COLUMN IF NOT EXISTS early_marks_per_day INTEGER NOT NULL DEFAULT 5;

        ALTER TABLE public.monthly_salary_records
          ADD COLUMN IF NOT EXISTS late_marks_count INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS early_leave_marks_count INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS attendance_deducted_days INTEGER NOT NULL DEFAULT 0,
          ADD COLUMN IF NOT EXISTS attendance_deduction_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;
      `);
    }

    payrollSchemaChecked = true;
  } catch (err) {
    console.warn('Auto payroll schema upgrade check skipped:', err);
  }
}

export async function getPayrollSettings(): Promise<PayrollSettings> {
  await ensurePayrollStructuresMigrated();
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
      management_default_threshold: Number(s.management_default_threshold ?? 200000),
      management_default_block_size: Number(s.management_default_block_size ?? 0),
      management_default_percentage: Number(s.management_default_percentage ?? 2),
      management_default_block_reward: Number(s.management_default_block_reward ?? 0),
      field_default_fixed_salary: Number(s.field_default_fixed_salary ?? 10000),
      field_default_threshold: Number(s.field_default_threshold ?? 50000),
      field_fixed_incentive_percentage: Number(s.field_fixed_incentive_percentage ?? 10),
      field_option_b_fixed_salary: Number(s.field_option_b_fixed_salary ?? 15000),
      field_option_b_threshold: Number(s.field_option_b_threshold ?? 100000),
      field_option_b_percentage: Number(s.field_option_b_percentage ?? 10),
      only_incentive_percentage: Number(s.only_incentive_percentage ?? 25),
      enable_attendance_deduction: s.enable_attendance_deduction !== false,
      office_start_hour: Number(s.office_start_hour ?? 10),
      office_start_minute: Number(s.office_start_minute ?? 0),
      late_grace_minutes: Number(s.late_grace_minutes ?? 15),
      office_end_hour: Number(s.office_end_hour ?? 19),
      office_end_minute: Number(s.office_end_minute ?? 0),
      late_marks_per_day: Number(s.late_marks_per_day ?? 5),
      early_marks_per_day: Number(s.early_marks_per_day ?? 5),
    };
  }

  return {
    id: 'default',
    business_source: 'paid_brokerage',
    closing_day: 30,
    reset_day: 1,
    management_default_fixed_salary: 20000,
    management_default_threshold: 200000,
    management_default_block_size: 0,
    management_default_percentage: 2,
    management_default_block_reward: 0,
    management_default_mode: 'percentage_above_threshold',
    field_default_fixed_salary: 10000,
    field_default_threshold: 50000,
    field_fixed_incentive_percentage: 10,
    field_option_b_fixed_salary: 15000,
    field_option_b_threshold: 100000,
    field_option_b_percentage: 10,
    only_incentive_percentage: 25,
    enable_attendance_deduction: true,
    office_start_hour: 10,
    office_start_minute: 0,
    late_grace_minutes: 15,
    office_end_hour: 19,
    office_end_minute: 0,
    late_marks_per_day: 5,
    early_marks_per_day: 5,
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
      deal_cnt: string;
      rental_cnt: string;
      deal_val: string;
    }>(
      `SELECT
         b.agent_id,
         COALESCE(SUM(b.paid_brokerage), 0)::text AS paid_amt,
         COUNT(*) FILTER (WHERE b.deal_id IS NOT NULL)::text AS deal_cnt,
         COUNT(*) FILTER (WHERE b.rental_id IS NOT NULL)::text AS rental_cnt,
         COALESCE(SUM(CASE WHEN b.deal_id IS NOT NULL THEN COALESCE(d.deal_value, 0) ELSE 0 END), 0)::text AS deal_val
       FROM public.brokerage b
       LEFT JOIN public.deals d ON b.deal_id = d.id
       WHERE b.paid_brokerage > 0
         AND COALESCE(
           TO_CHAR(b.payment_date, 'YYYY-MM'),
           TO_CHAR((COALESCE(b.updated_at, b.created_at) AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM')
         ) = $1
         ${demoFilter('b')}
       GROUP BY b.agent_id`,
      [monthYear]
    );

    for (const r of paidRows) {
      const amt = Math.round(Number(r.paid_amt) || 0);
      totalCompanyBusiness += amt;
      closedDealsCount += parseInt(r.deal_cnt || '0', 10);
      rentalsCount += parseInt(r.rental_cnt || '0', 10);
      totalDealValue += Math.round(Number(r.deal_val || 0));
      if (r.agent_id) {
        byEmployeeBusiness[r.agent_id] = (byEmployeeBusiness[r.agent_id] || 0) + amt;
      }
    }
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
  is_incentive_percentage_locked?: boolean;
  include_in_payroll: boolean;
  enable_attendance_deduction: boolean;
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
       e.include_in_payroll,
       COALESCE(e.enable_attendance_deduction, false) AS enable_attendance_deduction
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
  const { daysInMonth } = getMonthBounds(monthYear);

  const attDemoFilter = includeDemo ? '' : 'AND (a.is_demo IS FALSE OR a.is_demo IS NULL)';
  const attendanceRows = await query<{
    employee_id: string;
    late_cnt: string;
    early_cnt: string;
  }>(
    `SELECT
       a.employee_id,
       COUNT(*) FILTER (WHERE a.is_late = true OR a.status = 'late')::text AS late_cnt,
       COUNT(*) FILTER (WHERE a.is_early_leave = true)::text AS early_cnt
     FROM public.attendance a
     WHERE TO_CHAR(a.date, 'YYYY-MM') = $1
       ${attDemoFilter}
     GROUP BY a.employee_id`,
    [monthYear]
  );
  const attMap = new Map(
    attendanceRows.map((a) => [
      a.employee_id,
      {
        lateMarksCount: parseInt(a.late_cnt || '0', 10),
        earlyLeaveMarksCount: parseInt(a.early_cnt || '0', 10),
      },
    ])
  );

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
    const empAtt = attMap.get(emp.id) || { lateMarksCount: 0, earlyLeaveMarksCount: 0 };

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
      bonusAdj,
      {
        lateMarksCount: empAtt.lateMarksCount,
        earlyLeaveMarksCount: empAtt.earlyLeaveMarksCount,
        daysInMonth,
        enableDeduction: Boolean(emp.enable_attendance_deduction),
        lateMarksPerDay: activeSettings.late_marks_per_day ?? 5,
        earlyMarksPerDay: activeSettings.early_marks_per_day ?? 5,
      }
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
      late_marks_count: calc.lateMarksCount,
      early_leave_marks_count: calc.earlyLeaveMarksCount,
      attendance_deducted_days: calc.attendanceDeductedDays,
      attendance_deduction_amount: calc.attendanceDeductionAmount,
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

  const totalPayrollFixed = records.reduce(
    (sum, r) => sum + Math.max(0, r.fixed_salary - (r.attendance_deduction_amount || 0)),
    0
  );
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
         final_total_amount, rule_snapshot, status, finalized_at, is_demo,
         late_marks_count, early_leave_marks_count, attendance_deducted_days, attendance_deduction_amount
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, 'finalized', now(), $18,
         $19, $20, $21, $22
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
         late_marks_count = EXCLUDED.late_marks_count,
         early_leave_marks_count = EXCLUDED.early_leave_marks_count,
         attendance_deducted_days = EXCLUDED.attendance_deducted_days,
         attendance_deduction_amount = EXCLUDED.attendance_deduction_amount,
         final_total_amount = GREATEST(0, EXCLUDED.fixed_salary - EXCLUDED.attendance_deduction_amount) + EXCLUDED.incentive_amount + public.monthly_salary_records.bonus_adjustment,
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
        r.late_marks_count || 0,
        r.early_leave_marks_count || 0,
        r.attendance_deducted_days || 0,
        r.attendance_deduction_amount || 0,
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

function shiftMonthYear(year: number, month: number, delta: number): string {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Returns the active 30th-to-30th (or closing_day-to-closing_day) financial cycle window in IST.
 * E.g. on Dec 1..30 with closing_day=30 -> 2026-11-30 to 2026-12-30.
 * On Dec 31 with closing_day=30 -> 2026-12-30 to 2027-01-30.
 */
export function getCurrentClosingCycleWindow(
  closingDay = 30,
  referenceDate = new Date()
): {
  cycleStartDate: string;
  cycleEndDate: string;
  cycleMonthYear: string;
} {
  const ist = getISTDateInfo(referenceDate);
  const currDay = getEffectiveClosingDay(ist.monthYear, closingDay);

  if (ist.day <= currDay) {
    const prevMonthYear = shiftMonthYear(ist.year, ist.month, -1);
    const prevDay = getEffectiveClosingDay(prevMonthYear, closingDay);
    return {
      cycleStartDate: `${prevMonthYear}-${String(prevDay).padStart(2, '0')}`,
      cycleEndDate: `${ist.monthYear}-${String(currDay).padStart(2, '0')}`,
      cycleMonthYear: ist.monthYear,
    };
  }

  const nextMonthYear = shiftMonthYear(ist.year, ist.month, 1);
  const nextDay = getEffectiveClosingDay(nextMonthYear, closingDay);
  return {
    cycleStartDate: `${ist.monthYear}-${String(currDay).padStart(2, '0')}`,
    cycleEndDate: `${nextMonthYear}-${String(nextDay).padStart(2, '0')}`,
    cycleMonthYear: nextMonthYear,
  };
}

/**
 * Computes Owner-only financial metrics:
 * 1. Overall Business (all-time since CRM launch)
 * 2. Current Month Business (30th to 30th cycle)
 * 3. Total Expenses (current cycle office expenses + salary + incentives + bonus/adj)
 * 4. Net Profit / Loss (currentCycleBusiness - totalExpenses)
 */
export async function computeOwnerDashboardFinancials(
  includeDemo: boolean
): Promise<OwnerDashboardFinancials> {
  const settings = await getPayrollSettings();
  const { cycleStartDate, cycleEndDate, cycleMonthYear } = getCurrentClosingCycleWindow(
    settings.closing_day
  );
  const demoFilter = (alias: string) =>
    includeDemo ? '' : `AND (${alias}.is_demo IS FALSE OR ${alias}.is_demo IS NULL)`;
  const demoWhere = (alias: string) =>
    includeDemo ? '' : `WHERE (${alias}.is_demo IS FALSE OR ${alias}.is_demo IS NULL)`;

  const isPaidSource = settings.business_source === 'paid_brokerage';

  const overallBizPromise = isPaidSource
    ? query<{ total: string }>(
        `SELECT (
           COALESCE((SELECT SUM(b.paid_brokerage) FROM public.brokerage b WHERE b.paid_brokerage > 0 ${demoFilter('b')}), 0)
           + COALESCE((SELECT SUM(ba.amount) FROM public.business_adjustments ba ${demoWhere('ba')}), 0)
         )::text AS total`
      )
    : query<{ total: string }>(
        `SELECT (
           COALESCE((SELECT SUM(d.commission_amount) FROM public.deals d WHERE d.status = 'closed_won' ${demoFilter('d')}), 0)
           + COALESCE((SELECT SUM(r.brokerage_amount) FROM public.rentals r WHERE r.status <> 'terminated' AND COALESCE(r.brokerage_amount, 0) > 0 ${demoFilter('r')}), 0)
           + COALESCE((SELECT SUM(ba.amount) FROM public.business_adjustments ba ${demoWhere('ba')}), 0)
         )::text AS total`
      );

  const cycleBizPromise = isPaidSource
    ? query<{ total: string }>(
        `SELECT (
           COALESCE((
             SELECT SUM(b.paid_brokerage)
             FROM public.brokerage b
             WHERE b.paid_brokerage > 0
               AND COALESCE(
                 b.payment_date,
                 (COALESCE(b.updated_at, b.created_at) AT TIME ZONE 'Asia/Kolkata')::date
               ) BETWEEN $1::date AND $2::date
               ${demoFilter('b')}
           ), 0)
           + COALESCE((
             SELECT SUM(ba.amount)
             FROM public.business_adjustments ba
             WHERE (ba.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
               ${demoFilter('ba')}
           ), 0)
         )::text AS total`,
        [cycleStartDate, cycleEndDate]
      )
    : query<{ total: string }>(
        `SELECT (
           COALESCE((
             SELECT SUM(d.commission_amount)
             FROM public.deals d
             WHERE d.status = 'closed_won'
               AND COALESCE(d.closed_date, d.deal_date, (d.created_at AT TIME ZONE 'Asia/Kolkata')::date) BETWEEN $1::date AND $2::date
               ${demoFilter('d')}
           ), 0)
           + COALESCE((
             SELECT SUM(r.brokerage_amount)
             FROM public.rentals r
             WHERE r.status <> 'terminated'
               AND COALESCE(r.brokerage_amount, 0) > 0
               AND COALESCE(r.booking_date, r.agreement_start_date, (r.created_at AT TIME ZONE 'Asia/Kolkata')::date) BETWEEN $1::date AND $2::date
               ${demoFilter('r')}
           ), 0)
           + COALESCE((
             SELECT SUM(ba.amount)
             FROM public.business_adjustments ba
             WHERE (ba.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1::date AND $2::date
               ${demoFilter('ba')}
           ), 0)
         )::text AS total`,
        [cycleStartDate, cycleEndDate]
      );

  const officeExpPromise = query<{ total: string }>(
    `SELECT COALESCE(SUM(ex.amount), 0)::text AS total
     FROM public.expenses ex
     WHERE ex.expense_date BETWEEN $1::date AND $2::date
       ${demoFilter('ex')}`,
    [cycleStartDate, cycleEndDate]
  );

  const payrollPromise = computeLiveMonthPayroll(cycleMonthYear, includeDemo, settings);

  const [overallRows, cycleRows, expRows, payroll] = await Promise.all([
    overallBizPromise,
    cycleBizPromise,
    officeExpPromise,
    payrollPromise,
  ]);

  const overallBusiness = Math.max(0, Math.round(Number(overallRows[0]?.total || 0)));
  const currentCycleBusiness = Math.max(0, Math.round(Number(cycleRows[0]?.total || 0)));
  const officeExpenses = Math.max(0, Math.round(Number(expRows[0]?.total || 0)));

  const payrollFixed = payroll.records.reduce(
    (s, r) => s + Math.max(0, r.fixed_salary - (r.attendance_deduction_amount || 0)),
    0
  );
  const payrollIncentives = payroll.records.reduce((s, r) => s + r.incentive_amount, 0);
  const payrollBonus = payroll.records.reduce((s, r) => s + r.bonus_adjustment, 0);

  const totalExpenses = officeExpenses + payrollFixed + payrollIncentives + payrollBonus;
  const netProfitLoss = currentCycleBusiness - totalExpenses;

  return {
    overallBusiness,
    currentCycleBusiness,
    cycleStartDate,
    cycleEndDate,
    businessSource: settings.business_source,
    officeExpenses,
    payrollFixed,
    payrollIncentives,
    payrollBonus,
    totalExpenses,
    netProfitLoss,
  };
}
