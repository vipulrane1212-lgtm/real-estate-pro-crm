import { NextResponse } from 'next/server';
import { canUsePrivilege, getAuthContext } from '@/lib/auth/api-auth';
import { findDuplicateLead, normalizePhone } from '@/lib/leads/duplicate-check';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const phone = searchParams.get('phone') || '';
    const excludeLeadId = searchParams.get('exclude_id') || undefined;

    const { last10, normalized } = normalizePhone(phone);
    if (!last10 || last10.length < 10) {
      return NextResponse.json({ isDuplicate: false, duplicateLead: null });
    }

    const duplicateLead = await findDuplicateLead(last10, excludeLeadId);
    const canSeeAllLeads = auth.isSuperAdmin || canUsePrivilege(auth, 'view_all_leads');

    if (duplicateLead && !canSeeAllLeads && duplicateLead.assigned_to !== auth.employeeId) {
      return NextResponse.json({
        isDuplicate: true,
        normalizedPhone: normalized,
        duplicateLead: {
          id: null,
          lead_number: null,
          full_name: 'Registered Client (Another Team Member)',
          phone: normalized,
          source: 'protected',
          status: 'assigned',
          assigned_employee_name: 'Team Member',
          isRestrictedPeerLead: true,
        },
      });
    }

    return NextResponse.json({
      isDuplicate: Boolean(duplicateLead),
      normalizedPhone: normalized,
      duplicateLead,
    });
  } catch (err: unknown) {
    console.error('Error checking duplicate phone:', err);
    return NextResponse.json({ error: 'Failed to check duplicate' }, { status: 500 });
  }
}
