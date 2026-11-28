'use client';

import React from 'react';
import { ExpensesManagement } from '@/modules/expenses/expenses-management';
import { AccessGuard } from '@/components/auth/access-guard';

export default function AccountsPage() {
  return (
    <AccessGuard crmModule="accounts" redirectTo="/dashboard">
      <ExpensesManagement />
    </AccessGuard>
  );
}
