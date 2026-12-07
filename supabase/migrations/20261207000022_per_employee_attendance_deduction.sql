-- Add per-employee attendance auto-deduction opt-in flag (default false so Owner opts in specific employees)
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS enable_attendance_deduction BOOLEAN NOT NULL DEFAULT false;
