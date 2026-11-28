import { NextResponse } from 'next/server';
import { forbiddenResponse, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import { getISTDateInfo } from '@/lib/payroll/monthly-automation';
import { BusinessAdjustment } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Only Super Admin can manage manual business entries.'
      );
    }

    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month') || getISTDateInfo().monthYear;
    const includeDemo = shouldIncludeDemo(request);

    const rows = await query<BusinessAdjustment>(
      `SELECT
         ba.*,
         p.full_name AS employee_name
       FROM public.business_adjustments ba
       LEFT JOIN public.employees e ON ba.employee_id = e.id
       LEFT JOIN public.profiles p ON e.user_id = p.id
       WHERE ba.month_year = $1 AND ba.is_demo = $2
       ORDER BY ba.created_at DESC`,
      [month, includeDemo]
    );

    return NextResponse.json({
      entries: rows.map((r) => ({ ...r, amount: Number(r.amount) })),
    });
  } catch (err: unknown) {
    console.error('Business entries GET error:', err);
    return NextResponse.json({ error: 'Failed to load business adjustments' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse('Forbidden: Only Super Admin can credit business revenue.');
    }

    const body = await request.json();
    const {
      monthYear,
      employeeId = null,
      title,
      amount,
      adjustmentType = 'employee_and_company',
      notes,
    } = body as {
      monthYear?: string;
      employeeId?: string | null;
      title?: string;
      amount?: number;
      adjustmentType?: 'company_only' | 'employee_and_company';
      notes?: string;
    };

    if (!title || !title.trim()) {
      return NextResponse.json({ error: 'Entry title is required' }, { status: 400 });
    }
    const numAmt = Number(amount);
    if (!amount || isNaN(numAmt) || numAmt <= 0) {
      return NextResponse.json({ error: 'Valid positive INR amount is required' }, { status: 400 });
    }

    const targetMonth = monthYear || getISTDateInfo().monthYear;
    const includeDemo = shouldIncludeDemo(request);

    const inserted = await query<BusinessAdjustment>(
      `INSERT INTO public.business_adjustments (
         month_year, employee_id, title, amount, adjustment_type, notes, created_by, is_demo
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        targetMonth,
        adjustmentType === 'company_only' ? null : employeeId || null,
        title.trim(),
        numAmt,
        adjustmentType,
        notes?.trim() || null,
        auth.userId,
        includeDemo,
      ]
    );

    return NextResponse.json({ success: true, entry: inserted[0] }, { status: 201 });
  } catch (err: unknown) {
    console.error('Business entries POST error:', err);
    return NextResponse.json({ error: 'Failed to save business entry' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse('Forbidden: Only Super Admin can delete business entries.');
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Entry id query param required' }, { status: 400 });
    }

    await query(`DELETE FROM public.business_adjustments WHERE id = $1`, [id]);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('Business entries DELETE error:', err);
    return NextResponse.json({ error: 'Failed to delete business entry' }, { status: 500 });
  }
}
