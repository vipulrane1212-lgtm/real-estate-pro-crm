-- Ensure employee_location_logs exists for Live GPS Radar and Route Replay
CREATE TABLE IF NOT EXISTS public.employee_location_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy DOUBLE PRECISION,
  speed DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  battery_level INT,
  is_charging BOOLEAN DEFAULT false,
  activity_type TEXT DEFAULT 'stationary',
  address TEXT,
  is_mock BOOLEAN DEFAULT false,
  is_demo BOOLEAN DEFAULT false,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emp_loc_logs_emp_date
  ON public.employee_location_logs(employee_id, recorded_at DESC);
