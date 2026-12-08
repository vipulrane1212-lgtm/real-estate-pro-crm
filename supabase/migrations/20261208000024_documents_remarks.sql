-- Add optional remarks / notes column to public.documents
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS remarks TEXT;
