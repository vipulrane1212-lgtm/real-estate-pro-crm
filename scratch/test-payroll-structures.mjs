import assert from 'node:assert/strict';

const BASE = 'http://localhost:3000';

async function login(email, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Login failed for ${email}: ${JSON.stringify(data)}`);
  return res.headers.get('set-cookie').split(';')[0];
}

// Pure math verifier mirroring the 3 owner-requested structures
function expectedIncentive(applicableBiz, threshold, rate) {
  const eligible = Math.max(0, applicableBiz - threshold);
  return Math.round((eligible * rate) / 100);
}

async function waitForServer() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${BASE}/api/auth/me`);
      if (r.status === 200 || r.status === 401) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Next.js dev server did not become ready');
}

async function run() {
  await waitForServer();
  console.log('1. Verifying exact formulas for all 3 structures...');

  // Case 1: Priyanka (Management) - ₹20,000 fixed, first ₹2,00,000 = 0, then 2%
  assert.equal(expectedIncentive(150000, 200000, 2), 0, 'Priyanka below 2L should be 0');
  assert.equal(expectedIncentive(200000, 200000, 2), 0, 'Priyanka at 2L should be 0');
  assert.equal(20000 + expectedIncentive(500000, 200000, 2), 26000, 'Priyanka at 5L total should be 26000');

  // Case 2A: Field Option A - ₹10,000 fixed, first ₹50,000 = 0, then 10%
  assert.equal(expectedIncentive(40000, 50000, 10), 0, 'Option A below 50k should be 0');
  assert.equal(10000 + expectedIncentive(150000, 50000, 10), 20000, 'Option A at 1.5L total should be 20000');

  // Case 2B: Field Option B - ₹15,000 fixed, first ₹1,00,000 = 0, then 10%
  assert.equal(expectedIncentive(95000, 100000, 10), 0, 'Option B below 1L should be 0');
  assert.equal(15000 + expectedIncentive(250000, 100000, 10), 30000, 'Option B at 2.5L total should be 30000');

  // Case 3: Only Incentive - ₹0 fixed, ₹0 target, 25% from ₹0
  assert.equal(0 + expectedIncentive(10000, 0, 25), 2500, 'Only Incentive at 10k should be 2500');
  assert.equal(0 + expectedIncentive(100000, 0, 25), 25000, 'Only Incentive at 1L should be 25000');
  console.log('   ✓ Formula assertions passed.');

  console.log('2. Authenticating as Owner (super_admin) and checking defaults...');
  const ownerCookie = await login('admin@diksharealestate.com', 'AdminPassword123!');

  // Ensure demo seed is populated cleanly
  const seedRes = await fetch(`${BASE}/api/demo/manage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
    body: JSON.stringify({ action: 'seed' }),
  });
  assert.equal(seedRes.status, 200, 'Demo seed should succeed');

  const settingsRes = await fetch(`${BASE}/api/payroll/settings`, {
    headers: { Cookie: ownerCookie },
  });
  assert.equal(settingsRes.status, 200);
  const settingsData = await settingsRes.json();

  assert.equal(settingsData.settings.business_source, 'paid_brokerage', 'Default business source MUST be paid_brokerage');
  assert.equal(settingsData.settings.management_default_fixed_salary, 20000);
  assert.equal(settingsData.settings.management_default_threshold, 200000);
  assert.equal(settingsData.settings.management_default_percentage, 2);
  assert.equal(settingsData.settings.field_default_fixed_salary, 10000);
  assert.equal(settingsData.settings.field_default_threshold, 50000);
  assert.equal(settingsData.settings.field_option_b_fixed_salary, 15000);
  assert.equal(settingsData.settings.field_option_b_threshold, 100000);
  assert.equal(settingsData.settings.only_incentive_percentage, 25);
  console.log('   ✓ Payroll settings defaults verified:', {
    business_source: settingsData.settings.business_source,
    mgmt: `${settingsData.settings.management_default_fixed_salary}/${settingsData.settings.management_default_threshold}/${settingsData.settings.management_default_percentage}%`,
    optA: `${settingsData.settings.field_default_fixed_salary}/${settingsData.settings.field_default_threshold}/${settingsData.settings.field_fixed_incentive_percentage}%`,
    optB: `${settingsData.settings.field_option_b_fixed_salary}/${settingsData.settings.field_option_b_threshold}/${settingsData.settings.field_option_b_percentage}%`,
    onlyInc: `${settingsData.settings.only_incentive_percentage}%`,
  });

  console.log('3. Checking Priyanka & Live Summary (paid_brokerage demo mode)...');
  const sumRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
    headers: { Cookie: ownerCookie },
  });
  assert.equal(sumRes.status, 200);
  const sumData = await sumRes.json();
  assert.equal(sumData.businessSource, 'paid_brokerage');
  assert.ok(sumData.companySummary.totalCompanyBusiness > 0, 'Total company paid brokerage should be > 0');

  const priyanka = sumData.records.find((r) => r.employee_name === 'Priyanka' || r.compensation_tier === 'management');
  assert.ok(priyanka, 'Priyanka / Management record should exist in live summary');
  assert.equal(priyanka.fixed_salary, 20000);
  assert.equal(priyanka.applicable_threshold, 200000);
  assert.equal(priyanka.incentive_rate_applied, 2);
  assert.equal(priyanka.incentive_scope, 'company');
  assert.equal(
    priyanka.incentive_amount,
    expectedIncentive(sumData.companySummary.totalCompanyBusiness, 200000, 2)
  );
  console.log('   ✓ Priyanka live summary verified:', {
    companyBiz: sumData.companySummary.totalCompanyBusiness,
    incentive: priyanka.incentive_amount,
    finalTotal: priyanka.final_total_amount,
  });

  console.log('4. Testing Owner customization override + revert...');
  const rohan = settingsData.employees.find((e) => e.email.includes('rohan') || e.compensation_tier !== 'management');
  assert.ok(rohan, 'Target field employee should exist');
  const originalRohan = { ...rohan };

  // Switch Rohan temporarily to Only Incentive (₹0 salary, ₹0 threshold, 25%)
  const putRes = await fetch(`${BASE}/api/payroll/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
    body: JSON.stringify({
      employeeUpdates: [
        {
          employee_id: rohan.id,
          compensation_tier: 'only_incentive',
          fixed_salary: 0,
          incentive_scope: 'individual',
          incentive_mode: 'percentage_above_threshold',
          incentive_threshold: 0,
          incentive_block_size: 0,
          incentive_percentage: 25,
          incentive_block_reward: null,
          include_in_payroll: true,
        },
      ],
    }),
  });
  assert.equal(putRes.status, 200);

  const sumAfterRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
    headers: { Cookie: ownerCookie },
  });
  const sumAfter = await sumAfterRes.json();
  const updatedRohan = sumAfter.records.find((r) => r.employee_id === rohan.id);
  assert.equal(updatedRohan.compensation_tier, 'only_incentive');
  assert.equal(updatedRohan.fixed_salary, 0);
  assert.equal(updatedRohan.applicable_threshold, 0);
  assert.equal(updatedRohan.incentive_rate_applied, 25);
  assert.equal(updatedRohan.incentive_amount, expectedIncentive(updatedRohan.applicable_business, 0, 25));
  console.log('   ✓ Owner override to Only Incentive (25% / ₹0 salary) verified live:', {
    name: updatedRohan.employee_name,
    biz: updatedRohan.applicable_business,
    incentive: updatedRohan.incentive_amount,
    finalTotal: updatedRohan.final_total_amount,
  });

  // Restore Rohan back to Field Option A (₹10,000, ₹50,000, 10%) cleanly
  await fetch(`${BASE}/api/payroll/settings`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
    body: JSON.stringify({
      employeeUpdates: [
        {
          employee_id: originalRohan.id,
          compensation_tier: 'field_option_a',
          fixed_salary: 10000,
          incentive_scope: 'individual',
          incentive_mode: 'percentage_above_threshold',
          incentive_threshold: 50000,
          incentive_block_size: 0,
          incentive_percentage: 10,
          incentive_block_reward: null,
          include_in_payroll: true,
        },
      ],
    }),
  });

  console.log('5. Testing Employee Creation (Field Option B) & Non-Admin RBAC Isolation...');
  const priyankaCookie = await login('priyanka@diksharealestate.com', 'Priyanka@123!');
  const forbiddenSettingsRes = await fetch(`${BASE}/api/payroll/settings`, {
    headers: { Cookie: priyankaCookie },
  });
  assert.equal(forbiddenSettingsRes.status, 403, 'Non-Owner MUST receive 403 on payroll settings');

  const priyankaSumRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
    headers: { Cookie: priyankaCookie },
  });
  assert.equal(priyankaSumRes.status, 200);
  const priyankaSum = await priyankaSumRes.json();
  assert.equal(priyankaSum.records.length, 1, 'Priyanka should only see own record');
  assert.ok(
    priyankaSum.companySummary.totalCompanyBusiness !== null,
    'Priyanka (company scope) CAN see company total business'
  );

  // Create a temp Field Option B employee and verify individual isolation + defaults
  const testEmail = `test-optb-${Date.now()}@diksharealestate.com`;
  const createRes = await fetch(`${BASE}/api/employees`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
    body: JSON.stringify({
      email: testEmail,
      password: 'TestUser@123!',
      fullName: 'Temp Option B Tester',
      designation: 'Sales Executive',
      role: 'employee',
      compensationTier: 'field_option_b',
      fixedSalary: 15000,
      incentiveScope: 'individual',
      incentiveMode: 'percentage_above_threshold',
      incentiveThreshold: 100000,
      incentiveBlockSize: 0,
      incentivePercentage: 10,
      includeInPayroll: true,
    }),
  });
  assert.ok(createRes.status === 200 || createRes.status === 201, `Employee creation returned ${createRes.status}`);
  const createdEmp = await createRes.json();

  const empCookie = await login(testEmail, 'TestUser@123!');
  const empSettingsRes = await fetch(`${BASE}/api/payroll/settings`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(empSettingsRes.status, 403, 'Employee MUST receive 403 on payroll settings');

  const empSummaryRes = await fetch(`${BASE}/api/payroll/summary?include_demo=true`, {
    headers: { Cookie: empCookie },
  });
  assert.equal(empSummaryRes.status, 200);
  const empSummary = await empSummaryRes.json();
  assert.equal(empSummary.records.length, 1, 'Employee should only see own record');
  assert.equal(empSummary.records[0].compensation_tier, 'field_option_b');
  assert.equal(empSummary.records[0].fixed_salary, 15000);
  assert.equal(empSummary.records[0].applicable_threshold, 100000);
  assert.equal(empSummary.companySummary.totalCompanyBusiness, null, 'Employee with own scope cannot see company totals');

  // Exclude & deactivate temp tester cleanly so it never clutters live payroll
  if (createdEmp?.employee?.id) {
    await fetch(`${BASE}/api/employees/${createdEmp.employee.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: ownerCookie },
      body: JSON.stringify({ isActive: false, includeInPayroll: false }),
    });
  }
  console.log('   ✓ Field Option B creation & RBAC isolation verified.');

  console.log('\n✅ ALL SALARY & INCENTIVE STRUCTURE TESTS PASSED!');
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
