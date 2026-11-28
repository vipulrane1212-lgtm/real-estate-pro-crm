'use client';

import React from 'react';
import { NeuralMonitorView } from '@/modules/neural/neural-monitor-view';
import { AccessGuard } from '@/components/auth/access-guard';

export default function NeuralMonitorPage() {
  return (
    <AccessGuard
      crmModule="neural_monitor"
      specialPrivilege="view_live_location"
      matchAny
      redirectTo="/dashboard"
    >
      <NeuralMonitorView />
    </AccessGuard>
  );
}
