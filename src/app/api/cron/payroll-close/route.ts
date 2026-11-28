import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/api-auth';
import { ensureMonthlyRolloverAndClosing } from '@/lib/payroll/monthly-automation';

export const dynamic = 'force-dynamic';

async function handleCron(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const providedSecret =
      request.headers.get('x-cron-secret') ||
      request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');

    let authorized = Boolean(cronSecret && providedSecret === cronSecret);
    if (!authorized) {
      const auth = await getAuthContext();
      if (auth?.isSuperAdmin) {
        authorized = true;
      }
    }

    if (!authorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Close & reconcile both production and demo ledgers cleanly
    const prodRes = await ensureMonthlyRolloverAndClosing(false);
    const demoRes = await ensureMonthlyRolloverAndClosing(true);

    return NextResponse.json({
      success: true,
      istDate: prodRes.istToday.dateStr,
      monthYear: prodRes.istToday.monthYear,
      effectiveClosingDay: prodRes.effectiveClosingDay,
      productionClosedThisCycle: prodRes.isCurrentMonthFinalized,
      demoClosedThisCycle: demoRes.isCurrentMonthFinalized,
    });
  } catch (err: unknown) {
    console.error('Payroll cron close error:', err);
    return NextResponse.json({ error: 'Cron closing failed' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}
