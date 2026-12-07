import { NextResponse } from 'next/server';
import { forbiddenResponse, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { getPayrollSettings } from '@/lib/payroll/monthly-automation';
import { CompensationTier, IncentiveMode, IncentiveScope } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Salary & Incentive settings belong strictly to Super Admin (Main Owner).'
      );
    }

    const settings = await getPayrollSettings();
    const employees = await query<{
      id: string;
      user_id: string;
      full_name: string;
      email: string;
      role: string;
      designation: string;
      is_active: boolean;
      compensation_tier: CompensationTier;
      fixed_salary: string;
      incentive_scope: IncentiveScope;
      incentive_mode: IncentiveMode;
      incentive_threshold: string;
      incentive_block_size: string;
      incentive_percentage: string;
      incentive_block_reward: string | null;
      is_incentive_percentage_locked: boolean;
      include_in_payroll: boolean;
      enable_attendance_deduction: boolean;
    }>(
      `SELECT
         e.id, e.user_id, p.full_name, u.email, p.role, e.designation, e.is_active,
         e.compensation_tier, e.fixed_salary::text, e.incentive_scope, e.incentive_mode,
         e.incentive_threshold::text, e.incentive_block_size::text,
         e.incentive_percentage::text, e.incentive_block_reward::text,
         e.is_incentive_percentage_locked, e.include_in_payroll,
         COALESCE(e.enable_attendance_deduction, false) AS enable_attendance_deduction
       FROM public.employees e
       JOIN public.profiles p ON e.user_id = p.id
       JOIN auth.users u ON e.user_id = u.id
       WHERE p.role != 'super_admin'
       ORDER BY CASE WHEN e.compensation_tier = 'management' THEN 0 ELSE 1 END, p.full_name ASC`
    );

    return NextResponse.json({
      settings,
      employees: employees.map((e) => ({
        ...e,
        fixed_salary: Number(e.fixed_salary),
        incentive_threshold: Number(e.incentive_threshold),
        incentive_block_size: Number(e.incentive_block_size),
        incentive_percentage: Number(e.incentive_percentage),
        incentive_block_reward: e.incentive_block_reward ? Number(e.incentive_block_reward) : null,
      })),
    });
  } catch (err: unknown) {
    console.error('Payroll settings GET error:', err);
    return NextResponse.json({ error: 'Failed to load payroll settings' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Only Owner (Super Admin) can modify Salary & Incentive settings.'
      );
    }

    const body = await request.json();
    const { settings, employeeUpdates } = body as {
      settings?: {
        business_source?: 'closed_brokerage' | 'paid_brokerage';
        closing_day?: number;
        management_default_fixed_salary?: number;
        management_default_threshold?: number;
        management_default_block_size?: number;
        management_default_percentage?: number;
        management_default_block_reward?: number;
        management_default_mode?: IncentiveMode;
        field_default_fixed_salary?: number;
        field_default_threshold?: number;
        field_fixed_incentive_percentage?: number;
        field_option_b_fixed_salary?: number;
        field_option_b_threshold?: number;
        field_option_b_percentage?: number;
        only_incentive_percentage?: number;
        enable_attendance_deduction?: boolean;
        office_start_hour?: number;
        office_start_minute?: number;
        late_grace_minutes?: number;
        office_end_hour?: number;
        office_end_minute?: number;
        late_marks_per_day?: number;
        early_marks_per_day?: number;
      };
      employeeUpdates?: Array<{
        employee_id: string;
        compensation_tier?: CompensationTier;
        fixed_salary?: number;
        incentive_scope?: IncentiveScope;
        incentive_mode?: IncentiveMode;
        incentive_threshold?: number;
        incentive_block_size?: number;
        incentive_percentage?: number;
        incentive_block_reward?: number | null;
        is_incentive_percentage_locked?: boolean;
        include_in_payroll?: boolean;
        enable_attendance_deduction?: boolean;
      }>;
    };

    if (settings) {
      const closingDay = settings.closing_day
        ? Math.min(31, Math.max(28, Number(settings.closing_day)))
        : 30;
      const mgmtBlockSize = Math.max(0, Number(settings.management_default_block_size ?? 0));
      const mgmtPct = Math.max(0, Number(settings.management_default_percentage ?? 2));
      const mgmtReward =
        settings.management_default_block_reward !== undefined
          ? Number(settings.management_default_block_reward)
          : Math.round((mgmtBlockSize * mgmtPct) / 100);

      await query(
        `UPDATE public.payroll_settings
         SET
           business_source = COALESCE($1, business_source),
           closing_day = COALESCE($2, closing_day),
           management_default_fixed_salary = COALESCE($3, management_default_fixed_salary),
           management_default_threshold = COALESCE($4, management_default_threshold),
           management_default_block_size = COALESCE($5, management_default_block_size),
           management_default_percentage = COALESCE($6, management_default_percentage),
           management_default_block_reward = COALESCE($7, management_default_block_reward),
           management_default_mode = COALESCE($8, management_default_mode),
           field_default_fixed_salary = COALESCE($9, field_default_fixed_salary),
           field_default_threshold = COALESCE($10, field_default_threshold),
           field_fixed_incentive_percentage = COALESCE($11, field_fixed_incentive_percentage),
           field_option_b_fixed_salary = COALESCE($12, field_option_b_fixed_salary),
           field_option_b_threshold = COALESCE($13, field_option_b_threshold),
           field_option_b_percentage = COALESCE($14, field_option_b_percentage),
           only_incentive_percentage = COALESCE($15, only_incentive_percentage),
           enable_attendance_deduction = COALESCE($16, enable_attendance_deduction),
           office_start_hour = COALESCE($17, office_start_hour),
           office_start_minute = COALESCE($18, office_start_minute),
           late_grace_minutes = COALESCE($19, late_grace_minutes),
           office_end_hour = COALESCE($20, office_end_hour),
           office_end_minute = COALESCE($21, office_end_minute),
           late_marks_per_day = COALESCE($22, late_marks_per_day),
           early_marks_per_day = COALESCE($23, early_marks_per_day),
           updated_by = $24,
           updated_at = now()`,
        [
          settings.business_source || null,
          closingDay,
          settings.management_default_fixed_salary ?? null,
          settings.management_default_threshold ?? null,
          mgmtBlockSize,
          mgmtPct,
          mgmtReward,
          settings.management_default_mode || null,
          settings.field_default_fixed_salary ?? null,
          settings.field_default_threshold ?? null,
          settings.field_fixed_incentive_percentage ?? null,
          settings.field_option_b_fixed_salary ?? null,
          settings.field_option_b_threshold ?? null,
          settings.field_option_b_percentage ?? null,
          settings.only_incentive_percentage ?? null,
          typeof settings.enable_attendance_deduction === 'boolean'
            ? settings.enable_attendance_deduction
            : null,
          settings.office_start_hour ?? null,
          settings.office_start_minute ?? null,
          settings.late_grace_minutes ?? null,
          settings.office_end_hour ?? null,
          settings.office_end_minute ?? null,
          settings.late_marks_per_day ?? null,
          settings.early_marks_per_day ?? null,
          auth.userId,
        ]
      );
    }

    if (Array.isArray(employeeUpdates) && employeeUpdates.length > 0) {
      for (const item of employeeUpdates) {
        if (!item.employee_id) continue;
        const fixedSalary = Math.max(0, Number(item.fixed_salary ?? 0));
        const threshold = Math.max(0, Number(item.incentive_threshold ?? 0));
        const blockSize = Math.max(0, Number(item.incentive_block_size ?? 0));
        const pct = Math.max(0, Number(item.incentive_percentage ?? 0));
        const explicitReward =
          item.incentive_block_reward === null || item.incentive_block_reward === undefined
            ? null
            : Number(item.incentive_block_reward);

        await query(
          `UPDATE public.employees
           SET
             compensation_tier = COALESCE($1, compensation_tier),
             fixed_salary = $2,
             incentive_scope = COALESCE($3, incentive_scope),
             incentive_mode = COALESCE($4, incentive_mode),
             incentive_threshold = $5,
             incentive_block_size = $6,
             incentive_percentage = $7,
             incentive_block_reward = $8,
             is_incentive_percentage_locked = COALESCE($9, is_incentive_percentage_locked),
             include_in_payroll = COALESCE($10, include_in_payroll),
             enable_attendance_deduction = COALESCE($11, enable_attendance_deduction),
             updated_at = now()
           WHERE id = $12`,
          [
            item.compensation_tier || null,
            fixedSalary,
            item.incentive_scope || null,
            item.incentive_mode || null,
            threshold,
            blockSize,
            pct,
            explicitReward,
            item.is_incentive_percentage_locked ?? null,
            item.include_in_payroll ?? null,
            item.enable_attendance_deduction ?? null,
            item.employee_id,
          ]
        );
      }
    }

    await query(
      `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_data)
       VALUES ($1, 'UPDATE', 'payroll_settings', 'global', $2)`,
      [auth.userId, JSON.stringify({ settings, employeeUpdates })]
    );

    const updatedSettings = await getPayrollSettings();
    return NextResponse.json({ success: true, settings: updatedSettings });
  } catch (err: unknown) {
    console.error('Payroll settings PUT error:', err);
    return NextResponse.json({ error: 'Failed to update payroll settings' }, { status: 500 });
  }
}
