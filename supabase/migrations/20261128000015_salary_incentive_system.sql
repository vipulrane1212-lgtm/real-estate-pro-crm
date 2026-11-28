-- ==============================================================================
-- Migration: 015_salary_incentive_system.sql
-- Automatic Salary & Incentive System + "Only One God" RBAC & Security Hardening
-- ==============================================================================

-- 1. Extend public.employees with Salary, Threshold, Block & Scope Controls
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS compensation_tier TEXT NOT NULL DEFAULT 'field_staff',
  ADD COLUMN IF NOT EXISTS fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 12000,
  ADD COLUMN IF NOT EXISTS incentive_scope TEXT NOT NULL DEFAULT 'individual',
  ADD COLUMN IF NOT EXISTS incentive_mode TEXT NOT NULL DEFAULT 'percentage_above_threshold',
  ADD COLUMN IF NOT EXISTS incentive_threshold NUMERIC(14, 2) NOT NULL DEFAULT 50000,
  ADD COLUMN IF NOT EXISTS incentive_block_size NUMERIC(14, 2) NOT NULL DEFAULT 100000,
  ADD COLUMN IF NOT EXISTS incentive_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS incentive_block_reward NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS is_incentive_percentage_locked BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS include_in_payroll BOOLEAN NOT NULL DEFAULT true;

-- Check constraints (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employees_comp_tier') THEN
    ALTER TABLE public.employees ADD CONSTRAINT chk_employees_comp_tier
      CHECK (compensation_tier IN ('management', 'field_staff', 'custom'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employees_inc_scope') THEN
    ALTER TABLE public.employees ADD CONSTRAINT chk_employees_inc_scope
      CHECK (incentive_scope IN ('company', 'individual'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_employees_inc_mode') THEN
    ALTER TABLE public.employees ADD CONSTRAINT chk_employees_inc_mode
      CHECK (incentive_mode IN ('completed_blocks', 'percentage_above_threshold'));
  END IF;
END$$;

-- Update default fail-closed JSONB permissions on public.employees
ALTER TABLE public.employees
  ALTER COLUMN permissions SET DEFAULT '{
    "leads": {"view": true, "create": true, "edit": true, "delete": false},
    "properties": {"view": true, "create": false, "edit": false, "delete": false},
    "rentals": {"view": true, "create": true, "edit": true, "delete": false},
    "projects": {"view": true, "create": false, "edit": false, "delete": false},
    "follow_ups": {"view": true, "create": true, "edit": true, "delete": false},
    "site_visits": {"view": true, "create": true, "edit": true, "delete": false},
    "documents": {"view": true, "create": true, "edit": false, "delete": false},
    "calls": {"view": true, "create": true, "edit": false, "delete": false},
    "whatsapp": {"view": true, "create": true, "edit": false, "delete": false},
    "brokerage": {"view": true, "create": true, "edit": false, "delete": false},
    "attendance": {"view": true, "create": true, "edit": false, "delete": false},
    "accounts": {"view": false, "create": false, "edit": false, "delete": false},
    "reports": {"view": false, "create": false, "edit": false, "delete": false},
    "employees": {"view": false, "create": false, "edit": false, "delete": false},
    "settings": {"view": false, "create": false, "edit": false, "delete": false},
    "special": {
      "view_all_leads": false,
      "reassign_leads": false,
      "export_leads_csv": false,
      "export_reports_excel": false,
      "view_team_analytics": false,
      "view_live_location": false,
      "approve_project_submissions": false,
      "edit_deals_brokerage": false
    }
  }'::jsonb;

-- 2. Global Payroll Settings Table (Single-row Master Config - Super Admin ONLY)
CREATE TABLE IF NOT EXISTS public.payroll_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_source TEXT NOT NULL DEFAULT 'closed_brokerage'
    CHECK (business_source IN ('closed_brokerage', 'paid_brokerage')),
  closing_day INTEGER NOT NULL DEFAULT 30 CHECK (closing_day BETWEEN 28 AND 31),
  reset_day INTEGER NOT NULL DEFAULT 1 CHECK (reset_day = 1),
  management_default_fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 20000,
  management_default_threshold NUMERIC(14, 2) NOT NULL DEFAULT 100000,
  management_default_block_size NUMERIC(14, 2) NOT NULL DEFAULT 100000,
  management_default_percentage NUMERIC(5, 2) NOT NULL DEFAULT 3.00,
  management_default_block_reward NUMERIC(12, 2) NOT NULL DEFAULT 3000,
  management_default_mode TEXT NOT NULL DEFAULT 'completed_blocks'
    CHECK (management_default_mode IN ('completed_blocks', 'percentage_above_threshold')),
  field_default_fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 12000,
  field_default_threshold NUMERIC(14, 2) NOT NULL DEFAULT 50000,
  field_fixed_incentive_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.payroll_settings (business_source)
SELECT 'closed_brokerage'
WHERE NOT EXISTS (SELECT 1 FROM public.payroll_settings);

-- 3. Company Monthly Business Archive Table (6+ Months Permanent Archive)
CREATE TABLE IF NOT EXISTS public.company_monthly_business (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month_year TEXT NOT NULL CHECK (month_year ~ '^\d{4}-\d{2}$'),
  total_deal_value NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_company_business NUMERIC(15, 2) NOT NULL DEFAULT 0,
  closed_deals_count INTEGER NOT NULL DEFAULT 0,
  rentals_count INTEGER NOT NULL DEFAULT 0,
  total_payroll_fixed NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_payroll_incentive NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_payroll_payout NUMERIC(15, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'finalized')),
  finalized_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_company_month_demo UNIQUE (month_year, is_demo)
);

CREATE INDEX IF NOT EXISTS idx_company_monthly_business_month
  ON public.company_monthly_business(month_year DESC);

-- 4. Monthly Salary Records Table (Immutable Per-Employee Monthly Snapshot)
CREATE TABLE IF NOT EXISTS public.monthly_salary_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month_year TEXT NOT NULL CHECK (month_year ~ '^\d{4}-\d{2}$'),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  compensation_tier TEXT NOT NULL DEFAULT 'field_staff',
  fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 0,
  individual_business NUMERIC(14, 2) NOT NULL DEFAULT 0,
  company_business NUMERIC(14, 2) NOT NULL DEFAULT 0,
  applicable_business NUMERIC(14, 2) NOT NULL DEFAULT 0,
  applicable_threshold NUMERIC(14, 2) NOT NULL DEFAULT 0,
  block_size_applied NUMERIC(14, 2) NOT NULL DEFAULT 0,
  completed_blocks INTEGER NOT NULL DEFAULT 0,
  incentive_rate_applied NUMERIC(5, 2) NOT NULL DEFAULT 0,
  incentive_mode_applied TEXT NOT NULL DEFAULT 'percentage_above_threshold',
  incentive_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  bonus_adjustment NUMERIC(12, 2) NOT NULL DEFAULT 0,
  adjustment_note TEXT,
  final_total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  rule_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'finalized' CHECK (status IN ('live', 'finalized', 'paid')),
  paid_at TIMESTAMPTZ,
  finalized_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_emp_month_demo UNIQUE (month_year, employee_id, is_demo)
);

CREATE INDEX IF NOT EXISTS idx_monthly_salary_records_emp_month
  ON public.monthly_salary_records(employee_id, month_year DESC);

-- 5. Business Adjustments Ledger (Optional Manual Off-CRM Business Credits)
CREATE TABLE IF NOT EXISTS public.business_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  month_year TEXT NOT NULL CHECK (month_year ~ '^\d{4}-\d{2}$'),
  employee_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL,
  adjustment_type TEXT NOT NULL DEFAULT 'employee_and_company'
    CHECK (adjustment_type IN ('company_only', 'employee_and_company')),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_adjustments_month
  ON public.business_adjustments(month_year DESC, employee_id);

-- 6. Updated_at & Audit Triggers
DROP TRIGGER IF EXISTS tr_payroll_settings_updated_at ON public.payroll_settings;
CREATE TRIGGER tr_payroll_settings_updated_at
  BEFORE UPDATE ON public.payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_company_monthly_business_updated_at ON public.company_monthly_business;
CREATE TRIGGER tr_company_monthly_business_updated_at
  BEFORE UPDATE ON public.company_monthly_business
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_monthly_salary_records_updated_at ON public.monthly_salary_records;
CREATE TRIGGER tr_monthly_salary_records_updated_at
  BEFORE UPDATE ON public.monthly_salary_records
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_business_adjustments_updated_at ON public.business_adjustments;
CREATE TRIGGER tr_business_adjustments_updated_at
  BEFORE UPDATE ON public.business_adjustments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS tr_audit_payroll_settings ON public.payroll_settings;
CREATE TRIGGER tr_audit_payroll_settings
  AFTER INSERT OR UPDATE OR DELETE ON public.payroll_settings
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_trigger_fn();

DROP TRIGGER IF EXISTS tr_audit_monthly_salary_records ON public.monthly_salary_records;
CREATE TRIGGER tr_audit_monthly_salary_records
  AFTER INSERT OR UPDATE OR DELETE ON public.monthly_salary_records
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_trigger_fn();

DROP TRIGGER IF EXISTS tr_audit_business_adjustments ON public.business_adjustments;
CREATE TRIGGER tr_audit_business_adjustments
  AFTER INSERT OR UPDATE OR DELETE ON public.business_adjustments
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_trigger_fn();

-- 7. Strict RLS Policies ("Only One God" = Super Admin + Self-Only Employee Isolation)
ALTER TABLE public.payroll_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_monthly_business ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_salary_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_adjustments ENABLE ROW LEVEL SECURITY;

-- Payroll Settings: Super Admin ONLY
DROP POLICY IF EXISTS "Payroll settings super_admin only" ON public.payroll_settings;
CREATE POLICY "Payroll settings super_admin only"
  ON public.payroll_settings FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Company Monthly Business: Super Admin sees all; regular users cannot query peers' aggregate business via PostgREST directly
DROP POLICY IF EXISTS "Company monthly business super_admin only" ON public.company_monthly_business;
CREATE POLICY "Company monthly business super_admin only"
  ON public.company_monthly_business FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Monthly Salary Records: Super Admin full access; employee SELECT self ONLY
DROP POLICY IF EXISTS "Salary records super_admin or self read" ON public.monthly_salary_records;
CREATE POLICY "Salary records super_admin or self read"
  ON public.monthly_salary_records FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR employee_id = public.get_current_employee_id());

DROP POLICY IF EXISTS "Salary records super_admin manage" ON public.monthly_salary_records;
CREATE POLICY "Salary records super_admin manage"
  ON public.monthly_salary_records FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Business Adjustments: Super Admin manage; employee self read
DROP POLICY IF EXISTS "Business adjustments super_admin or self read" ON public.business_adjustments;
CREATE POLICY "Business adjustments super_admin or self read"
  ON public.business_adjustments FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR employee_id = public.get_current_employee_id());

DROP POLICY IF EXISTS "Business adjustments super_admin manage" ON public.business_adjustments;
CREATE POLICY "Business adjustments super_admin manage"
  ON public.business_adjustments FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- Tighten Role Permissions & Employees RLS so ONLY super_admin mutates roles/permissions
DROP POLICY IF EXISTS "Only Super Admin and Admin can manage permissions" ON public.role_permissions;
DROP POLICY IF EXISTS "Only Super Admin can manage permissions" ON public.role_permissions;
CREATE POLICY "Only Super Admin can manage permissions"
  ON public.role_permissions FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Employees readable by authenticated team" ON public.employees;
CREATE POLICY "Employees readable by super_admin or self"
  ON public.employees FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR user_id = auth.uid());

DROP POLICY IF EXISTS "Only Admins can insert employees" ON public.employees;
CREATE POLICY "Only Super Admin can insert employees"
  ON public.employees FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Only Admins can update employees" ON public.employees;
CREATE POLICY "Only Super Admin can update employees"
  ON public.employees FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 8. Configure Existing Super Admin & Field Employees, and Seed Priyanka (Management)
UPDATE public.employees e
SET
  compensation_tier = 'custom',
  fixed_salary = 0,
  incentive_scope = 'company',
  incentive_mode = 'completed_blocks',
  incentive_threshold = 0,
  incentive_block_size = 100000,
  incentive_percentage = 0,
  incentive_block_reward = 0,
  is_incentive_percentage_locked = false,
  include_in_payroll = false
FROM public.profiles p
WHERE e.user_id = p.id
  AND p.role = 'super_admin';

-- Backfill existing field employees (e.g. Rohan Sharma) with clean fail-closed special permissions
UPDATE public.employees e
SET
  compensation_tier = 'field_staff',
  fixed_salary = 12000,
  incentive_scope = 'individual',
  incentive_mode = 'percentage_above_threshold',
  incentive_threshold = 50000,
  incentive_block_size = 0,
  incentive_percentage = 10.00,
  incentive_block_reward = NULL,
  is_incentive_percentage_locked = true,
  include_in_payroll = true,
  permissions = COALESCE(e.permissions, '{}'::jsonb) || jsonb_build_object(
    'rentals', COALESCE(e.permissions->'rentals', '{"view": true, "create": true, "edit": true, "delete": false}'::jsonb),
    'projects', COALESCE(e.permissions->'projects', '{"view": true, "create": false, "edit": false, "delete": false}'::jsonb),
    'whatsapp', COALESCE(e.permissions->'whatsapp', '{"view": true, "create": true, "edit": false, "delete": false}'::jsonb),
    'brokerage', COALESCE(e.permissions->'brokerage', '{"view": true, "create": true, "edit": false, "delete": false}'::jsonb),
    'attendance', COALESCE(e.permissions->'attendance', '{"view": true, "create": true, "edit": false, "delete": false}'::jsonb),
    'employees', '{"view": false, "create": false, "edit": false, "delete": false}'::jsonb,
    'settings', '{"view": false, "create": false, "edit": false, "delete": false}'::jsonb,
    'special', '{
      "view_all_leads": false,
      "reassign_leads": false,
      "export_leads_csv": false,
      "export_reports_excel": false,
      "view_team_analytics": false,
      "view_live_location": false,
      "approve_project_submissions": false,
      "edit_deals_brokerage": false
    }'::jsonb
  )
FROM public.profiles p
WHERE e.user_id = p.id
  AND p.role = 'employee';

-- Seed Priyanka (Management) idempotently
DO $$
DECLARE
  v_priyanka_uid UUID := '00000000-0000-0000-0000-000000000002'::uuid;
  v_existing_uid UUID;
BEGIN
  SELECT id INTO v_existing_uid FROM auth.users WHERE email = 'priyanka@diksharealestate.com' LIMIT 1;
  IF v_existing_uid IS NOT NULL THEN
    v_priyanka_uid := v_existing_uid;
  ELSE
    INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data)
    VALUES (
      v_priyanka_uid,
      'priyanka@diksharealestate.com',
      crypt('Priyanka@123!', gen_salt('bf')),
      '{"full_name": "Priyanka", "role": "admin"}'::jsonb
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone, role, is_active)
  VALUES (
    v_priyanka_uid,
    'Priyanka',
    '+91 98390 10002',
    'admin',
    true
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role = 'admin',
    is_active = true;

  INSERT INTO public.employees (
    user_id,
    designation,
    joining_date,
    compensation_tier,
    fixed_salary,
    incentive_scope,
    incentive_mode,
    incentive_threshold,
    incentive_block_size,
    incentive_percentage,
    incentive_block_reward,
    is_incentive_percentage_locked,
    include_in_payroll,
    is_active,
    permissions
  ) VALUES (
    v_priyanka_uid,
    'Management',
    CURRENT_DATE,
    'management',
    20000,
    'company',
    'completed_blocks',
    100000,
    100000,
    3.00,
    3000,
    false,
    true,
    true,
    '{
      "leads": {"view": true, "create": true, "edit": true, "delete": false},
      "properties": {"view": true, "create": true, "edit": true, "delete": false},
      "rentals": {"view": true, "create": true, "edit": true, "delete": false},
      "projects": {"view": true, "create": true, "edit": false, "delete": false},
      "follow_ups": {"view": true, "create": true, "edit": true, "delete": false},
      "site_visits": {"view": true, "create": true, "edit": true, "delete": false},
      "documents": {"view": true, "create": true, "edit": false, "delete": false},
      "calls": {"view": true, "create": true, "edit": false, "delete": false},
      "whatsapp": {"view": true, "create": true, "edit": false, "delete": false},
      "brokerage": {"view": true, "create": true, "edit": false, "delete": false},
      "attendance": {"view": true, "create": true, "edit": false, "delete": false},
      "accounts": {"view": true, "create": true, "edit": false, "delete": false},
      "reports": {"view": true, "create": false, "edit": false, "delete": false},
      "employees": {"view": false, "create": false, "edit": false, "delete": false},
      "settings": {"view": false, "create": false, "edit": false, "delete": false},
      "special": {
        "view_all_leads": true,
        "reassign_leads": true,
        "export_leads_csv": false,
        "export_reports_excel": false,
        "view_team_analytics": true,
        "view_live_location": true,
        "approve_project_submissions": false,
        "edit_deals_brokerage": false
      }
    }'::jsonb
  )
  ON CONFLICT (user_id) DO UPDATE SET
    designation = 'Management',
    compensation_tier = 'management',
    fixed_salary = 20000,
    incentive_scope = 'company',
    incentive_mode = 'completed_blocks',
    incentive_threshold = 100000,
    incentive_block_size = 100000,
    incentive_percentage = 3.00,
    incentive_block_reward = 3000,
    include_in_payroll = true;
END$$;
