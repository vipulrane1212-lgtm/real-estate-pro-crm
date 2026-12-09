import { NextResponse } from 'next/server';
import { canUsePrivilege, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { RentalRecord } from '@/lib/supabase/types';
import { shouldIncludeDemo, getDemoCondition } from '@/lib/db/demo-filter';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const propertyId = searchParams.get('property_id');
    const search = searchParams.get('search');

    const conditions: string[] = [];
    const params: unknown[] = [];

    const includeDemo = shouldIncludeDemo(request);
    const demoCond = getDemoCondition('r', includeDemo);
    if (demoCond) {
      conditions.push(demoCond);
    }

    // Role & Special Permission isolation
    const canSeeAllRentals =
      auth.isSuperAdmin ||
      canUsePrivilege(auth, 'view_all_leads') ||
      canUsePrivilege(auth, 'edit_deals_brokerage');
    if (!canSeeAllRentals) {
      if (!auth.employeeId) {
        return NextResponse.json({ rentals: [] });
      }
      params.push(auth.employeeId);
      conditions.push(`r.agent_id = $${params.length}`);
    }

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`r.status = $${params.length}`);
    }

    if (propertyId) {
      params.push(propertyId);
      conditions.push(`r.property_id = $${params.length}`);
    }

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      const sIdx = params.length;
      conditions.push(
        `(r.tenant_name ILIKE $${sIdx} OR r.tenant_phone ILIKE $${sIdx} OR COALESCE(r.owner_name, '') ILIKE $${sIdx} OR COALESCE(r.off_crm_broker_name, '') ILIKE $${sIdx} OR p.title ILIKE $${sIdx})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT 
        r.id,
        r.rental_number,
        r.property_id,
        r.tenant_name,
        r.tenant_phone,
        r.tenant_email,
        r.tenant_id,
        r.tenant_id_number,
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
        (
          SELECT json_build_object(
            'id', b.id,
            'commission_amount', b.total_brokerage,
            'received_amount', COALESCE(b.paid_brokerage, 0),
            'payment_status', COALESCE(b.payment_status, 'unpaid'),
            'payment_date', TO_CHAR(b.payment_date, 'YYYY-MM-DD')
          )
          FROM public.brokerage b
          WHERE b.rental_id = r.id
          ORDER BY b.created_at DESC
          LIMIT 1
        ) as brokerage_ledger,
        CASE
          WHEN p.id IS NOT NULL THEN json_build_object(
            'id', p.id,
            'title', p.title,
            'location', p.location,
            'price', p.price,
            'address', p.address
          )
          ELSE NULL
        END as property,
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
            )
          ) FILTER (WHERE rp.id IS NOT NULL),
          '[]'
        ) as payments
      FROM public.rentals r
      LEFT JOIN public.properties p ON r.property_id = p.id
      LEFT JOIN public.employees e ON r.agent_id = e.id
      LEFT JOIN public.profiles prof ON e.user_id = prof.id
      LEFT JOIN public.rent_payments rp ON rp.rental_id = r.id
      ${whereClause}
      GROUP BY r.id, p.id, e.id, prof.full_name
      ORDER BY r.agreement_start_date DESC, r.created_at DESC
    `;

    const rows = await query<RentalRecord>(sql, params);

    return NextResponse.json({
      rentals: rows.map((r) => ({
        ...r,
        monthly_rent: Number(r.monthly_rent),
        deposit_amount: Number(r.deposit_amount || 0),
        brokerage_type: r.brokerage_type || 'percentage',
        brokerage_percentage:
          r.brokerage_percentage !== null && r.brokerage_percentage !== undefined
            ? Number(r.brokerage_percentage)
            : null,
        brokerage_months:
          r.brokerage_months !== null && r.brokerage_months !== undefined
            ? Number(r.brokerage_months)
            : null,
        brokerage_amount: Number(r.brokerage_amount || 0),
        booking_amount: Number(r.booking_amount || 0),
      })),
      count: rows.length,
    });
  } catch (err: unknown) {
    console.error('Error fetching rentals:', err);
    return NextResponse.json({ error: 'Failed to fetch rentals' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      property_id,
      tenant_name,
      tenant_phone,
      tenant_email,
      tenant_id,
      tenant_id_number,
      owner_name,
      owner_phone,
      off_crm_broker_name,
      off_crm_broker_phone,
      agent_id,
      monthly_rent,
      deposit_amount = 0,
      rent_due_day = 5,
      agreement_start_date,
      agreement_end_date,
      brokerage_type = 'percentage',
      brokerage_percentage = 2.0,
      brokerage_months = null,
      booking_amount = 0,
      booking_date,
      notes,
    } = body;

    const normalizedPropertyId =
      property_id && property_id !== '__other__' && String(property_id).trim()
        ? String(property_id).trim()
        : null;

    if (!normalizedPropertyId && (!notes || !String(notes).trim())) {
      return NextResponse.json(
        { error: 'Please enter property details in Notes / Remarks when selecting Other Property.' },
        { status: 400 }
      );
    }
    if (!tenant_name || !tenant_name.trim()) {
      return NextResponse.json({ error: 'Tenant name is required' }, { status: 400 });
    }
    if (!tenant_phone || !tenant_phone.trim()) {
      return NextResponse.json({ error: 'Tenant phone is required' }, { status: 400 });
    }
    const rentNum = Number(monthly_rent);
    if (!monthly_rent || isNaN(rentNum) || rentNum <= 0) {
      return NextResponse.json({ error: 'Valid monthly rent is required' }, { status: 400 });
    }
    if (!agreement_start_date || !agreement_end_date) {
      return NextResponse.json({ error: 'Agreement start and end dates are required' }, { status: 400 });
    }

    // Determine agent (restrict cross-agent assignment to Owner / edit_deals_brokerage)
    // If Owner creates an Owner-direct rental without selecting an agent, keep targetAgentId = null so staff isn't falsely credited.
    const canAssignRentals = auth.isSuperAdmin || canUsePrivilege(auth, 'edit_deals_brokerage');
    const targetAgentId: string | null = canAssignRentals
      ? agent_id || null
      : auth.employeeId;

    const cleanBrokerageType: 'percentage' | 'months' =
      brokerage_type === 'months' ? 'months' : 'percentage';

    let pct: number | null = null;
    let monthsVal: number | null = null;
    let brokerageAmount = 0;

    if (cleanBrokerageType === 'months') {
      const mNum = Number(brokerage_months);
      if (isNaN(mNum) || mNum < 0) {
        return NextResponse.json({ error: 'Valid brokerage months is required' }, { status: 400 });
      }
      monthsVal = mNum;
      pct = null;
      brokerageAmount = Math.round(rentNum * monthsVal);
    } else {
      const pNum = brokerage_percentage !== undefined && brokerage_percentage !== null && brokerage_percentage !== ''
        ? Number(brokerage_percentage)
        : 2.0;
      if (isNaN(pNum) || pNum < 0) {
        return NextResponse.json({ error: 'Valid brokerage percentage is required' }, { status: 400 });
      }
      pct = pNum;
      monthsVal = null;
      brokerageAmount = Math.round((rentNum * pct) / 100);
    }

    const isUuid = (val: unknown) =>
      typeof val === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

    const targetTenantLeadId = isUuid(tenant_id) ? tenant_id : null;
    const targetTenantIdNumber =
      tenant_id_number || (!isUuid(tenant_id) && tenant_id ? String(tenant_id).trim() : null);

    const insertSql = `
      INSERT INTO public.rentals (
        property_id,
        tenant_name,
        tenant_phone,
        tenant_email,
        tenant_id,
        tenant_id_number,
        owner_name,
        owner_phone,
        off_crm_broker_name,
        off_crm_broker_phone,
        agent_id,
        monthly_rent,
        deposit_amount,
        rent_due_day,
        agreement_start_date,
        agreement_end_date,
        status,
        brokerage_type,
        brokerage_percentage,
        brokerage_months,
        brokerage_amount,
        booking_amount,
        booking_date,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'active', $17, $18, $19, $20, $21, $22, $23)
      RETURNING *
    `;

    const inserted = await query<RentalRecord>(insertSql, [
      normalizedPropertyId,
      tenant_name.trim(),
      tenant_phone.trim(),
      tenant_email ? tenant_email.trim() : null,
      targetTenantLeadId,
      targetTenantIdNumber,
      owner_name ? owner_name.trim() : null,
      owner_phone ? owner_phone.trim() : null,
      off_crm_broker_name ? String(off_crm_broker_name).trim() : null,
      off_crm_broker_phone ? String(off_crm_broker_phone).trim() : null,
      targetAgentId,
      rentNum,
      Number(deposit_amount) || 0,
      Number(rent_due_day) || 5,
      agreement_start_date,
      agreement_end_date,
      cleanBrokerageType,
      pct,
      monthsVal,
      brokerageAmount,
      Number(booking_amount) || 0,
      booking_date || agreement_start_date,
      notes ? notes.trim() : null,
    ]);

    const rental = inserted[0];

    // 1. Create Brokerage Record in public.brokerage when brokerageAmount > 0 (supports Owner Direct null agent too)
    if (brokerageAmount > 0 || targetAgentId) {
      const brokBasisLabel =
        cleanBrokerageType === 'months'
          ? `${monthsVal} month${monthsVal === 1 ? '' : 's'} rent`
          : `${pct}%`;
      await query(
        `INSERT INTO public.brokerage (
          rental_id,
          agent_id,
          total_brokerage,
          paid_brokerage,
          brokerage_type,
          brokerage_percentage,
          brokerage_months,
          payment_status,
          notes
        ) VALUES ($1, $2, $3, 0, $4, $5, $6, 'unpaid', $7)`,
        [
          rental.id,
          targetAgentId,
          brokerageAmount,
          cleanBrokerageType,
          pct,
          monthsVal,
          `Brokerage (${brokBasisLabel}) for Rental Agreement #${rental.rental_number} (${tenant_name.trim()})`,
        ]
      );
    }

    // 2. Generate Initial Monthly Rent Payment Record (for the current/start month)
    const startMonth = agreement_start_date.slice(0, 7); // 'YYYY-MM'
    const dueDay = Math.min(28, Number(rent_due_day) || 5);
    const dueDateStr = `${startMonth}-${String(dueDay).padStart(2, '0')}`;

    await query(
      `INSERT INTO public.rent_payments (
        rental_id,
        month_year,
        due_date,
        amount,
        status,
        notes
      ) VALUES ($1, $2, $3, $4, 'pending', 'Monthly rent due')
      ON CONFLICT (rental_id, month_year) DO NOTHING`,
      [rental.id, startMonth, dueDateStr, rentNum]
    );

    // 3. Mark Property as 'rented'
    await query("UPDATE public.properties SET status = 'rented', updated_at = now() WHERE id = $1", [
      property_id,
    ]);

    // 4. Audit Log
    try {
      await query(
        `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_data)
         VALUES ($1, 'create', 'rental', $2, $3)`,
        [auth.userId, rental.id, JSON.stringify(rental)]
      );
    } catch (auditErr) {
      console.warn('Audit log error on rental create:', auditErr);
    }

    return NextResponse.json({ success: true, rental }, { status: 201 });
  } catch (err: unknown) {
    console.error('Error creating rental:', err);
    return NextResponse.json({ error: 'Failed to create rental record' }, { status: 500 });
  }
}
