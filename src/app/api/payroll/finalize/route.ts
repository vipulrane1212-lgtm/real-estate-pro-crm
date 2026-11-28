import { NextResponse } from 'next/server';
import { forbiddenResponse, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import { finalizeMonthSnapshot, getISTDateInfo } from '@/lib/payroll/monthly-automation';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Only Super Admin can finalize months, record bonuses, or mark salaries Paid.'
      );
    }

    const body = await request.json();
    const {
      action,
      monthYear,
      employeeId,
      bonusAdjustment,
      adjustmentNote,
      includeDemo: bodyIncludeDemo,
    } = body as {
      action: 'finalize' | 'mark_paid' | 'adjust';
      monthYear?: string;
      employeeId?: string;
      bonusAdjustment?: number;
      adjustmentNote?: string;
      includeDemo?: boolean;
    };

    const includeDemo =
      typeof bodyIncludeDemo === 'boolean' ? bodyIncludeDemo : shouldIncludeDemo(request);
    const targetMonth = monthYear || getISTDateInfo().monthYear;

    if (!['finalize', 'mark_paid', 'adjust'].includes(action)) {
      return NextResponse.json(
        { error: 'action must be "finalize", "mark_paid", or "adjust"' },
        { status: 400 }
      );
    }

    if (action === 'finalize') {
      await finalizeMonthSnapshot(targetMonth, includeDemo, { forceRecalculate: true });
      await query(
        `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_data)
         VALUES ($1, 'FINALIZE_PAYROLL', 'monthly_salary_records', $2, $3)`,
        [auth.userId, targetMonth, JSON.stringify({ monthYear: targetMonth, includeDemo })]
      );
      return NextResponse.json({ success: true, action: 'finalize', monthYear: targetMonth });
    }

    if (!employeeId) {
      return NextResponse.json({ error: 'employeeId is required' }, { status: 400 });
    }

    // Ensure monthly snapshot row exists before marking paid or adjusting
    const existing = await query<{
      id: string;
      fixed_salary: string;
      incentive_amount: string;
      bonus_adjustment: string;
    }>(
      `SELECT id, fixed_salary::text, incentive_amount::text, bonus_adjustment::text
       FROM public.monthly_salary_records
       WHERE month_year = $1 AND employee_id = $2 AND is_demo = $3
       LIMIT 1`,
      [targetMonth, employeeId, includeDemo]
    );

    if (existing.length === 0) {
      await finalizeMonthSnapshot(targetMonth, includeDemo, { forceRecalculate: true });
    }

    if (action === 'mark_paid') {
      await query(
        `UPDATE public.monthly_salary_records
         SET status = 'paid', paid_at = now(), updated_at = now()
         WHERE month_year = $1 AND employee_id = $2 AND is_demo = $3`,
        [targetMonth, employeeId, includeDemo]
      );
      return NextResponse.json({ success: true, action: 'mark_paid', monthYear: targetMonth });
    }

    if (action === 'adjust') {
      const adjAmount = Number(bonusAdjustment ?? 0);
      if (isNaN(adjAmount)) {
        return NextResponse.json({ error: 'Invalid bonusAdjustment amount' }, { status: 400 });
      }
      await query(
        `UPDATE public.monthly_salary_records
         SET
           bonus_adjustment = $1,
           adjustment_note = $2,
           final_total_amount = fixed_salary + incentive_amount + $1,
           updated_at = now()
         WHERE month_year = $3 AND employee_id = $4 AND is_demo = $5`,
        [adjAmount, adjustmentNote?.trim() || null, targetMonth, employeeId, includeDemo]
      );
      return NextResponse.json({ success: true, action: 'adjust', monthYear: targetMonth });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err: unknown) {
    console.error('Payroll finalize POST error:', err);
    return NextResponse.json({ error: 'Failed to process payroll action' }, { status: 500 });
  }
}
