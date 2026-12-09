import { NextResponse } from 'next/server';
import {
  canAccessModule,
  canUsePrivilege,
  forbiddenResponse,
  getAuthContext,
} from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { RentalRecord } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const sql = `
      SELECT 
        r.id,
        r.rental_number,
        r.property_id,
        r.tenant_name,
        r.tenant_phone,
        r.tenant_email,
        r.tenant_id,
        r.owner_name,
        r.owner_phone,
        r.off_crm_broker_name,
        r.off_crm_broker_phone,
        r.agent_id,
        r.monthly_rent,
        r.deposit_amount,
        r.rent_due_day,
        TO_CHAR(r.agreement_start_date, 'YYYY-MM-DD') as agreement_start_date,
        TO_CHAR(r.agreement_end_date, 'YYYY-MM-DD') as agreement_end_date,
        r.status,
        COALESCE(r.brokerage_type, 'percentage') as brokerage_type,
        r.brokerage_percentage,
        r.brokerage_months,
        r.brokerage_amount,
        r.booking_amount,
        TO_CHAR(r.booking_date, 'YYYY-MM-DD') as booking_date,
        r.notes,
        r.created_at,
        r.updated_at,
        json_build_object(
          'id', p.id,
          'title', p.title,
          'location', p.location,
          'price', p.price,
          'address', p.address
        ) as property,
        json_build_object(
          'id', e.id,
          'designation', e.designation,
          'profile', json_build_object('full_name', prof.full_name)
        ) as agent,
        COALESCE(
          json_agg(
            json_build_object(
              'id', rp.id,
              'rental_id', rp.rental_id,
              'month_year', rp.month_year,
              'due_date', TO_CHAR(rp.due_date, 'YYYY-MM-DD'),
              'amount', rp.amount,
              'status', rp.status,
              'paid_date', TO_CHAR(rp.paid_date, 'YYYY-MM-DD'),
              'payment_mode', rp.payment_mode,
              'transaction_reference', rp.transaction_reference,
              'notes', rp.notes
            ) ORDER BY rp.month_year DESC
          ) FILTER (WHERE rp.id IS NOT NULL),
          '[]'
        ) as payments
      FROM public.rentals r
      LEFT JOIN public.properties p ON r.property_id = p.id
      LEFT JOIN public.employees e ON r.agent_id = e.id
      LEFT JOIN public.profiles prof ON e.user_id = prof.id
      LEFT JOIN public.rent_payments rp ON rp.rental_id = r.id
      WHERE r.id = $1
      GROUP BY r.id, p.id, e.id, prof.full_name
    `;

    const rows = await query<RentalRecord>(sql, [id]);
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Rental not found' }, { status: 404 });
    }

    const canSeeAll = auth.isSuperAdmin || canUsePrivilege(auth, 'view_all_leads');
    if (!canSeeAll && rows[0].agent_id !== auth.employeeId) {
      return forbiddenResponse('Forbidden: Access restricted to your assigned rentals.');
    }

    return NextResponse.json({ rental: rows[0] });
  } catch (err: unknown) {
    console.error('Error fetching rental detail:', err);
    return NextResponse.json({ error: 'Failed to fetch rental' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    const existingRental = await query<{ agent_id: string | null }>(
      'SELECT agent_id FROM public.rentals WHERE id = $1 LIMIT 1',
      [id]
    );
    if (existingRental.length === 0) {
      return NextResponse.json({ error: 'Rental not found' }, { status: 404 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse('Forbidden: Only Owner can edit rental agreements.');
    }

    const body = await request.json();
    const {
      property_id,
      tenant_name,
      tenant_phone,
      tenant_email,
      tenant_id,
      owner_name,
      owner_phone,
      off_crm_broker_name,
      off_crm_broker_phone,
      agent_id,
      status,
      notes,
      monthly_rent,
      deposit_amount,
      rent_due_day,
      agreement_start_date,
      agreement_end_date,
      brokerage_type,
      brokerage_months,
      brokerage_percentage,
      booking_amount,
    } = body;

    const updates: string[] = [];
    const values: unknown[] = [];

    if (property_id !== undefined) {
      const normalizedPropId =
        property_id && property_id !== '__other__' && String(property_id).trim()
          ? String(property_id).trim()
          : null;
      values.push(normalizedPropId);
      updates.push(`property_id = $${values.length}`);
    }
    if (tenant_name !== undefined) {
      values.push(String(tenant_name).trim());
      updates.push(`tenant_name = $${values.length}`);
    }
    if (tenant_phone !== undefined) {
      values.push(String(tenant_phone).trim());
      updates.push(`tenant_phone = $${values.length}`);
    }
    if (tenant_email !== undefined) {
      values.push(tenant_email ? String(tenant_email).trim() : null);
      updates.push(`tenant_email = $${values.length}`);
    }
    if (tenant_id !== undefined) {
      values.push(tenant_id ? String(tenant_id).trim() : null);
      updates.push(`tenant_id = $${values.length}`);
    }
    if (owner_name !== undefined) {
      values.push(owner_name ? String(owner_name).trim() : null);
      updates.push(`owner_name = $${values.length}`);
    }
    if (owner_phone !== undefined) {
      values.push(owner_phone ? String(owner_phone).trim() : null);
      updates.push(`owner_phone = $${values.length}`);
    }
    if (off_crm_broker_name !== undefined) {
      values.push(off_crm_broker_name ? String(off_crm_broker_name).trim() : null);
      updates.push(`off_crm_broker_name = $${values.length}`);
    }
    if (off_crm_broker_phone !== undefined) {
      values.push(off_crm_broker_phone ? String(off_crm_broker_phone).trim() : null);
      updates.push(`off_crm_broker_phone = $${values.length}`);
    }
    if (agent_id !== undefined) {
      values.push(agent_id || null);
      updates.push(`agent_id = $${values.length}`);
    }
    if (status !== undefined) {
      values.push(status);
      updates.push(`status = $${values.length}`);
    }
    if (notes !== undefined) {
      values.push(notes ? String(notes).trim() : null);
      updates.push(`notes = $${values.length}`);
    }
    if (monthly_rent !== undefined) {
      values.push(Number(monthly_rent));
      updates.push(`monthly_rent = $${values.length}`);
    }
    if (deposit_amount !== undefined) {
      values.push(Number(deposit_amount) || 0);
      updates.push(`deposit_amount = $${values.length}`);
    }
    if (rent_due_day !== undefined) {
      values.push(Number(rent_due_day) || 5);
      updates.push(`rent_due_day = $${values.length}`);
    }
    if (agreement_start_date !== undefined) {
      values.push(agreement_start_date);
      updates.push(`agreement_start_date = $${values.length}`);
    }
    if (agreement_end_date !== undefined) {
      values.push(agreement_end_date);
      updates.push(`agreement_end_date = $${values.length}`);
    }
    if (booking_amount !== undefined) {
      values.push(Number(booking_amount) || 0);
      updates.push(`booking_amount = $${values.length}`);
    }

    let computedBrokerage: number | undefined;
    if (brokerage_type !== undefined || brokerage_months !== undefined || brokerage_percentage !== undefined || monthly_rent !== undefined) {
      const currentRow = await query<{
        monthly_rent: string;
        brokerage_type: string;
        brokerage_months: string | null;
        brokerage_percentage: string | null;
      }>(
        'SELECT monthly_rent::text, brokerage_type, brokerage_months::text, brokerage_percentage::text FROM public.rentals WHERE id = $1 LIMIT 1',
        [id]
      );
      const cur = currentRow[0];
      const effRent = monthly_rent !== undefined ? Number(monthly_rent) : Number(cur?.monthly_rent || 0);
      const effType = brokerage_type || cur?.brokerage_type || 'percentage';
      const effMonths = brokerage_months !== undefined ? (brokerage_months !== null ? Number(brokerage_months) : null) : (cur?.brokerage_months ? Number(cur.brokerage_months) : null);
      const effPct = brokerage_percentage !== undefined ? (brokerage_percentage !== null ? Number(brokerage_percentage) : null) : (cur?.brokerage_percentage ? Number(cur.brokerage_percentage) : null);

      computedBrokerage =
        effType === 'months'
          ? Math.round(effRent * (effMonths || 0))
          : Math.round((effRent * (effPct || 0)) / 100);

      values.push(effType);
      updates.push(`brokerage_type = $${values.length}`);
      values.push(effMonths);
      updates.push(`brokerage_months = $${values.length}`);
      values.push(effPct);
      updates.push(`brokerage_percentage = $${values.length}`);
      values.push(computedBrokerage);
      updates.push(`brokerage_amount = $${values.length}`);
    }

    if (updates.length === 0) {
      return NextResponse.json({ error: 'No fields provided for update' }, { status: 400 });
    }

    values.push(id);
    const updateSql = `
      UPDATE public.rentals
      SET ${updates.join(', ')}, updated_at = now()
      WHERE id = $${values.length}
      RETURNING *
    `;

    const updated = await query<RentalRecord>(updateSql, values);
    if (updated.length === 0) {
      return NextResponse.json({ error: 'Rental not found' }, { status: 404 });
    }

    // Keep linked brokerage ledger synced if brokerage or agent changed
    if (computedBrokerage !== undefined || agent_id !== undefined) {
      const r = updated[0];
      await query(
        `UPDATE public.brokerage
         SET total_brokerage = $1,
             brokerage_type = $2,
             brokerage_months = $3,
             brokerage_percentage = $4,
             agent_id = $5,
             updated_at = now()
         WHERE rental_id = $6`,
        [
          Number(r.brokerage_amount || 0),
          r.brokerage_type || 'percentage',
          r.brokerage_months ?? null,
          r.brokerage_percentage ?? null,
          r.agent_id || null,
          id,
        ]
      );
    }

    return NextResponse.json({ success: true, rental: updated[0] });
  } catch (err: unknown) {
    console.error('Error updating rental:', err);
    return NextResponse.json({ error: 'Failed to update rental' }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin && !canAccessModule(auth, 'rentals', 'delete')) {
      return NextResponse.json({ error: 'Forbidden: Only Owner or permitted managers can delete rentals' }, { status: 403 });
    }

    const { id } = await params;
    await query('DELETE FROM public.rentals WHERE id = $1', [id]);

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('Error deleting rental:', err);
    return NextResponse.json({ error: 'Failed to delete rental' }, { status: 500 });
  }
}
