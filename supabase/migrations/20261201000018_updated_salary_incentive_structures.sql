-- ==============================================================================
-- Migration: 018_updated_salary_incentive_structures.sql
-- 1. Extend compensation_tier check constraint to support 3 explicit structures:
--    management, field_option_a, field_option_b, only_incentive (+ legacy field_staff & custom)
-- 2. Add Owner-customizable template defaults for Field Option B & Only Incentive on payroll_settings
-- 3. Switch default business_source to 'paid_brokerage' (Net Brokerage Received)
-- 4. Update Management (Priyanka) default: ₹20,000 fixed, ₹2,00,000 target, 2% continuous above target
-- ==============================================================================

-- 1. Extend public.employees compensation_tier check constraint & defaults
ALTER TABLE public.employees
  DROP CONSTRAINT IF EXISTS chk_employees_comp_tier;

ALTER TABLE public.employees
  ADD CONSTRAINT chk_employees_comp_tier
  CHECK (compensation_tier IN (
    'management',
    'field_staff',
    'field_option_a',
    'field_option_b',
    'only_incentive',
    'custom'
  ));

ALTER TABLE public.employees
  ALTER COLUMN compensation_tier SET DEFAULT 'field_option_a',
  ALTER COLUMN fixed_salary SET DEFAULT 10000,
  ALTER COLUMN incentive_threshold SET DEFAULT 50000,
  ALTER COLUMN incentive_block_size SET DEFAULT 0,
  ALTER COLUMN incentive_percentage SET DEFAULT 10.00;

-- 2. Extend public.payroll_settings with Owner-customizable preset template defaults
ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS field_option_b_fixed_salary NUMERIC(12, 2) NOT NULL DEFAULT 15000,
  ADD COLUMN IF NOT EXISTS field_option_b_threshold NUMERIC(14, 2) NOT NULL DEFAULT 100000,
  ADD COLUMN IF NOT EXISTS field_option_b_percentage NUMERIC(5, 2) NOT NULL DEFAULT 10.00,
  ADD COLUMN IF NOT EXISTS only_incentive_percentage NUMERIC(5, 2) NOT NULL DEFAULT 25.00;

ALTER TABLE public.payroll_settings
  ALTER COLUMN business_source SET DEFAULT 'paid_brokerage',
  ALTER COLUMN management_default_fixed_salary SET DEFAULT 20000,
  ALTER COLUMN management_default_threshold SET DEFAULT 200000,
  ALTER COLUMN management_default_block_size SET DEFAULT 0,
  ALTER COLUMN management_default_percentage SET DEFAULT 2.00,
  ALTER COLUMN management_default_block_reward SET DEFAULT 0,
  ALTER COLUMN management_default_mode SET DEFAULT 'percentage_above_threshold',
  ALTER COLUMN field_default_fixed_salary SET DEFAULT 10000,
  ALTER COLUMN field_default_threshold SET DEFAULT 50000,
  ALTER COLUMN field_fixed_incentive_percentage SET DEFAULT 10.00;

-- Ensure existing settings row reflects the requested defaults cleanly
UPDATE public.payroll_settings
SET
  business_source = 'paid_brokerage',
  management_default_fixed_salary = 20000,
  management_default_threshold = 200000,
  management_default_block_size = 0,
  management_default_percentage = 2.00,
  management_default_block_reward = 0,
  management_default_mode = 'percentage_above_threshold',
  field_default_fixed_salary = 10000,
  field_default_threshold = 50000,
  field_fixed_incentive_percentage = 10.00,
  field_option_b_fixed_salary = 15000,
  field_option_b_threshold = 100000,
  field_option_b_percentage = 10.00,
  only_incentive_percentage = 25.00,
  updated_at = now();

-- 3. Update Management (Priyanka) rule to ₹20,000 fixed, ₹2,00,000 target, 2% continuous above ₹2L
UPDATE public.employees e
SET
  compensation_tier = 'management',
  fixed_salary = 20000,
  incentive_scope = 'company',
  incentive_mode = 'percentage_above_threshold',
  incentive_threshold = 200000,
  incentive_block_size = 0,
  incentive_percentage = 2.00,
  incentive_block_reward = NULL,
  updated_at = now()
FROM auth.users u
WHERE e.user_id = u.id
  AND (
    u.email = 'priyanka@diksharealestate.com'
    OR e.compensation_tier = 'management'
  );
