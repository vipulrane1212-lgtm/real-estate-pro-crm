-- ==============================================================================
-- Migration: 019_attendance_timing_deductions.sql
-- Office Timing (10:00 AM - 7:00 PM IST, 15m Grace -> 10:16 AM Late)
-- Early Leaving (< 7:00 PM IST) & Automatic 5-Mark = 1 Full Day Salary Deduction
-- ==============================================================================

-- 1. Track Early Leaving directly on public.attendance
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS is_early_leave BOOLEAN NOT NULL DEFAULT false;

-- 2. Add Owner-configurable Attendance Timing & Deduction Policy to public.payroll_settings
ALTER TABLE public.payroll_settings
  ADD COLUMN IF NOT EXISTS enable_attendance_deduction BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS office_start_hour INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS office_start_minute INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS late_grace_minutes INTEGER NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS office_end_hour INTEGER NOT NULL DEFAULT 19,
  ADD COLUMN IF NOT EXISTS office_end_minute INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS late_marks_per_day INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS early_marks_per_day INTEGER NOT NULL DEFAULT 5;

-- 3. Preserve Attendance Deduction Snapshot on public.monthly_salary_records
ALTER TABLE public.monthly_salary_records
  ADD COLUMN IF NOT EXISTS late_marks_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS early_leave_marks_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS attendance_deducted_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS attendance_deduction_amount NUMERIC(12, 2) NOT NULL DEFAULT 0;
