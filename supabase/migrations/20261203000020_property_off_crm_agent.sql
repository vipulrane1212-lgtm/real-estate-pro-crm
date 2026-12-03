-- ==============================================================================
-- Migration: 020_property_off_crm_agent.sql
-- Add optional off-CRM external agent/partner name & phone to public.properties
-- ==============================================================================

ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS off_crm_agent_name TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS off_crm_agent_phone TEXT DEFAULT NULL;
