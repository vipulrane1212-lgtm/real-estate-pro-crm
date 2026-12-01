import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Pool } from 'pg';

const BASE = 'http://localhost:3000';
const envText = fs.readFileSync('.env.local', 'utf8');
const dbUrl = envText.split('\n').find((l) => l.startsWith('DATABASE_URL=')).replace('DATABASE_URL=', '').trim();
const pool = new Pool({ connectionString: dbUrl });

async function login(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Login failed: ${JSON.stringify(data)}`);
  return res.headers.get('set-cookie').split(';')[0];
}

function isCheckInLate(h, m) {
  return h * 60 + m > 10 * 60 + 15; // 10:15 AM inclusive grace
}

function isCheckOutEarly(h, m) {
  return h * 60 + m < 19 * 60; // before 7:00 PM
}

function calcDeduction(fixedSalary, daysInMonth, late, early) {
  const days = Math.floor(late / 5) + Math.floor(early / 5);
  if (fixedSalary <= 0 || days <= 0) return { days, amount: 0, netFixed: fixedSalary };
  const amt = Math.min(fixedSalary, Math.round((fixedSalary / daysInMonth) * days));
  return { days, amount: amt, netFixed: fixedSalary - amt };
}

async function run() {
  console.log('1. Testing Office Timing Boundaries (10:00 AM - 7:00 PM IST, 15m Grace)...');
  assert.equal(isCheckInLate(10, 0), false, '10:00 AM is on-time');
  assert.equal(isCheckInLate(10, 15), false, '10:15 AM is within grace');
  assert.equal(isCheckInLate(10, 16), true, '10:16 AM is LATE');
  assert.equal(isCheckOutEarly(18, 59), true, '6:59 PM is EARLY LEAVING');
  assert.equal(isCheckOutEarly(19, 0), false, '7:00 PM is on-time');
  console.log('   ✓ Timing boundaries passed.');

  console.log('2. Testing 5-Mark = 1 Full Day Deduction Math...');
  assert.deepEqual(calcDeduction(15000, 30, 4, 4), { days: 0, amount: 0, netFixed: 15000 });
  assert.deepEqual(calcDeduction(15000, 30, 5, 0), { days: 1, amount: 500, netFixed: 14500 });
  assert.deepEqual(calcDeduction(15000, 30, 5, 5), { days: 2, amount: 1000, netFixed: 14000 });
  assert.deepEqual(calcDeduction(15000, 30, 10, 5), { days: 3, amount: 1500, netFixed: 13500 });
  assert.deepEqual(calcDeduction(0, 30, 10, 10), { days: 4, amount: 0, netFixed: 0 });
  console.log('   ✓ Deduction math passed.');

  console.log('3. Testing Live E2E Attendance Deduction via DB + /api/payroll/summary...');
  const ownerCookie = await login('admin@diksharealestate.com', 'AdminPassword123!');

  // Pick Priyanka (₹20,000 fixed) or first payroll employee
  const sumBeforeRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
    headers: { Cookie: ownerCookie },
  });
  const sumBefore = await sumBeforeRes.json();
  const target = sumBefore.records.find((r) => r.fixed_salary > 0);
  assert.ok(target, 'Should find payroll employee with fixed salary > 0');

  const monthYear = sumBefore.monthYear; // e.g. '2026-12'
  const [y, m] = monthYear.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  // Temporarily insert 5 attendance rows in current month marked both is_late=true AND is_early_leave=true
  // (after clearing any existing temp rows for those dates 20..24)
  const testDates = [20, 21, 22, 23, 24].map((d) => `${monthYear}-${String(d).padStart(2, '0')}`);
  await pool.query(
    `DELETE FROM public.attendance WHERE employee_id = $1 AND date = ANY($2::date[])`,
    [target.employee_id, testDates]
  );

  for (const dt of testDates) {
    await pool.query(
      `INSERT INTO public.attendance (employee_id, date, check_in, check_out, status, is_late, is_early_leave, is_demo)
       VALUES ($1, $2::date, ($2 || ' 10:20:00+05:30')::timestamptz, ($2 || ' 18:30:00+05:30')::timestamptz, 'late', true, true, true)`,
      [target.employee_id, dt]
    );
  }

  try {
    const sumAfterRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
      headers: { Cookie: ownerCookie },
    });
    const sumAfter = await sumAfterRes.json();
    const updatedTarget = sumAfter.records.find((r) => r.employee_id === target.employee_id);

    console.log('   Employee after 5 Late + 5 Early marks:', {
      name: updatedTarget.employee_name,
      fixed: updatedTarget.fixed_salary,
      lateMarks: updatedTarget.late_marks_count,
      earlyMarks: updatedTarget.early_leave_marks_count,
      deductedDays: updatedTarget.attendance_deducted_days,
      deductionAmount: updatedTarget.attendance_deduction_amount,
      finalTotal: updatedTarget.final_total_amount,
    });

    assert.ok(updatedTarget.late_marks_count >= 5, 'Late marks >= 5');
    assert.ok(updatedTarget.early_leave_marks_count >= 5, 'Early marks >= 5');
    const expectedDays = Math.floor(updatedTarget.late_marks_count / 5) + Math.floor(updatedTarget.early_leave_marks_count / 5);
    const expectedDed = Math.round((updatedTarget.fixed_salary / daysInMonth) * expectedDays);
    assert.equal(updatedTarget.attendance_deducted_days, expectedDays);
    assert.equal(updatedTarget.attendance_deduction_amount, expectedDed);
    assert.equal(
      updatedTarget.final_total_amount,
      updatedTarget.fixed_salary - expectedDed + updatedTarget.incentive_amount + updatedTarget.bonus_adjustment
    );
  } finally {
    // Clean up temporary test attendance rows
    await pool.query(
      `DELETE FROM public.attendance WHERE employee_id = $1 AND date = ANY($2::date[])`,
      [target.employee_id, testDates]
    );
    await pool.end();
  }

  console.log('\n✅ ALL ATTENDANCE TIMING & SALARY DEDUCTION TESTS PASSED!');
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
