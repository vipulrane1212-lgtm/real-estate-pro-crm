'use client';

import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  CalendarClock,
  MapPin,
  CheckCircle2,
  Building2,
  RefreshCw,
  FolderGit2,
  ShieldCheck,
  Building,
  ArrowUpRight,
} from 'lucide-react';
import { DashboardActivityItem, DashboardStats, OwnerDashboardFinancials } from '@/lib/supabase/types';
import { Card, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { Expenses30DayChart, DailySpendPoint } from '@/components/charts/expenses-30day-chart';
import { ExpiringAgreementsWidget } from '@/components/widgets/expiring-agreements-widget';
import { LeadsBySourceWidget } from '@/components/widgets/leads-by-source-widget';
import { OwnerFinancialBoxes } from '@/components/widgets/owner-financial-boxes';
import { SalaryIncentiveWidget } from '@/modules/dashboard/salary-incentive-widget';
import { useDemoData } from '@/modules/demo/demo-data-context';
import { useAuth } from '@/modules/auth/auth-context';

interface DashboardShellProps {
  userName: string;
}

export function DashboardShell({ userName }: DashboardShellProps) {
  const { isSuperAdmin, canModule, isLoading: authLoading } = useAuth();
  const canSeeExpenses = isSuperAdmin || canModule('accounts', 'view');
  const { showDemoData } = useDemoData();
  const [leadsBySource, setLeadsBySource] = useState<Array<{ source: string; count: number }>>([]);
  const [recentActivity, setRecentActivity] = useState<DashboardActivityItem[]>([]);
  const [assignedFollowUps, setAssignedFollowUps] = useState<
    Array<{
      id: string;
      lead_id: string;
      lead_name: string | null;
      lead_phone: string | null;
      follow_up_type: string;
      scheduled_at: string;
      remarks: string | null;
      assigned_name: string | null;
      is_overdue: boolean;
    }>
  >([]);
  const [assignedSiteVisits, setAssignedSiteVisits] = useState<
    Array<{
      id: string;
      lead_id: string;
      lead_name: string | null;
      property_title: string | null;
      visit_date: string;
      assigned_name: string | null;
    }>
  >([]);
  const [stats, setStats] = useState<DashboardStats>({
    totalLeads: 0,
    newLeads: 0,
    pendingFollowUps: 0,
    siteVisitsToday: 0,
    closedDeals: 0,
    availableProperties: 0,
  });
  const [ownerFinancials, setOwnerFinancials] = useState<OwnerDashboardFinancials | null>(null);
  const [expenseData, setExpenseData] = useState<{
    last30Days: DailySpendPoint[];
    thisMonthTotal: number;
    todayTotal: number;
  }>({
    last30Days: [],
    thisMonthTotal: 0,
    todayTotal: 0,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchStats = async () => {
    try {
      setIsRefreshing(true);
      const requests: [Promise<Response>, Promise<Response> | null] = [
        fetch(`/api/dashboard/stats?include_demo=${showDemoData}`, { cache: 'no-store' }),
        canSeeExpenses ? fetch('/api/expenses', { cache: 'no-store' }) : null,
      ];

      const resStats = await requests[0];
      const resExp = requests[1] ? await requests[1] : null;

      if (resStats.ok) {
        const data = await resStats.json();
        if (data.stats) {
          setStats(data.stats);
        }
        if (data.leadsBySource) {
          setLeadsBySource(data.leadsBySource);
        }
        if (Array.isArray(data.recentActivity)) {
          setRecentActivity(data.recentActivity);
        }
        if (Array.isArray(data.assignedFollowUps)) {
          setAssignedFollowUps(data.assignedFollowUps);
        }
        if (Array.isArray(data.assignedSiteVisits)) {
          setAssignedSiteVisits(data.assignedSiteVisits);
        }
        setOwnerFinancials(data.ownerFinancials || null);
      }

      if (resExp && resExp.ok) {
        const expJson = await resExp.json();
        setExpenseData({
          last30Days: expJson.last30Days || [],
          thisMonthTotal: expJson.totals?.thisMonthTotal || 0,
          todayTotal: expJson.totals?.todayTotal || 0,
        });
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (authLoading) return;
    fetchStats();
    const handleToggle = () => fetchStats();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchStats();
      }
    };
    window.addEventListener('diksha_demo_toggle', handleToggle);
    window.addEventListener('focus', handleToggle);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('diksha_demo_toggle', handleToggle);
      window.removeEventListener('focus', handleToggle);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [showDemoData, canSeeExpenses, authLoading]);

  const metricCards = [
    {
      title: 'Total Leads',
      value: stats.totalLeads,
      icon: Users,
      href: '/leads',
      description: 'Active client pipeline in CRM',
      color: 'border-slate-200 text-slate-800',
      iconBg: 'bg-slate-100 text-slate-700',
    },
    {
      title: 'New Leads',
      value: stats.newLeads,
      icon: UserPlus,
      href: '/leads',
      description: 'Uncontacted newly received leads',
      color: 'border-amber-200/80 text-amber-900',
      iconBg: 'bg-amber-50 text-amber-600',
    },
    {
      title: 'Pending Follow-ups',
      value: stats.pendingFollowUps,
      icon: CalendarClock,
      href: '/follow-ups',
      description: 'Scheduled callbacks & tasks',
      color: 'border-slate-200 text-slate-800',
      iconBg: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Site Visits Today',
      value: stats.siteVisitsToday,
      icon: MapPin,
      href: '/site-visits',
      description: 'Confirmed client inspections today',
      color: 'border-slate-200 text-slate-800',
      iconBg: 'bg-indigo-50 text-indigo-600',
    },
    {
      title: 'Closed Deals',
      value: stats.closedDeals,
      icon: CheckCircle2,
      href: '/brokerage',
      description: 'Successfully closed transactions',
      color: 'border-slate-200 text-slate-800',
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Available Properties',
      value: stats.availableProperties,
      icon: Building2,
      href: '/properties',
      description: 'Active listings in inventory',
      color: 'border-slate-200 text-slate-800',
      iconBg: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-2xs sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-2xl">
              Welcome back, {userName || 'Agent'}
            </h1>
            <Badge variant="gold" className="text-[10px] whitespace-nowrap shrink-0">
              Live CRM
            </Badge>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Diksha Real Estate Operations Dashboard & Pipeline Control
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            onClick={fetchStats}
            disabled={isRefreshing}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-slate-500 ${
                isRefreshing ? 'animate-spin' : ''
              }`}
            />
            <span>Refresh Counts</span>
          </button>
        </div>
      </div>

      {/* Main Admin (Company Owner) 4 Financial Summary Boxes */}
      {isSuperAdmin && (
        <OwnerFinancialBoxes financials={ownerFinancials} isLoading={isLoading} />
      )}

      {/* 6 Real Database Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.title}
              className="relative overflow-hidden transition-all hover:border-slate-300 hover:shadow-xs group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                    {card.title}
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    {isLoading ? (
                      <div className="h-8 w-16 animate-pulse rounded bg-slate-200" />
                    ) : (
                      <span className="text-3xl font-extrabold tracking-tight text-[#0f172a]">
                        {card.value}
                      </span>
                    )}
                    <span className="text-xs text-slate-400">records</span>
                  </div>
                </div>
                <div className={`rounded-lg p-2.5 ${card.iconBg}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <span className="text-xs text-slate-500 truncate">{card.description}</span>
                <Link
                  href={card.href}
                  className="inline-flex min-h-[32px] shrink-0 items-center rounded-md px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50 group-hover:text-amber-800 group-hover:underline"
                >
                  View <ArrowUpRight className="ml-0.5 h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Automatic Salary & Live Incentive Widget (Self-scoped for staff, full team for Super Admin) */}
      <SalaryIncentiveWidget />

      {/* Operations Widgets Grid: 30-Day Expense Bar Chart (if authorized) + Expiring Agreements Widget */}
      <div className={`grid grid-cols-1 gap-6 ${canSeeExpenses ? 'lg:grid-cols-2' : ''}`}>
        {canSeeExpenses && (
          <div>
            <Expenses30DayChart
              data={expenseData.last30Days}
              monthTotal={expenseData.thisMonthTotal}
              todayTotal={expenseData.todayTotal}
              variant="compact"
            />
          </div>
        )}
        <div>
          <ExpiringAgreementsWidget />
        </div>
      </div>

      {/* Leads by Inflow Source Widget */}
      <div>
        <LeadsBySourceWidget sources={leadsBySource} includeDemo={showDemoData} />
      </div>

      {/* Assigned Follow-ups & Site Visits (Immediate visibility for Employees & Owner) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Pending Follow-ups</CardTitle>
              <CardDescription>
                {isSuperAdmin ? 'Active & overdue follow-ups across team' : 'Follow-ups assigned to you'}
              </CardDescription>
            </div>
            <Link
              href="/follow-ups"
              className="text-xs font-semibold text-amber-700 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              Open <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          {assignedFollowUps.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No pending follow-ups right now.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {assignedFollowUps.map((fu) => (
                <div key={fu.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {fu.lead_name || 'Client'}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-700">
                        {fu.follow_up_type}
                      </span>
                      {fu.is_overdue && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                          OVERDUE
                        </span>
                      )}
                    </div>
                    {fu.remarks && (
                      <p className="mt-0.5 text-[11px] text-slate-600 truncate">{fu.remarks}</p>
                    )}
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {fu.assigned_name} •{' '}
                      {new Date(fu.scheduled_at).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  {fu.lead_phone && (
                    <a
                      href={`tel:${fu.lead_phone}`}
                      className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Call
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Scheduled Site Visits</CardTitle>
              <CardDescription>
                {isSuperAdmin ? 'Upcoming client inspections across team' : 'Site visits assigned to you'}
              </CardDescription>
            </div>
            <Link
              href="/site-visits"
              className="text-xs font-semibold text-amber-700 hover:underline inline-flex items-center gap-1 shrink-0"
            >
              Open <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          {assignedSiteVisits.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No upcoming site visits scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {assignedSiteVisits.map((sv) => (
                <div key={sv.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {sv.lead_name || 'Client'}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                      {sv.property_title || 'Property'}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      {sv.assigned_name} •{' '}
                      {new Date(sv.visit_date).toLocaleString('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <Link
                    href="/site-visits"
                    className="shrink-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    View
                  </Link>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Real Estate Activity & Roster Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column: Recent Pipeline Activity */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Recent Activity Stream</CardTitle>
                <CardDescription>
                  Real-time audit log of CRM leads, properties, and calls
                </CardDescription>
              </div>
            </CardHeader>

            {/* Real database activity stream */}
            {isLoading ? (
              <div className="space-y-3 py-4">
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="py-8">
                <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-200 p-8 text-center">
                  <FolderGit2 className="h-8 w-8 text-slate-400" />
                  <h4 className="mt-2 text-sm font-semibold text-slate-800">
                    No activity yet
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs">
                    Activity will appear automatically once team members create leads or schedule follow-ups.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-900">
                          {item.title}
                        </span>
                        {item.lead_name && (
                          <Link
                            href="/leads"
                            className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            {item.lead_name}
                          </Link>
                        )}
                      </div>
                      {item.description && (
                        <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                          {item.description}
                        </p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        {item.actor_name ? `By ${item.actor_name}` : 'System'} •{' '}
                        {new Date(item.created_at).toLocaleString('en-IN', {
                          timeZone: 'Asia/Kolkata',
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Foundation Status & Quick Nav */}
        <div className="space-y-6">
          <Card className="border-amber-200/90 bg-gradient-to-br from-white to-amber-50/30">
            <div className="flex items-center gap-2 text-amber-800">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              <h3 className="text-sm font-semibold">Security & RLS Enforced</h3>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Row Level Security is active on every database table. Employees view only assigned or direct team records, while Administrators maintain organization-wide governance.
            </p>
            <div className="mt-4 border-t border-amber-200/60 pt-3">
              {isSuperAdmin ? (
                <Link
                  href="/employees"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800"
                >
                  Manage Employees & Permissions &rarr;
                </Link>
              ) : (
                <Link
                  href="/attendance"
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800"
                >
                  Daily Attendance & Check-In &rarr;
                </Link>
              )}
            </div>
          </Card>

          <Card>
            <CardTitle className="text-sm">
              {isSuperAdmin ? 'Company & Payroll Settings' : 'My Salary & Quick Actions'}
            </CardTitle>
            <p className="mt-1 text-xs text-slate-500">
              {isSuperAdmin
                ? 'Configure agency profile, salary rules, and special permissions.'
                : 'Track your live incentives, 6-month salary slips, and callbacks.'}
            </p>
            <div className="mt-4">
              {isSuperAdmin ? (
                <Link
                  href="/settings"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
                >
                  <Building className="h-3.5 w-3.5 text-slate-500" />
                  Edit Company &amp; Payroll Settings
                </Link>
              ) : (
                <Link
                  href="/salary-incentives"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 shadow-2xs hover:bg-slate-50 transition-colors"
                >
                  <CalendarClock className="h-3.5 w-3.5 text-amber-600" />
                  View My 6-Month Salary History
                </Link>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
