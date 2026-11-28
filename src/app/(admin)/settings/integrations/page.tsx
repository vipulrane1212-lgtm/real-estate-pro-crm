'use client';

import React from 'react';
import { IntegrationsSettings } from '@/modules/settings/integrations-settings';
import { AccessGuard } from '@/components/auth/access-guard';

export default function IntegrationsPage() {
  return (
    <AccessGuard superAdminOnly redirectTo="/dashboard">
      <IntegrationsSettings />
    </AccessGuard>
  );
}
