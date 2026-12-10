import { NextResponse } from 'next/server';
import { canUsePrivilege, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { Lead } from '@/lib/supabase/types';
import { findDuplicateLead, normalizePhone } from '@/lib/leads/duplicate-check';
import { normalizeLeadType, normalizeLeadTypes } from '@/lib/leads/lead-types';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import { createEmployeeNotification } from '@/lib/notifications/create-notification';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status') || '';
    const type = searchParams.get('type') || '';
    const location = searchParams.get('location') || '';
    const assignedTo = searchParams.get('assigned_to') || '';
    const source = searchParams.get('source') || '';
    const demo = searchParams.get('demo') || 'all'; // 'all', 'real', 'only'
    const sortBy = searchParams.get('sort_by') || 'newest';

    const canSeeAllLeads = auth.isSuperAdmin || canUsePrivilege(auth, 'view_all_leads');

    const conditions: string[] = [];
    const params: unknown[] = [];

    // Role & Special Permission isolation: Default sees ONLY assigned leads
    if (!canSeeAllLeads) {
      if (!auth.employeeId) {
        return NextResponse.json({ leads: [], assignedCounts: {}, sourceCounts: {} });
      }
      params.push(auth.employeeId);
      conditions.push(`l.assigned_to = $${params.length}`);
    } else if (assignedTo) {
      if (assignedTo === 'unassigned') {
        conditions.push(`l.assigned_to IS NULL`);
      } else if (assignedTo !== 'all') {
        params.push(assignedTo);
        conditions.push(`l.assigned_to = $${params.length}`);
      }
    }

    // Source filter (including 'unassigned' tab support)
    if (source && source !== 'all') {
      if (source === 'unassigned') {
        conditions.push(`l.assigned_to IS NULL`);
      } else {
        params.push(source.toLowerCase());
        conditions.push(`LOWER(l.source) = $${params.length}`);
      }
    }

    // Demo filter (respects global cookie/header or query param)
    const includeDemo = shouldIncludeDemo(request);
    if (demo === 'real' || (!includeDemo && demo !== 'only')) {
      conditions.push(`(l.is_demo IS FALSE OR l.is_demo IS NULL)`);
    } else if (demo === 'only') {
      conditions.push(`l.is_demo IS TRUE`);
    }

    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`l.status = $${params.length}`);
    }

    if (type && type !== 'all') {
      params.push(normalizeLeadType(type));
      conditions.push(`($${params.length} = ANY(COALESCE(l.lead_types, ARRAY[l.lead_type]::text[])) OR l.lead_type = $${params.length})`);
    }

    if (location && location !== 'all') {
      params.push(`%${location}%`);
      conditions.push(`(l.location ILIKE $${params.length} OR l.preferred_location ILIKE $${params.length})`);
    }

    if (search) {
      params.push(`%${search}%`);
      const searchIndex = params.length;
      conditions.push(
        `(l.full_name ILIKE $${searchIndex} OR l.phone ILIKE $${searchIndex} OR l.email ILIKE $${searchIndex} OR l.location ILIKE $${searchIndex} OR l.requirement ILIKE $${searchIndex} OR l.source_detail ILIKE $${searchIndex})`
      );
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Determine sorting
    let orderClause = 'ORDER BY l.created_at DESC';
    if (sortBy === 'oldest') {
      orderClause = 'ORDER BY l.created_at ASC';
    } else if (sortBy === 'source') {
      orderClause = 'ORDER BY l.source ASC, l.created_at DESC';
    } else if (sortBy === 'name') {
      orderClause = 'ORDER BY l.full_name ASC';
    } else if (sortBy === 'budget_desc') {
      orderClause = 'ORDER BY COALESCE(l.budget_max, l.budget_min, 0) DESC';
    }

    const sql = `
      SELECT 
        l.id,
        l.lead_number,
        l.full_name,
        l.email,
        l.phone,
        l.alternate_phone,
        l.status,
        l.source,
        l.source_detail,
        l.is_demo,
        l.lead_type,
        COALESCE(l.lead_types, ARRAY[COALESCE(NULLIF(l.lead_type, ''), 'buy')]::text[]) as lead_types,
        l.budget_min,
        l.budget_max,
        l.property_type,
        COALESCE(l.location, l.preferred_location) as location,
        l.preferred_location,
        l.requirement,
        l.remarks,
        l.assigned_to,
        l.created_by,
        l.created_at,
        l.updated_at,
        json_build_object(
          'id', e.id,
          'designation', e.designation,
          'profile', json_build_object(
            'full_name', p.full_name,
            'phone', p.phone
          )
        ) as assigned_employee
      FROM public.leads l
      LEFT JOIN public.employees e ON l.assigned_to = e.id
      LEFT JOIN public.profiles p ON e.user_id = p.id
      ${whereClause}
      ${orderClause}
    `;

    const rows = await query<Lead>(sql, params);

    // Compute assigned counts and source counts respecting strict user isolation
    const countConds: string[] = [];
    const countParams: unknown[] = [];
    if (demo === 'real' || (!includeDemo && demo !== 'only')) {
      countConds.push(`(l.is_demo IS FALSE OR l.is_demo IS NULL)`);
    } else if (demo === 'only') {
      countConds.push(`l.is_demo IS TRUE`);
    }
    if (!canSeeAllLeads && auth.employeeId) {
      countParams.push(auth.employeeId);
      countConds.push(`l.assigned_to = $${countParams.length}`);
    }
    const countWhereClause = countConds.length > 0 ? `WHERE ${countConds.join(' AND ')}` : '';

    const [assignedCountsRows, sourceCountsRows] = await Promise.all([
      canSeeAllLeads
        ? query<{ assigned_to: string | null; count: string }>(
            `SELECT l.assigned_to::text, COUNT(*)::text as count
             FROM public.leads l
             ${countWhereClause}
             GROUP BY l.assigned_to`,
            countParams
          )
        : Promise.resolve([
            { assigned_to: auth.employeeId, count: String(rows.length) },
          ]),
      query<{ source: string; count: string }>(
        `SELECT LOWER(l.source) as source, COUNT(*)::text as count
         FROM public.leads l
         ${countWhereClause}
         GROUP BY LOWER(l.source)`,
        countParams
      ),
    ]);

    const assignedCounts: Record<string, number> = {};
    let unassignedCount = 0;
    let totalAssignedLeads = 0;

    assignedCountsRows.forEach((r) => {
      const c = parseInt(r.count, 10);
      totalAssignedLeads += c;
      if (!r.assigned_to) {
        unassignedCount = c;
      } else {
        assignedCounts[r.assigned_to] = c;
      }
    });

    const sourceCounts: Record<string, number> = {};
    sourceCountsRows.forEach((r) => {
      sourceCounts[r.source] = parseInt(r.count, 10);
    });

    // Clean up empty assigned_employee json if unassigned
    const leads = rows.map((row) => ({
      ...row,
      budget_min: row.budget_min ? Number(row.budget_min) : null,
      budget_max: row.budget_max ? Number(row.budget_max) : null,
      assigned_employee: row.assigned_to ? row.assigned_employee : null,
    }));

    return NextResponse.json({
      leads,
      assignedCounts: canSeeAllLeads
        ? {
            ...assignedCounts,
            unassigned: unassignedCount,
            total: totalAssignedLeads,
          }
        : {
            ...assignedCounts,
            total: totalAssignedLeads,
          },
      sourceCounts,
    });
  } catch (err: unknown) {
    console.error('Error fetching leads:', err);
    return NextResponse.json({ error: 'Failed to fetch leads' }, { status: 500 });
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
      full_name,
      phone,
      email,
      alternate_phone,
      lead_type = 'buy',
      lead_types,
      status = 'new',
      source = 'manual',
      source_detail,
      is_demo = false,
      allow_duplicate = false,
      budget_min,
      budget_max,
      property_type,
      location,
      requirement,
      remarks,
      assigned_to,
    } = body;

    // Validation
    if (!full_name || typeof full_name !== 'string' || !full_name.trim()) {
      return NextResponse.json({ error: 'Client name is required' }, { status: 400 });
    }

    if (!phone || typeof phone !== 'string' || !phone.trim() || phone.trim().length < 7) {
      return NextResponse.json({ error: 'A valid mobile number is required' }, { status: 400 });
    }

    // Duplicate Check by Phone (redact peer info if unprivileged employee)
    const duplicate = await findDuplicateLead(phone);
    const canViewAllDupes = auth.isSuperAdmin || canUsePrivilege(auth, 'view_all_leads');
    if (duplicate && allow_duplicate !== true) {
      const isPeerLead = !canViewAllDupes && duplicate.assigned_to !== auth.employeeId;
      return NextResponse.json(
        {
          error: 'Possible duplicate lead detected with phone number',
          is_duplicate: true,
          duplicate_lead: isPeerLead
            ? {
                id: null,
                full_name: 'Registered Client (Another Team Member)',
                phone: phone,
                isRestrictedPeerLead: true,
              }
            : duplicate,
        },
        { status: 409 }
      );
    }

    // Determine assigned employee (non-privileged employees can only create leads under self)
    const canReassign = auth.isSuperAdmin || canUsePrivilege(auth, 'reassign_leads');
    const canSeeAllLeads = auth.isSuperAdmin || canUsePrivilege(auth, 'view_all_leads');
    const requestedAssignee =
      typeof assigned_to === 'string' && assigned_to.trim() ? assigned_to.trim() : null;
    const targetAssignedTo = canReassign
      ? requestedAssignee || (!canSeeAllLeads ? auth.employeeId : null)
      : auth.employeeId;
    const normalizedLeadTypes = normalizeLeadTypes(lead_types, lead_type);
    const normalizedLeadType = normalizedLeadTypes[0] || 'buy';

    // Normalized phone
    const { normalized } = normalizePhone(phone);
    const finalPhone = normalized || phone.trim();

    const insertSql = `
      INSERT INTO public.leads (
        full_name,
        email,
        phone,
        alternate_phone,
        lead_type,
        lead_types,
        status,
        source,
        source_detail,
        is_demo,
        budget_min,
        budget_max,
        property_type,
        location,
        preferred_location,
        requirement,
        remarks,
        assigned_to,
        created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING *
    `;

    const inserted = await query<Lead>(insertSql, [
      full_name.trim(),
      email?.trim() || null,
      finalPhone,
      alternate_phone?.trim() || null,
      normalizedLeadType,
      normalizedLeadTypes,
      status || 'new',
      source || 'manual',
      source_detail?.trim() || null,
      Boolean(is_demo),
      budget_min ? Number(budget_min) : null,
      budget_max ? Number(budget_max) : null,
      property_type || null,
      location?.trim() || null,
      location?.trim() || null,
      requirement?.trim() || null,
      remarks?.trim() || null,
      targetAssignedTo,
      auth.userId,
    ]);

    const lead = inserted[0];

    if (lead && targetAssignedTo) {
      await createEmployeeNotification({
        employeeId: targetAssignedTo,
        actorUserId: auth.userId,
        type: 'lead_assigned',
        title: `New Lead Assigned: ${lead.full_name}`,
        message: `${lead.phone}${lead.location ? ` • ${lead.location}` : ''} assigned by ${auth.employeeName}.`,
        linkUrl: '/leads',
        entityId: lead.id,
      });
    }

    // Log to lead_history
    if (lead) {
      await query(
        `INSERT INTO public.lead_history (lead_id, actor_id, actor_name, action_type, title, description, details, is_demo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          lead.id,
          auth.userId,
          auth.employeeName,
          'created',
          'Lead Created',
          duplicate && allow_duplicate
            ? `New enquiry registered for ${lead.full_name} (${lead.phone}) from ${lead.source} [Duplicate confirmed by agent].`
            : `New enquiry registered for ${lead.full_name} (${lead.phone}) from ${lead.source}.`,
          JSON.stringify({ lead_type, status, source, source_detail, budget_min, budget_max, location, is_demo }),
          Boolean(is_demo),
        ]
      );
    }

    return NextResponse.json({ lead }, { status: 201 });
  } catch (err: unknown) {
    console.error('Error creating lead:', err);
    return NextResponse.json({ error: 'Failed to create lead' }, { status: 500 });
  }
}
