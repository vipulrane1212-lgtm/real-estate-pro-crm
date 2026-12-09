import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import {
  canAccessModule,
  canUsePrivilege,
  forbiddenResponse,
  getAuthContext,
} from '@/lib/auth/api-auth';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  normalizePermissions,
} from '@/lib/auth/permissions';
import {
  CompensationTier,
  Employee,
  IncentiveMode,
  IncentiveScope,
  Profile,
  UserRole,
} from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const canReadDirectory =
      auth.isSuperAdmin ||
      canAccessModule(auth, 'employees', 'view') ||
      canAccessModule(auth, 'attendance', 'edit') ||
      canUsePrivilege(auth, 'reassign_leads') ||
      canUsePrivilege(auth, 'view_all_leads') ||
      canUsePrivilege(auth, 'view_team_analytics') ||
      canUsePrivilege(auth, 'edit_deals_brokerage');

    if (!canReadDirectory) {
      return forbiddenResponse(
        'Forbidden: Employee directory is restricted by Owner.'
      );
    }

    const { searchParams } = new URL(request.url);
    const includeSuperAdmin = searchParams.get('includeSuperAdmin') === 'true';
    const whereClause = includeSuperAdmin ? '' : "WHERE p.role != 'super_admin'";

    const rows = await query<
      Employee & {
        profile_id: string;
        profile_name: string;
        profile_phone: string | null;
        profile_role: Profile['role'];
        profile_is_active: boolean;
        profile_email: string | null;
      }
    >(`
      SELECT 
        e.id,
        e.user_id,
        e.designation,
        e.joining_date::text,
        e.permissions,
        e.manager_id,
        e.is_active,
        e.compensation_tier,
        e.fixed_salary,
        e.incentive_scope,
        e.incentive_mode,
        e.incentive_threshold,
        e.incentive_block_size,
        e.incentive_percentage,
        e.incentive_block_reward,
        e.is_incentive_percentage_locked,
        e.include_in_payroll,
        e.created_at,
        e.updated_at,
        p.id AS profile_id,
        p.full_name AS profile_name,
        p.phone AS profile_phone,
        p.role AS profile_role,
        p.is_active AS profile_is_active,
        u.email AS profile_email
      FROM public.employees e
      LEFT JOIN public.profiles p ON e.user_id = p.id
      LEFT JOIN auth.users u ON e.user_id = u.id
      ${whereClause}
      ORDER BY CASE WHEN p.role = 'admin' THEN 0 ELSE 1 END, e.created_at DESC
    `);

    const employees: Employee[] = rows.map((r) => {
      const isSelf = r.id === auth.employeeId;
      const canSeeComp = auth.isSuperAdmin || isSelf;

      return {
        id: r.id,
        user_id: r.user_id,
        designation: r.designation,
        joining_date: r.joining_date,
        permissions: auth.isSuperAdmin || isSelf ? normalizePermissions(r.profile_role, r.permissions) : {},
        manager_id: r.manager_id,
        is_active: r.is_active,
        ...(canSeeComp
          ? {
              compensation_tier: r.compensation_tier,
              fixed_salary: Number(r.fixed_salary ?? 0),
              incentive_scope: r.incentive_scope,
              incentive_mode: r.incentive_mode,
              incentive_threshold: Number(r.incentive_threshold ?? 0),
              incentive_block_size: Number(r.incentive_block_size ?? 0),
              incentive_percentage: Number(r.incentive_percentage ?? 0),
              incentive_block_reward:
                r.incentive_block_reward !== null && r.incentive_block_reward !== undefined
                  ? Number(r.incentive_block_reward)
                  : null,
              is_incentive_percentage_locked: Boolean(r.is_incentive_percentage_locked),
              include_in_payroll: r.include_in_payroll !== false,
            }
          : {}),
        created_at: r.created_at,
        updated_at: r.updated_at,
        profile: {
          id: r.profile_id,
          full_name: r.profile_name,
          phone: r.profile_phone,
          email: r.profile_email,
          role: r.profile_role,
          is_active: r.profile_is_active,
          created_at: r.created_at,
          updated_at: r.updated_at,
        },
      };
    });

    return NextResponse.json({ employees, isSuperAdmin: auth.isSuperAdmin });
  } catch (err: unknown) {
    console.error('Employees GET error:', err);
    return NextResponse.json({ error: 'Failed to fetch employees' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Only Owner (Super Admin) can create staff accounts and set salaries.'
      );
    }

    const body = await request.json();
    const {
      email,
      password,
      fullName,
      phone,
      designation,
      joiningDate,
      managerId,
      permissions,
      role: requestedRole = 'employee',
      compensationTier = 'field_option_a',
      fixedSalary = 10000,
      incentiveScope = 'individual',
      incentiveMode = 'percentage_above_threshold',
      incentiveThreshold = 50000,
      incentiveBlockSize = 0,
      incentivePercentage = 10,
      incentiveBlockReward = null,
      isIncentivePercentageLocked = true,
      includeInPayroll = true,
    } = body as {
      email?: string;
      password?: string;
      fullName?: string;
      phone?: string;
      designation?: string;
      joiningDate?: string;
      managerId?: string | null;
      permissions?: Employee['permissions'];
      role?: UserRole;
      compensationTier?: CompensationTier;
      fixedSalary?: number;
      incentiveScope?: IncentiveScope;
      incentiveMode?: IncentiveMode;
      incentiveThreshold?: number;
      incentiveBlockSize?: number;
      incentivePercentage?: number;
      incentiveBlockReward?: number | null;
      isIncentivePercentageLocked?: boolean;
      includeInPayroll?: boolean;
    };

    if (!email || !password || !fullName || !designation) {
      return NextResponse.json(
        { error: 'Email, password, full name, and designation are required' },
        { status: 400 }
      );
    }

    // "Only One God": never allow creating additional super_admin accounts via API
    const empRole: 'admin' | 'employee' =
      requestedRole === 'admin' ? 'admin' : 'employee';

    const cleanPermissions = normalizePermissions(
      empRole,
      permissions || DEFAULT_EMPLOYEE_PERMISSIONS
    );

    const userRes = await query<{ id: string }>(
      `INSERT INTO auth.users (email, encrypted_password, raw_user_meta_data)
       VALUES ($1, crypt($2, gen_salt('bf')), $3)
       ON CONFLICT (email) DO UPDATE SET encrypted_password = crypt($2, gen_salt('bf'))
       RETURNING id`,
      [
        email.toLowerCase().trim(),
        password,
        JSON.stringify({ full_name: fullName.trim(), phone, role: empRole }),
      ]
    );

    const newUserId = userRes[0].id;

    await query(
      `INSERT INTO public.profiles (id, full_name, phone, role, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (id) DO UPDATE SET full_name = $2, phone = $3, role = $4, is_active = true`,
      [newUserId, fullName.trim(), phone || null, empRole]
    );

    const empRes = await query<Employee>(
      `INSERT INTO public.employees (
         user_id, designation, joining_date, manager_id, permissions, is_active,
         compensation_tier, fixed_salary, incentive_scope, incentive_mode,
         incentive_threshold, incentive_block_size, incentive_percentage,
         incentive_block_reward, is_incentive_percentage_locked, include_in_payroll
       )
       VALUES ($1, $2, $3, $4, $5, true, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       ON CONFLICT (user_id) DO UPDATE SET
         designation = EXCLUDED.designation,
         joining_date = EXCLUDED.joining_date,
         manager_id = EXCLUDED.manager_id,
         permissions = EXCLUDED.permissions,
         compensation_tier = EXCLUDED.compensation_tier,
         fixed_salary = EXCLUDED.fixed_salary,
         incentive_scope = EXCLUDED.incentive_scope,
         incentive_mode = EXCLUDED.incentive_mode,
         incentive_threshold = EXCLUDED.incentive_threshold,
         incentive_block_size = EXCLUDED.incentive_block_size,
         incentive_percentage = EXCLUDED.incentive_percentage,
         incentive_block_reward = EXCLUDED.incentive_block_reward,
         is_incentive_percentage_locked = EXCLUDED.is_incentive_percentage_locked,
         include_in_payroll = EXCLUDED.include_in_payroll,
         is_active = true
       RETURNING *`,
      [
        newUserId,
        designation.trim(),
        joiningDate || new Date().toISOString().split('T')[0],
        managerId || null,
        JSON.stringify(cleanPermissions),
        compensationTier,
        Math.max(0, Number(fixedSalary) || 0),
        incentiveScope,
        incentiveMode,
        Math.max(0, Number(incentiveThreshold) || 0),
        Math.max(0, Number(incentiveBlockSize) || 0),
        Math.max(0, Number(incentivePercentage) || 0),
        incentiveBlockReward !== null && incentiveBlockReward !== undefined && Number(incentiveBlockReward) > 0
          ? Number(incentiveBlockReward)
          : null,
        Boolean(isIncentivePercentageLocked),
        includeInPayroll !== false,
      ]
    );

    const newEmployee = empRes[0];
    newEmployee.profile = {
      id: newUserId,
      full_name: fullName.trim(),
      phone: phone || null,
      email: email.toLowerCase().trim(),
      role: empRole,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await query(
      `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, new_data)
       VALUES ($1, 'CREATE_EMPLOYEE', 'employee', $2, $3)`,
      [
        auth.userId,
        newEmployee.id,
        JSON.stringify({
          email: email.toLowerCase().trim(),
          role: empRole,
          fixedSalary,
          compensationTier,
          incentiveThreshold,
          incentivePercentage,
        }),
      ]
    );

    return NextResponse.json({ success: true, employee: newEmployee }, { status: 201 });
  } catch (err: unknown) {
    console.error('Employees POST error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create employee' },
      { status: 500 }
    );
  }
}
