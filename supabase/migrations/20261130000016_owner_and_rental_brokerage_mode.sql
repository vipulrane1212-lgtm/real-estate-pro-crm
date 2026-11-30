-- ==============================================================================
-- Migration: 016_owner_and_rental_brokerage_mode.sql
-- 1. Rename Super Admin profile display name to 'Owner' (keeps super_admin enum intact)
-- 2. Support brokerage_type ('percentage' | 'months') & brokerage_months on rentals and brokerage
-- 3. Allow nullable deals.employee_id and brokerage.agent_id for Owner-direct closures
-- ==============================================================================

-- 1. Rename Super Admin display name to 'Owner'
UPDATE public.profiles
SET full_name = 'Owner', updated_at = now()
WHERE role = 'super_admin' AND (full_name = 'Diksha Super Admin' OR full_name IS NULL OR full_name = '');

UPDATE auth.users
SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || '{"full_name": "Owner"}'::jsonb
WHERE id IN (SELECT id FROM public.profiles WHERE role = 'super_admin');

-- 2. Rental Agreement Brokerage Type ('percentage' vs 'months')
ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS brokerage_type TEXT NOT NULL DEFAULT 'percentage',
  ADD COLUMN IF NOT EXISTS brokerage_months NUMERIC(5, 2) DEFAULT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_rentals_brokerage_type') THEN
    ALTER TABLE public.rentals ADD CONSTRAINT chk_rentals_brokerage_type CHECK (brokerage_type IN ('percentage', 'months'));
  END IF;
END $$;

ALTER TABLE public.brokerage
  ADD COLUMN IF NOT EXISTS brokerage_type TEXT NOT NULL DEFAULT 'percentage',
  ADD COLUMN IF NOT EXISTS brokerage_months NUMERIC(5, 2) DEFAULT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_brokerage_type') THEN
    ALTER TABLE public.brokerage ADD CONSTRAINT chk_brokerage_type CHECK (brokerage_type IN ('percentage', 'months'));
  END IF;
END $$;

-- 3. Allow Owner-direct deals/brokerage (employee_id / agent_id nullable so Owner deals don't miscredit staff)
ALTER TABLE public.deals
  ALTER COLUMN employee_id DROP NOT NULL;

ALTER TABLE public.brokerage
  ALTER COLUMN agent_id DROP NOT NULL;
