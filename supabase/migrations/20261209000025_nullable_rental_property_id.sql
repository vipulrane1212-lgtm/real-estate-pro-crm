-- Allow rentals for off-CRM / other properties where property_id is NULL (details stored in notes)
ALTER TABLE public.rentals
  ALTER COLUMN property_id DROP NOT NULL;
