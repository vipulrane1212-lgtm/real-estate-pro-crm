'use client';

import React, { useEffect, useState } from 'react';
import { CompanySettingsForm } from '@/modules/settings/company-settings-form';
import { IntegrationsSettings } from '@/modules/settings/integrations-settings';
import { DemoDataSettings } from '@/modules/settings/demo-data-settings';
import { SalaryIncentiveSettings } from '@/modules/settings/salary-incentive-settings';
import { Building2, Share2, Database, IndianRupee } from 'lucide-react';
import { useAuth } from '@/modules/auth/auth-context';
import { AccessGuard } from '@/components/auth/access-guard';

type SettingsTab = 'company' | 'payroll' | 'integrations' | 'demo';

export default function SettingsPage() {
  const { isSuperAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>('company');

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam === 'payroll' && isSuperAdmin) {
        setActiveTab('payroll');
      } else if (tabParam === 'integrations' || tabParam === 'demo' || tabParam === 'company') {
        setActiveTab(tabParam);
      }
    } catch {
      // ignore
    }
  }, [isSuperAdmin]);

  return (
    <AccessGuard crmModule="settings" redirectTo="/dashboard">
      <div className="space-y-6">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTab('company')}
            className={`shrink-0 whitespace-nowrap flex items-center gap-2 rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'company'
                ? 'bg-slate-900 text-white shadow-2xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Building2 className="h-4 w-4" />
            Company Profile
          </button>

          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('payroll')}
              className={`shrink-0 whitespace-nowrap flex items-center gap-2 rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'payroll'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-amber-800 bg-amber-50 hover:bg-amber-100'
              }`}
            >
              <IndianRupee className="h-4 w-4 text-amber-500" />
              Salary &amp; Incentive Controls
            </button>
          )}

          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('integrations')}
              className={`shrink-0 whitespace-nowrap flex items-center gap-2 rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'integrations'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Share2 className="h-4 w-4" />
              Lead Channel Integrations
            </button>
          )}

          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('demo')}
              className={`shrink-0 whitespace-nowrap flex items-center gap-2 rounded-lg px-3.5 sm:px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                activeTab === 'demo'
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Database className="h-4 w-4" />
              Showcase &amp; Production Data
            </button>
          )}
        </div>

        {activeTab === 'company' && <CompanySettingsForm />}
        {activeTab === 'payroll' && isSuperAdmin && <SalaryIncentiveSettings />}
        {activeTab === 'integrations' && isSuperAdmin && <IntegrationsSettings />}
        {activeTab === 'demo' && isSuperAdmin && <DemoDataSettings />}
      </div>
    </AccessGuard>
  );
}
