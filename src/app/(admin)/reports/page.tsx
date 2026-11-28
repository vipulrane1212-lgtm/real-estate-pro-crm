'use client';

import React from 'react';
import { ReportsDashboard } from '@/modules/reports/reports-dashboard';
import { AccessGuard } from '@/components/auth/access-guard';

export default function ReportsPage() {
  return (
    <AccessGuard
      crmModule="reports"
      specialPrivilege="view_team_analytics"
      matchAny
      redirectTo="/dashboard"
    >
      <ReportsDashboard />
    </AccessGuard>
  );
}
