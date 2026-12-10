-- Support multi-select lead_types array and rename legacy 'sell' -> 'resale_residential'
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS lead_types TEXT[] DEFAULT ARRAY['buy']::TEXT[];

UPDATE public.leads
SET lead_type = 'resale_residential'
WHERE LOWER(COALESCE(lead_type, '')) = 'sell';

UPDATE public.leads
SET lead_types = ARRAY[COALESCE(NULLIF(LOWER(lead_type), ''), 'buy')]::TEXT[]
WHERE lead_types IS NULL OR array_length(lead_types, 1) IS NULL;

CREATE INDEX IF NOT EXISTS idx_leads_lead_types ON public.leads USING GIN (lead_types);
