import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/api-auth';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import {
  computeLiveMonthPayroll,
  ensureMonthlyRolloverAndClosing,
  getEffectiveClosingDay,
  getPayrollSettings,
} from '@/lib/payroll/monthly-automation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const includeDemo = shouldIncludeDemo(request);
    const { istToday, effectiveClosingDay, isCurrentMonthFinalized } =
      await ensureMonthlyRolloverAndClosing(includeDemo);
    const settings = await getPayrollSettings();
    const { agg, records } = await computeLiveMonthPayroll(
      istToday.monthYear,
      includeDemo,
      settings
    );

    // Strict Backend Isolation:
    // Only super_admin receives full team salary & company payroll view.
    // Employees and sub-admins only receive their own personal record.
    const visibleRecords = auth.isSuperAdmin
      ? records
      : records.filter((r) => auth.employeeId && r.employee_id === auth.employeeId);

    const selfRecord = visibleRecords.find((r) => r.employee_id === auth.employeeId) || null;
    const canViewCompanyRevenue =
      auth.isSuperAdmin || (selfRecord && selfRecord.incentive_scope === 'company');

    const sanitizedRecords = visibleRecords.map((r) => ({
      ...r,
      company_business:
        auth.isSuperAdmin || r.incentive_scope === 'company' ? r.company_business : 0,
    }));

    const daysRemainingToClosing = Math.max(0, effectiveClosingDay - istToday.day);
    const totalPayrollFixed = auth.isSuperAdmin
      ? sanitizedRecords.reduce(
          (sum, r) => sum + Math.max(0, r.fixed_salary - (r.attendance_deduction_amount || 0)),
          0
        )
      : Math.max(0, (selfRecord?.fixed_salary || 0) - (selfRecord?.attendance_deduction_amount || 0));
    const totalPayrollIncentive = auth.isSuperAdmin
      ? sanitizedRecords.reduce((sum, r) => sum + r.incentive_amount, 0)
      : selfRecord?.incentive_amount || 0;
    const totalPayrollPayout = auth.isSuperAdmin
      ? sanitizedRecords.reduce((sum, r) => sum + r.final_total_amount, 0)
      : selfRecord?.final_total_amount || 0;

    return NextResponse.json({
      monthYear: istToday.monthYear,
      todayDate: istToday.dateStr,
      dayOfMonth: istToday.day,
      effectiveClosingDay,
      daysRemainingToClosing,
      isCurrentMonthFinalized,
      businessSource: settings.business_source,
      companySummary: {
        totalCompanyBusiness: canViewCompanyRevenue ? agg.totalCompanyBusiness : null,
        totalDealValue: canViewCompanyRevenue ? agg.totalDealValue : null,
        closedDealsCount: canViewCompanyRevenue ? agg.closedDealsCount : null,
        rentalsCount: canViewCompanyRevenue ? agg.rentalsCount : null,
        totalPayrollFixed,
        totalPayrollIncentive,
        totalPayrollPayout,
      },
      records: sanitizedRecords,
      canManageSettings: auth.isSuperAdmin,
      isSuperAdmin: auth.isSuperAdmin,
      includeDemo,
    });
  } catch (err: unknown) {
    console.error('Payroll summary GET error:', err);
    return NextResponse.json(
      { error: 'Failed to load payroll & incentive summary' },
      { status: 500 }
    );
  }
}
