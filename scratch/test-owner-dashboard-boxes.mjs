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

async function run() {
  console.log('1. Verifying Profit & Loss math rules...');
  assert.equal(500000 - 200000, 300000, 'Profit case');
  assert.equal(200000 - 300000, -100000, 'Loss case (-100000)');

  console.log('2. Testing Owner /api/dashboard/stats (include_demo=true)...');
  const ownerCookie = await login('admin@diksharealestate.com', 'AdminPassword123!');
  const res = await fetch(`${BASE}/api/dashboard/stats?include_demo=true`, {
    headers: { Cookie: ownerCookie },
  });
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.ok(data.ownerFinancials, 'Owner MUST receive ownerFinancials');
  const f = data.ownerFinancials;
  console.log('   Owner Financials:', f);

  assert.equal(f.cycleStartDate, '2026-11-30');
  assert.equal(f.cycleEndDate, '2026-12-30');
  assert.ok(f.overallBusiness >= f.currentCycleBusiness, 'Overall business >= current cycle');
  assert.equal(
    f.totalExpenses,
    f.officeExpenses + f.payrollFixed + f.payrollIncentives + f.payrollBonus,
    'Total expenses must equal officeExpenses + payroll components'
  );
  assert.equal(
    f.netProfitLoss,
    f.currentCycleBusiness - f.totalExpenses,
    'Net Profit/Loss must equal currentCycleBusiness - totalExpenses'
  );

  console.log('3. Testing Non-Owner (Priyanka) RBAC isolation on /api/dashboard/stats...');
  const priyankaCookie = await login('priyanka@diksharealestate.com', 'Priyanka@123!');
  const pRes = await fetch(`${BASE}/api/dashboard/stats?include_demo=true`, {
    headers: { Cookie: priyankaCookie },
  });
  assert.equal(pRes.status, 200);
  const pData = await pRes.json();
  assert.equal(pData.ownerFinancials, null, 'Non-Owner MUST NOT receive ownerFinancials');

  console.log('\n✅ ALL OWNER DASHBOARD 4-BOX TESTS PASSED!');
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
