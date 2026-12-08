'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarClock,
  MapPin,
  FileText,
  PhoneCall,
  MessageSquare,
  UserCheck,
  Percent,
  Receipt,
  BarChart3,
  Settings,
  X,
  Building,
  KeyRound,
  Layers,
  Network,
  Smartphone,
  Download,
  IndianRupee,
} from 'lucide-react';
import { UserRole } from '@/lib/supabase/types';
import { ANDROID_APK_DOWNLOAD_URL } from '@/lib/mobile-app';
import { useAuth } from '@/modules/auth/auth-context';

interface SidebarProps {
  userRole?: UserRole;
  isOpen: boolean;
  onClose: () => void;
  companyName?: string;
  logoUrl?: string | null;
}

export function Sidebar({
  isOpen,
  onClose,
  companyName = 'Diksha Real Estate',
  logoUrl,
}: SidebarProps) {
  const pathname = usePathname();
  const { isSuperAdmin, canModule, canSpecial } = useAuth();

  const navigationGroups: Array<{
    title: string;
    items: Array<{
      name: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      visible: boolean;
      badge?: string;
    }>;
  }> = [
    {
      title: 'Overview',
      items: [
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard, visible: true },
      ],
    },
    {
      title: 'Sales & Follow-Ups',
      items: [
        { name: 'Leads', href: '/leads', icon: Users, visible: isSuperAdmin || canModule('leads', 'view') },
        { name: 'Follow-ups', href: '/follow-ups', icon: CalendarClock, visible: isSuperAdmin || canModule('follow_ups', 'view') },
        { name: 'Calls', href: '/calls', icon: PhoneCall, visible: isSuperAdmin || canModule('calls', 'view') },
        { name: 'WhatsApp', href: '/whatsapp', icon: MessageSquare, visible: isSuperAdmin || canModule('whatsapp', 'view') },
        { name: 'Site Visits', href: '/site-visits', icon: MapPin, visible: isSuperAdmin || canModule('site_visits', 'view') },
      ],
    },
    {
      title: 'Inventory & Closings',
      items: [
        { name: 'Properties', href: '/properties', icon: Building2, visible: isSuperAdmin || canModule('properties', 'view') },
        { name: 'Rentals', href: '/rentals', icon: KeyRound, visible: isSuperAdmin || canModule('rentals', 'view') },
        { name: 'Client Projects', href: '/projects', icon: Layers, visible: isSuperAdmin || canModule('projects', 'view') },
        { name: 'Sale Property Brokerage', href: '/brokerage', icon: Percent, visible: isSuperAdmin || canModule('brokerage', 'view') },
        { name: 'Documents', href: '/documents', icon: FileText, visible: isSuperAdmin || canModule('documents', 'view') },
      ],
    },
    {
      title: 'Team & Payroll',
      items: [
        { name: 'Attendance', href: '/attendance', icon: UserCheck, visible: isSuperAdmin || canModule('attendance', 'view') },
        { name: 'Salary & Incentives', href: '/salary-incentives', icon: IndianRupee, visible: true, badge: 'AUTO' },
        { name: 'Employees', href: '/employees', icon: Building, visible: isSuperAdmin || canModule('employees', 'view') },
      ],
    },
    {
      title: 'Finance, Insights & Admin',
      items: [
        { name: 'Office Expenses', href: '/accounts', icon: Receipt, visible: isSuperAdmin || canModule('accounts', 'view') },
        {
          name: 'Reports',
          href: '/reports',
          icon: BarChart3,
          visible: isSuperAdmin || canModule('reports', 'view') || canSpecial('view_team_analytics'),
        },
        {
          name: 'Neural Monitor',
          href: '/neural-monitor',
          icon: Network,
          visible: isSuperAdmin || canModule('neural_monitor', 'view') || canSpecial('view_live_location'),
          badge: 'LIVE',
        },
        { name: 'Settings', href: '/settings', icon: Settings, visible: isSuperAdmin || canModule('settings', 'view') },
      ],
    },
  ];

  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.visible),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-[100dvh] lg:h-auto w-72 flex-col border-r border-slate-200 bg-white transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-6 bg-[#0f172a]">
          <Link href="/dashboard" className="flex items-center gap-3">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt={companyName}
                className="h-8 w-8 rounded object-contain bg-white p-0.5"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/40">
                <Building className="h-5 w-5" />
              </div>
            )}
            <div className="flex flex-col">
              <span className="text-sm font-bold tracking-tight text-white line-clamp-1">
                {companyName}
              </span>
              <span className="text-[10px] font-medium tracking-wider text-amber-400 uppercase">
                Real Estate CRM
              </span>
            </div>
          </Link>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {visibleGroups.map((group) => (
            <div key={group.title}>
              <div className="px-2 pb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                {group.title}
              </div>
              <nav className="space-y-1">
                {group.items.map((item) => {
                  const isActive = pathname === item.href;
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => onClose()}
                      className={`group flex items-center justify-between rounded-lg px-3 py-2.5 sm:py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-[#0f172a] text-white shadow-xs'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-[#0f172a]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-amber-400'
                              : 'text-slate-400 group-hover:text-[#0f172a]'
                          }`}
                        />
                        <span>{item.name}</span>
                      </div>
                      {item.badge && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            isActive
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-200 p-4 bg-slate-50">
          <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-900">
              <span className="inline-flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                Android Field App
              </span>
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            </div>
            <p className="text-[11px] text-amber-800/90 leading-relaxed">
              Background GPS, Live Selfie Camera &amp; Lock-Screen Alarms.
            </p>
            <a
              href={ANDROID_APK_DOWNLOAD_URL}
              download="Diksha-CRM-Mobile.apk"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0f172a] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1e293b] transition-colors shadow-2xs"
            >
              <Download className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>Download APK</span>
            </a>
          </div>
        </div>
      </aside>
    </>
  );
}
