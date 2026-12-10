import { NextResponse } from 'next/server';
import { getAuthContext, canUsePrivilege } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import { DashboardActivityItem, DashboardStats, OwnerDashboardFinancials } from '@/lib/supabase/types';
import { shouldIncludeDemo } from '@/lib/db/demo-filter';
import { computeOwnerDashboardFinancials } from '@/lib/payroll/monthly-automation';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const includeDemo = shouldIncludeDemo(request);
    const canSeeTeamStats =
      auth.isSuperAdmin ||
      canUsePrivilege(auth, 'view_all_leads') ||
      canUsePrivilege(auth, 'view_team_analytics');

    const leadDemoCond = includeDemo ? '' : 'AND (is_demo IS FALSE OR is_demo IS NULL)';
    const leadWhereDemo = includeDemo ? '' : 'WHERE (is_demo IS FALSE OR is_demo IS NULL)';
    const followUpDemoCond = includeDemo ? '' : 'AND (is_demo IS FALSE OR is_demo IS NULL)';
    const visitDemoCond = includeDemo ? '' : 'AND (is_demo IS FALSE OR is_demo IS NULL)';
    const dealDemoCond = includeDemo ? '' : 'AND (is_demo IS FALSE OR is_demo IS NULL)';
    const propDemoCond = includeDemo ? '' : 'AND (is_demo IS FALSE OR is_demo IS NULL)';

    let totalLeadsRes,
      newLeadsRes,
      pendingFollowUpsRes,
      siteVisitsTodayRes,
      closedDealsRes,
      leadsBySourceRows,
      recentActivityRows: DashboardActivityItem[];

    const historyDemoCond = includeDemo ? '' : 'AND (lh.is_demo IS FALSE OR lh.is_demo IS NULL)';
    const historyWhereDemo = includeDemo ? '' : 'WHERE (lh.is_demo IS FALSE OR lh.is_demo IS NULL)';

    if (!canSeeTeamStats) {
      const empId = auth.employeeId;
      if (!empId) {
        return NextResponse.json({
          stats: {
            totalLeads: 0,
            newLeads: 0,
            pendingFollowUps: 0,
            siteVisitsToday: 0,
            closedDeals: 0,
            availableProperties: 0,
          },
          leadsBySource: [],
          recentActivity: [],
          includeDemo,
        });
      }

      [
        totalLeadsRes,
        newLeadsRes,
        pendingFollowUpsRes,
        siteVisitsTodayRes,
        closedDealsRes,
        leadsBySourceRows,
        recentActivityRows,
      ] = await Promise.all([
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.leads WHERE assigned_to = $1 ${leadDemoCond}`,
          [empId]
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.leads WHERE assigned_to = $1 AND status = $2 ${leadDemoCond}`,
          [empId, 'new']
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.follow_ups WHERE assigned_to = $1 AND status = $2 ${followUpDemoCond}`,
          [empId, 'pending']
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.site_visits WHERE assigned_to = $1 AND (visit_date AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date ${visitDemoCond}`,
          [empId]
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.deals WHERE employee_id = $1 AND status = $2 ${dealDemoCond}`,
          [empId, 'closed_won']
        ),
        query<{ source: string; count: string }>(
          `SELECT LOWER(source) as source, COUNT(*)::text as count
           FROM public.leads
           WHERE assigned_to = $1 ${leadDemoCond}
           GROUP BY LOWER(source)
           ORDER BY COUNT(*) DESC`,
          [empId]
        ),
        query<DashboardActivityItem>(
          `SELECT lh.id, lh.lead_id, l.full_name as lead_name, lh.action_type, lh.title, lh.description, lh.actor_name, lh.created_at
           FROM public.lead_history lh
           JOIN public.leads l ON lh.lead_id = l.id
           WHERE l.assigned_to = $1 ${historyDemoCond}
           ORDER BY lh.created_at DESC
           LIMIT 10`,
          [empId]
        ),
      ]);
    } else {
      [
        totalLeadsRes,
        newLeadsRes,
        pendingFollowUpsRes,
        siteVisitsTodayRes,
        closedDealsRes,
        leadsBySourceRows,
        recentActivityRows,
      ] = await Promise.all([
        query<{ count: string }>(`SELECT COUNT(*) as count FROM public.leads ${leadWhereDemo}`),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.leads WHERE status = $1 ${leadDemoCond}`,
          ['new']
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.follow_ups WHERE status = $1 ${followUpDemoCond}`,
          ['pending']
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.site_visits WHERE (visit_date AT TIME ZONE 'Asia/Kolkata')::date = (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date ${visitDemoCond}`
        ),
        query<{ count: string }>(
          `SELECT COUNT(*) as count FROM public.deals WHERE status = $1 ${dealDemoCond}`,
          ['closed_won']
        ),
        query<{ source: string; count: string }>(
          `SELECT LOWER(source) as source, COUNT(*)::text as count
           FROM public.leads
           ${leadWhereDemo}
           GROUP BY LOWER(source)
           ORDER BY COUNT(*) DESC`
        ),
        query<DashboardActivityItem>(
          `SELECT lh.id, lh.lead_id, l.full_name as lead_name, lh.action_type, lh.title, lh.description, lh.actor_name, lh.created_at
           FROM public.lead_history lh
           LEFT JOIN public.leads l ON lh.lead_id = l.id
           ${historyWhereDemo}
           ORDER BY lh.created_at DESC
           LIMIT 10`
        ),
      ]);
    }

    const availablePropertiesRes = await query<{ count: string }>(
      `SELECT COUNT(*) as count FROM public.properties WHERE status = $1 ${propDemoCond}`,
      ['available']
    );

    const fuFilter = !canSeeTeamStats && auth.employeeId ? 'AND f.assigned_to = $1' : '';
    const svFilter = !canSeeTeamStats && auth.employeeId ? 'AND v.assigned_to = $1' : '';
    const taskParams = !canSeeTeamStats && auth.employeeId ? [auth.employeeId] : [];

    const [assignedFollowUps, assignedSiteVisits] = await Promise.all([
      query<{
        id: string;
        lead_id: string;
        lead_name: string | null;
        lead_phone: string | null;
        follow_up_type: string;
        scheduled_at: string;
        remarks: string | null;
        assigned_name: string | null;
        is_overdue: boolean;
      }>(
        `SELECT f.id, f.lead_id, l.full_name AS lead_name, l.phone AS lead_phone,
                f.follow_up_type, f.scheduled_at, f.remarks,
                COALESCE(p.full_name, 'Owner (Self)') AS assigned_name,
                (f.scheduled_at < now()) AS is_overdue
         FROM public.follow_ups f
         LEFT JOIN public.leads l ON f.lead_id = l.id
         LEFT JOIN public.employees e ON f.assigned_to = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE f.status = 'pending' ${followUpDemoCond.replace(/is_demo/g, 'f.is_demo')} ${fuFilter}
         ORDER BY f.scheduled_at ASC
         LIMIT 8`,
        taskParams
      ),
      query<{
        id: string;
        lead_id: string;
        lead_name: string | null;
        property_title: string | null;
        visit_date: string;
        assigned_name: string | null;
      }>(
        `SELECT v.id, v.lead_id, l.full_name AS lead_name, pr.title AS property_title,
                v.visit_date, COALESCE(p.full_name, 'Owner (Self)') AS assigned_name
         FROM public.site_visits v
         LEFT JOIN public.leads l ON v.lead_id = l.id
         LEFT JOIN public.properties pr ON v.property_id = pr.id
         LEFT JOIN public.employees e ON v.assigned_to = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE v.status = 'scheduled'
           AND (v.visit_date AT TIME ZONE 'Asia/Kolkata')::date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
           ${visitDemoCond.replace(/is_demo/g, 'v.is_demo')} ${svFilter}
         ORDER BY v.visit_date ASC
         LIMIT 8`,
        taskParams
      ),
    ]);

    let ownerFinancials: OwnerDashboardFinancials | null = null;
    if (auth.isSuperAdmin) {
      try {
        ownerFinancials = await computeOwnerDashboardFinancials(includeDemo);
      } catch (finErr) {
        console.error('Owner financial summary error (non-fatal):', finErr);
      }
    }

    const leadsBySource = leadsBySourceRows.map((r) => ({
      source: r.source,
      count: parseInt(r.count, 10),
    }));

    const stats: DashboardStats = {
      totalLeads: parseInt(totalLeadsRes[0]?.count || '0', 10),
      newLeads: parseInt(newLeadsRes[0]?.count || '0', 10),
      pendingFollowUps: parseInt(pendingFollowUpsRes[0]?.count || '0', 10),
      siteVisitsToday: parseInt(siteVisitsTodayRes[0]?.count || '0', 10),
      closedDeals: parseInt(closedDealsRes[0]?.count || '0', 10),
      availableProperties: parseInt(availablePropertiesRes[0]?.count || '0', 10),
    };

    return NextResponse.json({
      stats,
      leadsBySource,
      recentActivity: recentActivityRows || [],
      assignedFollowUps: assignedFollowUps || [],
      assignedSiteVisits: assignedSiteVisits || [],
      ownerFinancials,
      includeDemo,
    });
  } catch (err: unknown) {
    console.error('Dashboard stats error:', err);
    return NextResponse.json({ error: 'Failed to fetch dashboard metrics' }, { status: 500 });
  }
}
