import { NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { getAuthContext } from '@/lib/auth/api-auth';
import { Profile, Employee } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const auth = await getAuthContext();
    if (!auth) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const profiles = await query<Profile>(
      `SELECT id, full_name, phone, role, is_active, created_at, updated_at
       FROM public.profiles
       WHERE id = $1`,
      [auth.userId]
    );
    const profile = profiles[0] || null;

    let employee: Employee | null = null;
    try {
      const employees = await query<Employee>(
        `SELECT id, user_id, designation, joining_date, permissions, manager_id, is_active,
                compensation_tier, fixed_salary, incentive_scope, incentive_mode,
                incentive_threshold, incentive_block_size, incentive_percentage,
                incentive_block_reward, include_in_payroll, created_at, updated_at
         FROM public.employees
         WHERE user_id = $1`,
        [auth.userId]
      );
      employee = employees[0] || null;
    } catch {
      const fallbackEmployees = await query<Employee>(
        `SELECT id, user_id, designation, joining_date, permissions, manager_id, is_active,
                created_at, updated_at
         FROM public.employees
         WHERE user_id = $1`,
        [auth.userId]
      );
      employee = fallbackEmployees[0] || null;
    }

    return NextResponse.json({
      user: {
        id: auth.userId,
        email: auth.email,
      },
      profile,
      employee,
      role: auth.role,
      isAdmin: auth.isAdmin,
      isSuperAdmin: auth.isSuperAdmin,
      permissions: auth.permissions,
    });
  } catch (err: unknown) {
    console.error('Auth /me error:', err);
    return NextResponse.json(
      { error: 'Failed to retrieve current user' },
      { status: 500 }
    );
  }
}
