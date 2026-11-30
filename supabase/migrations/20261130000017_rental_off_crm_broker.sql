-- ==============================================================================
-- Migration: 017_rental_off_crm_broker.sql
-- Add optional off-CRM broker/agent name & phone fields to public.rentals
-- ==============================================================================

ALTER TABLE public.rentals
  ADD COLUMN IF NOT EXISTS off_crm_broker_name TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS off_crm_broker_phone TEXT DEFAULT NULL;
