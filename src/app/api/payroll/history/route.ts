import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import {
  ensureMonthlyRolloverAndClosing,
  getISTDateInfo,
} from '@/lib/payroll/monthly-automation';
import { CompanyMonthlyBusiness, MonthlySalaryRecord } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const monthsLimit = Math.min(24, Math.max(6, parseInt(searchParams.get('months') || '6', 10)));
    const selectedMonth = searchParams.get('month'); // optional YYYY-MM
    const includeDemo = shouldIncludeDemo(request);

    await ensureMonthlyRolloverAndClosing(includeDemo);
    const istToday = getISTDateInfo();

    // Check caller's self scope to decide whether company total business is visible to them
    let selfUsesCompanyScope = auth.isSuperAdmin;
    if (!selfUsesCompanyScope && auth.employeeId) {
      const empRows = await query<{ incentive_scope: string }>(
        `SELECT incentive_scope FROM public.employees WHERE id = $1 LIMIT 1`,
        [auth.employeeId]
      );
      selfUsesCompanyScope = empRows[0]?.incentive_scope === 'company';
    }

    // 1. Fetch monthly company archive (minimum last 6+ months)
    const companyMonthsRows = await query<CompanyMonthlyBusiness>(
      `SELECT *
       FROM public.company_monthly_business
       WHERE is_demo = $1
         AND month_year <= $2
       ORDER BY month_year DESC
       LIMIT $3`,
      [includeDemo, istToday.monthYear, monthsLimit]
    );

    const companyMonths = companyMonthsRows.map((m) => ({
      ...m,
      total_deal_value: selfUsesCompanyScope ? Number(m.total_deal_value) : null,
      total_company_business: selfUsesCompanyScope ? Number(m.total_company_business) : null,
      total_payroll_fixed: auth.isSuperAdmin ? Number(m.total_payroll_fixed) : null,
      total_payroll_incentive: auth.isSuperAdmin ? Number(m.total_payroll_incentive) : null,
      total_payroll_payout: auth.isSuperAdmin ? Number(m.total_payroll_payout) : null,
      closed_deals_count: selfUsesCompanyScope ? Number(m.closed_deals_count) : null,
      rentals_count: selfUsesCompanyScope ? Number(m.rentals_count) : null,
    }));

    const targetMonth =
      selectedMonth || companyMonths[0]?.month_year || istToday.monthYear;

    // 2. Fetch employee salary records for targetMonth (strictly isolated unless super_admin)
    const params: unknown[] = [targetMonth, includeDemo];
    let empScopeClause = '';
    if (!auth.isSuperAdmin) {
      if (!auth.employeeId) {
        return NextResponse.json({
          months: companyMonths,
          selectedMonth: targetMonth,
          records: [],
          canManageSettings: false,
          isSuperAdmin: false,
        });
      }
      params.push(auth.employeeId);
      empScopeClause = `AND msr.employee_id = $${params.length}`;
    }

    const salaryRows = await query<
      MonthlySalaryRecord & {
        employee_name: string;
        employee_email: string;
        designation: string;
        role: MonthlySalaryRecord['role'];
      }
    >(
      `SELECT
         msr.*,
         p.full_name AS employee_name,
         u.email AS employee_email,
         e.designation,
         p.role,
         e.incentive_scope
       FROM public.monthly_salary_records msr
       JOIN public.employees e ON msr.employee_id = e.id
       JOIN public.profiles p ON e.user_id = p.id
       JOIN auth.users u ON e.user_id = u.id
       WHERE msr.month_year = $1
         AND msr.is_demo = $2
         ${empScopeClause}
       ORDER BY CASE WHEN msr.compensation_tier = 'management' THEN 0 ELSE 1 END, p.full_name ASC`,
      params
    );

    const formattedRecords = salaryRows.map((r) => ({
      ...r,
      fixed_salary: Number(r.fixed_salary),
      individual_business: Number(r.individual_business),
      company_business:
        auth.isSuperAdmin || r.incentive_scope === 'company' ? Number(r.company_business) : 0,
      applicable_business: Number(r.applicable_business),
      applicable_threshold: Number(r.applicable_threshold),
      block_size_applied: Number(r.block_size_applied),
      completed_blocks: Number(r.completed_blocks),
      incentive_rate_applied: Number(r.incentive_rate_applied),
      incentive_amount: Number(r.incentive_amount),
      bonus_adjustment: Number(r.bonus_adjustment),
      late_marks_count: Number(r.late_marks_count || 0),
      early_leave_marks_count: Number(r.early_leave_marks_count || 0),
      attendance_deducted_days: Number(r.attendance_deducted_days || 0),
      attendance_deduction_amount: Number(r.attendance_deduction_amount || 0),
      final_total_amount: Number(r.final_total_amount),
    }));

    return NextResponse.json({
      months: companyMonths,
      selectedMonth: targetMonth,
      records: formattedRecords,
      canManageSettings: auth.isSuperAdmin,
      isSuperAdmin: auth.isSuperAdmin,
      selfUsesCompanyScope,
    });
  } catch (err: unknown) {
    console.error('Payroll history GET error:', err);
    return NextResponse.json({ error: 'Failed to load salary history' }, { status: 500 });
  }
}
