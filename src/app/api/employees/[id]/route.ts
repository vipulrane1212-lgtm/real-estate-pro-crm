import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { forbiddenResponse, getAuthContext } from '@/lib/auth/api-auth';
import { normalizePermissions } from '@/lib/auth/permissions';
import {
  CompensationTier,
  Employee,
  IncentiveMode,
  IncentiveScope,
  UserRole,
} from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!auth.isSuperAdmin) {
      return forbiddenResponse(
        'Forbidden: Only Main Admin (Super Admin) can alter employee roles, permissions, status, or salaries.'
      );
    }

    const body = await request.json();
    const {
      isActive,
      is_active,
      designation,
      permissions,
      managerId,
      role: requestedRole,
      compensationTier,
      fixedSalary,
      incentiveScope,
      incentiveMode,
      incentiveThreshold,
      incentiveBlockSize,
      incentivePercentage,
      incentiveBlockReward,
      isIncentivePercentageLocked,
      includeInPayroll,
    } = body as {
      isActive?: boolean;
      is_active?: boolean;
      designation?: string;
      permissions?: Employee['permissions'];
      managerId?: string | null;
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

    const existingRows = await query<Employee & { profile_role: UserRole }>(
      `SELECT e.*, p.role AS profile_role
       FROM public.employees e
       JOIN public.profiles p ON e.user_id = p.id
       WHERE e.id = $1`,
      [id]
    );
    if (!existingRows.length) {
      return NextResponse.json({ error: 'Employee not found' }, { status: 404 });
    }

    const emp = existingRows[0];
    const activeVal =
      typeof isActive === 'boolean'
        ? isActive
        : typeof is_active === 'boolean'
        ? is_active
        : undefined;

    // Prevent deactivating own Super Admin account
    if (emp.profile_role === 'super_admin' && activeVal === false) {
      return NextResponse.json(
        { error: 'Main Super Admin account cannot be deactivated.' },
        { status: 400 }
      );
    }

    // "Only One God": super_admin keeps super_admin role; others can only be 'admin' or 'employee'
    let nextRole: UserRole = emp.profile_role;
    if (requestedRole && emp.profile_role !== 'super_admin') {
      nextRole = requestedRole === 'admin' ? 'admin' : 'employee';
    }

    const newActive = typeof activeVal === 'boolean' ? activeVal : emp.is_active;
    const newDesignation = designation !== undefined ? designation.trim() : emp.designation;
    const newManager = managerId !== undefined ? managerId : emp.manager_id;
    const newPermissions =
      permissions !== undefined
        ? normalizePermissions(nextRole, permissions)
        : normalizePermissions(nextRole, emp.permissions);

    const newCompTier = compensationTier ?? emp.compensation_tier ?? 'field_staff';
    const newFixedSalary =
      fixedSalary !== undefined ? Math.max(0, Number(fixedSalary)) : Number(emp.fixed_salary ?? 12000);
    const newScope = incentiveScope ?? emp.incentive_scope ?? 'individual';
    const newMode = incentiveMode ?? emp.incentive_mode ?? 'percentage_above_threshold';
    const newThreshold =
      incentiveThreshold !== undefined
        ? Math.max(0, Number(incentiveThreshold))
        : Number(emp.incentive_threshold ?? 50000);
    const newBlockSize =
      incentiveBlockSize !== undefined
        ? Math.max(0, Number(incentiveBlockSize))
        : Number(emp.incentive_block_size ?? 100000);
    const newPercentage =
      incentivePercentage !== undefined
        ? Math.max(0, Number(incentivePercentage))
        : Number(emp.incentive_percentage ?? 10);
    const newBlockReward =
      incentiveBlockReward === null
        ? null
        : incentiveBlockReward !== undefined
        ? Math.max(0, Number(incentiveBlockReward))
        : emp.incentive_block_reward ?? null;
    const newLocked =
      typeof isIncentivePercentageLocked === 'boolean'
        ? isIncentivePercentageLocked
        : Boolean(emp.is_incentive_percentage_locked);
    const newIncludePayroll =
      typeof includeInPayroll === 'boolean' ? includeInPayroll : emp.include_in_payroll !== false;

    const updated = await query<Employee>(
      `UPDATE public.employees
       SET
         is_active = $1,
         designation = $2,
         permissions = $3,
         manager_id = $4,
         compensation_tier = $5,
         fixed_salary = $6,
         incentive_scope = $7,
         incentive_mode = $8,
         incentive_threshold = $9,
         incentive_block_size = $10,
         incentive_percentage = $11,
         incentive_block_reward = $12,
         is_incentive_percentage_locked = $13,
         include_in_payroll = $14,
         updated_at = now()
       WHERE id = $15
       RETURNING *`,
      [
        newActive,
        newDesignation,
        JSON.stringify(newPermissions),
        newManager,
        newCompTier,
        newFixedSalary,
        newScope,
        newMode,
        newThreshold,
        newBlockSize,
        newPercentage,
        newBlockReward,
        newLocked,
        newIncludePayroll,
        id,
      ]
    );

    if (typeof activeVal === 'boolean' || nextRole !== emp.profile_role) {
      await query(
        `UPDATE public.profiles
         SET is_active = $1, role = $2, updated_at = now()
         WHERE id = $3`,
        [newActive, nextRole, emp.user_id]
      );
    }

    await query(
      `INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
       VALUES ($1, 'UPDATE_EMPLOYEE_GOVERNANCE', 'employee', $2, $3, $4)`,
      [
        auth.userId,
        id,
        JSON.stringify({
          role: emp.profile_role,
          fixed_salary: emp.fixed_salary,
          incentive_percentage: emp.incentive_percentage,
          permissions: emp.permissions,
        }),
        JSON.stringify({
          role: nextRole,
          fixed_salary: newFixedSalary,
          incentive_percentage: newPercentage,
          incentive_threshold: newThreshold,
          incentive_block_size: newBlockSize,
          permissions: newPermissions,
        }),
      ]
    );

    return NextResponse.json({ success: true, employee: updated[0] });
  } catch (err: unknown) {
    console.error('Employee PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update employee' }, { status: 500 });
  }
}
