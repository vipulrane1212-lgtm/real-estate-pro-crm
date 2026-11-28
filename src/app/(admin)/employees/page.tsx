'use client';

import React from 'react';
import { EmployeeManagement } from '@/modules/employees/employee-management';
import { AccessGuard } from '@/components/auth/access-guard';

export default function EmployeesPage() {
  return (
    <AccessGuard crmModule="employees" redirectTo="/dashboard">
      <EmployeeManagement />
    </AccessGuard>
  );
}
