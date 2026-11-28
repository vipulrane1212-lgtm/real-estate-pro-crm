import { NextResponse } from 'next/server';
import { getSession } from './session';
import { createClient } from '@/lib/supabase/server';
import { query } from '@/lib/db';
import {
  CrmModule,
  EmployeePermissions,
  ModulePermission,
  SpecialPrivilegeKey,
  UserRole,
} from '@/lib/supabase/types';
import {
  hasModuleAccess,
  hasSpecialAccess,
  normalizePermissions,
} from './permissions';

export interface AuthContext {
  userId: string;
  email: string;
  role: UserRole;
  employeeId: string | null;
  employeeName: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  permissions: EmployeePermissions;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  // 1. Verify local HMAC-signed session cookie first
  const localSession = await getSession();
  let userId = localSession?.userId;
  let email = localSession?.email || '';

  // 2. Fall back to Supabase Auth if configured and no signed local cookie
  if (!userId) {
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (supabaseUrl && !supabaseUrl.includes('placeholder')) {
        const supabase = await createClient();
        const { data } = await supabase.auth.getUser();
        if (data.user) {
          userId = data.user.id;
          email = data.user.email || '';
        }
      }
    } catch {
      // ignore Supabase fallback error when running locally
    }
  }

  if (!userId) {
    return null;
  }

  // 3. Always resolve authoritative role, active status, and Super Admin permissions from Postgres
  let role: UserRole = 'employee';
  let employeeId: string | null = null;
  let employeeName = email;
  let rawPermissions: EmployeePermissions | null = null;

  try {
    const rows = await query<{
      full_name: string;
      role: UserRole;
      profile_active: boolean;
      employee_id: string | null;
      permissions: EmployeePermissions | null;
      emp_active: boolean | null;
    }>(
      `SELECT 
         p.full_name,
         p.role,
         p.is_active AS profile_active,
         e.id AS employee_id,
         e.permissions,
         e.is_active AS emp_active
       FROM public.profiles p
       LEFT JOIN public.employees e ON e.user_id = p.id
       WHERE p.id = $1
       LIMIT 1`,
      [userId]
    );

    if (!rows.length) {
      return null;
    }

    const row = rows[0];
    if (!row.profile_active || row.emp_active === false) {
      return null;
    }

    role = row.role || 'employee';
    employeeId = row.employee_id || null;
    employeeName = row.full_name || email;
    rawPermissions = row.permissions || null;
  } catch (err) {
    console.error('Error resolving authoritative auth context:', err);
    return null;
  }

  const isSuperAdmin = role === 'super_admin';
  const isAdmin = role === 'super_admin' || role === 'admin';
  const permissions = normalizePermissions(role, rawPermissions);

  return {
    userId,
    email,
    role,
    employeeId,
    employeeName,
    isAdmin,
    isSuperAdmin,
    permissions,
  };
}

export function canAccessModule(
  auth: AuthContext,
  crmModule: CrmModule,
  action: keyof ModulePermission = 'view'
): boolean {
  return hasModuleAccess(auth.role, auth.permissions, crmModule, action);
}

export function canUsePrivilege(
  auth: AuthContext,
  privilege: SpecialPrivilegeKey
): boolean {
  return hasSpecialAccess(auth.role, auth.permissions, privilege);
}

export function forbiddenResponse(message = 'Forbidden: Access restricted by Main Admin') {
  return NextResponse.json({ error: message }, { status: 403 });
}
