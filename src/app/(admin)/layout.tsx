'use client';

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/modules/auth/auth-context';
import { DemoDataProvider } from '@/modules/demo/demo-data-context';
import { Sidebar } from '@/components/layout/sidebar';
import { Topbar } from '@/components/layout/topbar';
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav';
import { FollowUpAlarmOverlay } from '@/components/reminders/follow-up-alarm-overlay';
import { VoiceAlertAnnouncer } from '@/components/reminders/voice-alert-announcer';

function AdminLayoutContent({ children }: { children: React.ReactNode }) {
  const { profile, user, role } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [companyBranding, setCompanyBranding] = useState<{
    companyName: string;
    logoUrl: string | null;
  }>({
    companyName: 'Diksha Real Estate',
    logoUrl: '/diksha-logo.jpg',
  });

  useEffect(() => {
    let active = true;
    fetch('/api/settings/company', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.settings) {
          setCompanyBranding({
            companyName: data.settings.company_name || 'Diksha Real Estate',
            logoUrl: data.settings.logo_url || '/diksha-logo.jpg',
          });
        }
      })
      .catch(() => {});

    const handleUpdate = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail) {
        setCompanyBranding({
          companyName: detail.company_name || 'Diksha Real Estate',
          logoUrl: detail.logo_url || '/diksha-logo.jpg',
        });
      }
    };
    window.addEventListener('diksha_company_settings_updated', handleUpdate);
    return () => {
      active = false;
      window.removeEventListener('diksha_company_settings_updated', handleUpdate);
    };
  }, []);

  return (
    <div className="flex min-h-screen bg-[#f8fafc] overflow-x-clip">
      {/* Follow-up Loud Alarm Overlay (Unmissable full-screen reminder) */}
      <FollowUpAlarmOverlay />

      {/* Sidebar Navigation */}
      <Sidebar
        userRole={role}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        companyName={companyBranding.companyName}
        logoUrl={companyBranding.logoUrl}
      />

      {/* Main App Container */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Agreement / Renewal Voice Alert & Banner */}
        <VoiceAlertAnnouncer />

        <Topbar
          userName={profile?.full_name || 'Agent'}
          userEmail={user?.email}
          userRole={role}
          onMenuToggle={() => setSidebarOpen(prev => !prev)}
        />

        <main className="flex-1 px-3 py-4 pb-24 sm:p-6 lg:p-8 lg:pb-8 min-w-0">
          <div className="w-full min-w-0">{children}</div>
        </main>
      </div>

      {/* Sticky Mobile Bottom Navigation Bar */}
      <MobileBottomNav onOpenMenu={() => setSidebarOpen(true)} />
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <DemoDataProvider>
        <AdminLayoutContent>{children}</AdminLayoutContent>
      </DemoDataProvider>
    </AuthProvider>
  );
}
