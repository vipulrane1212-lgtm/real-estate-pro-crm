import { NextResponse } from 'next/server';
import { forbiddenResponse, getAuthContext } from '@/lib/auth/api-auth';
import { query } from '@/lib/db';
import * as XLSX from 'xlsx';

export const dynamic = 'force-dynamic';

function addSheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: Record<string, unknown>[],
  emptyLabel: string
) {
  const safeName = name.slice(0, 31);
  const ws = XLSX.utils.json_to_sheet(
    rows.length > 0 ? rows : [{ Info: emptyLabel }]
  );
  XLSX.utils.book_append_sheet(workbook, ws, safeName);
}

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!auth.isSuperAdmin) {
      return forbiddenResponse('Forbidden: Full CRM data export is restricted to Owner (Super Admin).');
    }

    const [
      leads,
      properties,
      rentals,
      deals,
      brokerage,
      followUps,
      siteVisits,
      calls,
      attendance,
      expenses,
      employees,
      payroll,
    ] = await Promise.all([
      query<Record<string, unknown>>(
        `SELECT l.lead_number AS "Lead #", l.full_name AS "Client Name", l.phone AS "Phone",
                COALESCE(l.email, '') AS "Email",
                UPPER(ARRAY_TO_STRING(COALESCE(l.lead_types, ARRAY[COALESCE(NULLIF(l.lead_type, ''), 'buy')]::text[]), ', ')) AS "Type",
                UPPER(l.status::text) AS "Status", COALESCE(l.source, '') AS "Source",
                COALESCE(l.location, l.preferred_location, '') AS "Location",
                l.budget_min AS "Budget Min", l.budget_max AS "Budget Max",
                COALESCE(l.requirement, '') AS "Requirement", COALESCE(l.remarks, '') AS "Remarks",
                COALESCE(p.full_name, 'Unassigned') AS "Assigned To",
                TO_CHAR(l.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') AS "Created At"
         FROM public.leads l
         LEFT JOIN public.employees e ON l.assigned_to = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (l.is_demo IS FALSE OR l.is_demo IS NULL)
         ORDER BY l.created_at DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT COALESCE(pr.property_code, '') AS "Property Code", pr.title AS "Title",
                UPPER(pr.listing_type::text) AS "Listing Type", UPPER(pr.property_type::text) AS "Property Type",
                UPPER(pr.status::text) AS "Status", pr.price AS "Price",
                COALESCE(pr.location, '') AS "Location", COALESCE(pr.city, '') AS "City",
                COALESCE(pr.size_sqft::text, '') AS "Size SqFt",
                COALESCE(pr.owner_name, '') AS "Owner Name", COALESCE(pr.owner_phone, '') AS "Owner Phone",
                COALESCE(pr.off_crm_agent_name, '') AS "Off-CRM Agent Name",
                COALESCE(pr.off_crm_agent_phone, '') AS "Off-CRM Agent Phone",
                TO_CHAR(pr.created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') AS "Created At"
         FROM public.properties pr
         WHERE (pr.is_demo IS FALSE OR pr.is_demo IS NULL)
         ORDER BY pr.created_at DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT r.rental_number AS "Rental #", COALESCE(pr.title, '') AS "Property",
                r.tenant_name AS "Tenant Name", r.tenant_phone AS "Tenant Phone",
                COALESCE(r.owner_name, '') AS "Owner Name", COALESCE(r.owner_phone, '') AS "Owner Phone",
                COALESCE(r.off_crm_broker_name, '') AS "Off-CRM Broker",
                COALESCE(r.off_crm_broker_phone, '') AS "Off-CRM Broker Phone",
                r.monthly_rent AS "Monthly Rent", r.deposit_amount AS "Deposit",
                COALESCE(r.brokerage_type, 'percentage') AS "Brokerage Mode",
                r.brokerage_months AS "Brokerage Months", r.brokerage_percentage AS "Brokerage %",
                r.brokerage_amount AS "Brokerage Amount",
                TO_CHAR(r.agreement_start_date, 'YYYY-MM-DD') AS "Start Date",
                TO_CHAR(r.agreement_end_date, 'YYYY-MM-DD') AS "End Date",
                UPPER(r.status::text) AS "Status",
                COALESCE(p.full_name, 'Owner Direct') AS "Agent"
         FROM public.rentals r
         LEFT JOIN public.properties pr ON r.property_id = pr.id
         LEFT JOIN public.employees e ON r.agent_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (r.is_demo IS FALSE OR r.is_demo IS NULL)
         ORDER BY r.agreement_start_date DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT d.deal_number AS "Deal #", COALESCE(l.full_name, '') AS "Client",
                COALESCE(pr.title, '') AS "Property", d.deal_value AS "Deal Value",
                d.brokerage_percentage AS "Brokerage %", d.commission_amount AS "Commission Amount",
                UPPER(d.status::text) AS "Status",
                COALESCE(p.full_name, 'Owner Direct') AS "Closing Agent",
                TO_CHAR(d.closed_date, 'YYYY-MM-DD') AS "Closed Date"
         FROM public.deals d
         LEFT JOIN public.leads l ON d.lead_id = l.id
         LEFT JOIN public.properties pr ON d.property_id = pr.id
         LEFT JOIN public.employees e ON d.employee_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (d.is_demo IS FALSE OR d.is_demo IS NULL)
         ORDER BY d.created_at DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT COALESCE(pr.title, '') AS "Property",
                COALESCE(l.full_name, r.tenant_name, '') AS "Client / Tenant",
                b.total_brokerage AS "Total Brokerage",
                COALESCE(b.paid_brokerage, 0) AS "Received Amount",
                COALESCE(b.pending_brokerage, b.total_brokerage - COALESCE(b.paid_brokerage, 0)) AS "Pending Amount",
                UPPER(COALESCE(b.payment_status, 'unpaid')) AS "Status",
                TO_CHAR(b.payment_date, 'YYYY-MM-DD') AS "Last Received Date",
                COALESCE(p.full_name, 'Owner Direct') AS "Agent"
         FROM public.brokerage b
         LEFT JOIN public.deals d ON b.deal_id = d.id
         LEFT JOIN public.rentals r ON b.rental_id = r.id
         LEFT JOIN public.leads l ON d.lead_id = l.id
         LEFT JOIN public.properties pr ON COALESCE(d.property_id, r.property_id) = pr.id
         LEFT JOIN public.employees e ON b.agent_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (b.is_demo IS FALSE OR b.is_demo IS NULL)
         ORDER BY b.created_at DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT COALESCE(l.full_name, '') AS "Lead", COALESCE(l.phone, '') AS "Phone",
                TO_CHAR(f.scheduled_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') AS "Scheduled At",
                UPPER(f.status::text) AS "Status", COALESCE(f.remarks, '') AS "Remarks",
                COALESCE(p.full_name, '') AS "Assigned To"
         FROM public.follow_ups f
         LEFT JOIN public.leads l ON f.lead_id = l.id
         LEFT JOIN public.employees e ON f.assigned_to = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (f.is_demo IS FALSE OR f.is_demo IS NULL)
         ORDER BY f.scheduled_at DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT COALESCE(l.full_name, '') AS "Client", COALESCE(pr.title, '') AS "Property",
                TO_CHAR(sv.visit_date, 'YYYY-MM-DD') AS "Visit Date",
                UPPER(sv.status::text) AS "Status", COALESCE(sv.feedback, '') AS "Feedback",
                COALESCE(sv.outcome_note, '') AS "Notes", COALESCE(p.full_name, '') AS "Agent"
         FROM public.site_visits sv
         LEFT JOIN public.leads l ON sv.lead_id = l.id
         LEFT JOIN public.properties pr ON sv.property_id = pr.id
         LEFT JOIN public.employees e ON sv.assigned_to = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (sv.is_demo IS FALSE OR sv.is_demo IS NULL)
         ORDER BY sv.visit_date DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT COALESCE(l.full_name, c.client_phone, '') AS "Lead / Number",
                UPPER(COALESCE(c.call_type::text, '')) AS "Direction",
                c.duration_seconds AS "Duration (sec)",
                COALESCE(c.outcome, '') AS "Outcome", COALESCE(c.notes, '') AS "Notes",
                COALESCE(p.full_name, '') AS "Agent",
                TO_CHAR(c.call_time AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI') AS "Call Time"
         FROM public.calls c
         LEFT JOIN public.leads l ON c.lead_id = l.id
         LEFT JOIN public.employees e ON c.employee_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (c.is_demo IS FALSE OR c.is_demo IS NULL)
         ORDER BY c.call_time DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT TO_CHAR(a.date, 'YYYY-MM-DD') AS "Date",
                COALESCE(p.full_name, '') AS "Employee",
                UPPER(a.status::text) AS "Status",
                TO_CHAR(a.check_in AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') AS "Check In (IST)",
                TO_CHAR(a.check_out AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') AS "Check Out (IST)",
                CASE WHEN a.is_late THEN 'YES' ELSE 'NO' END AS "Late",
                CASE WHEN a.is_early_leave THEN 'YES' ELSE 'NO' END AS "Early Leave",
                COALESCE(a.check_in_address, '') AS "Check-In Location"
         FROM public.attendance a
         LEFT JOIN public.employees e ON a.employee_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (a.is_demo IS FALSE OR a.is_demo IS NULL)
         ORDER BY a.date DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT TO_CHAR(ex.expense_date, 'YYYY-MM-DD') AS "Date",
                COALESCE(ex.headline, ex.title, '') AS "Headline",
                ex.amount AS "Amount", COALESCE(ex.paid_to, '') AS "Paid To",
                COALESCE(ex.notes, '') AS "Notes", COALESCE(p.full_name, 'Owner') AS "Added By"
         FROM public.expenses ex
         LEFT JOIN public.employees e ON ex.employee_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (ex.is_demo IS FALSE OR ex.is_demo IS NULL)
         ORDER BY ex.expense_date DESC`
      ),
      query<Record<string, unknown>>(
        `SELECT p.full_name AS "Full Name", u.email AS "Email", COALESCE(p.phone, '') AS "Phone",
                e.designation AS "Designation", UPPER(p.role::text) AS "Role",
                TO_CHAR(e.joining_date, 'YYYY-MM-DD') AS "Joining Date",
                e.fixed_salary AS "Fixed Salary", e.incentive_scope AS "Scope",
                e.incentive_mode AS "Incentive Mode", e.incentive_threshold AS "Exempt Threshold",
                e.incentive_percentage AS "Rate %",
                CASE WHEN e.enable_attendance_deduction THEN 'YES' ELSE 'NO' END AS "Late/Early Deduct Opt-In",
                CASE WHEN e.is_active THEN 'ACTIVE' ELSE 'INACTIVE' END AS "Status"
         FROM public.employees e
         JOIN public.profiles p ON e.user_id = p.id
         JOIN auth.users u ON e.user_id = u.id
         ORDER BY p.full_name ASC`
      ),
      query<Record<string, unknown>>(
        `SELECT msr.month_year AS "Month", COALESCE(p.full_name, '') AS "Employee",
                msr.fixed_salary AS "Fixed Salary",
                msr.applicable_business AS "Applicable Business",
                msr.incentive_amount AS "Incentive",
                msr.attendance_deduction_amount AS "Attendance Deduction",
                msr.bonus_adjustment AS "Bonus/Adjustment",
                msr.final_total_amount AS "Final Payout",
                UPPER(msr.status) AS "Status",
                TO_CHAR(msr.paid_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH12:MI AM') AS "Paid Date (IST)"
         FROM public.monthly_salary_records msr
         LEFT JOIN public.employees e ON msr.employee_id = e.id
         LEFT JOIN public.profiles p ON e.user_id = p.id
         WHERE (msr.is_demo IS FALSE OR msr.is_demo IS NULL)
         ORDER BY msr.month_year DESC, p.full_name ASC`
      ),
    ]);

    const workbook = XLSX.utils.book_new();
    addSheet(workbook, 'Leads', leads, 'No leads recorded');
    addSheet(workbook, 'Properties', properties, 'No properties recorded');
    addSheet(workbook, 'Rentals & Agreements', rentals, 'No rentals recorded');
    addSheet(workbook, 'Deals', deals, 'No deals recorded');
    addSheet(workbook, 'Brokerage Ledger', brokerage, 'No brokerage records');
    addSheet(workbook, 'Follow-Ups', followUps, 'No follow-ups recorded');
    addSheet(workbook, 'Site Visits', siteVisits, 'No site visits recorded');
    addSheet(workbook, 'Calls', calls, 'No calls recorded');
    addSheet(workbook, 'Attendance', attendance, 'No attendance records');
    addSheet(workbook, 'Expenses', expenses, 'No expenses recorded');
    addSheet(workbook, 'Employees', employees, 'No employees recorded');
    addSheet(workbook, 'Payroll History', payroll, 'No payroll records');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const todayStr = new Date().toISOString().split('T')[0];

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="Diksha_CRM_Full_Backup_${todayStr}.xlsx"`,
      },
    });
  } catch (err: unknown) {
    console.error('Owner full export error:', err);
    return NextResponse.json({ error: 'Failed to generate full CRM export' }, { status: 500 });
  }
}
