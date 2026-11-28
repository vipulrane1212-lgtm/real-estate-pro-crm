'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert, Loader2, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/modules/auth/auth-context';
import { CrmModule, ModulePermission, SpecialPrivilegeKey } from '@/lib/supabase/types';

interface AccessGuardProps {
  children: React.ReactNode;
  superAdminOnly?: boolean;
  crmModule?: CrmModule;
  action?: keyof ModulePermission;
  specialPrivilege?: SpecialPrivilegeKey;
  matchAny?: boolean;
  redirectTo?: string;
}

export function AccessGuard({
  children,
  superAdminOnly = false,
  crmModule,
  action = 'view',
  specialPrivilege,
  matchAny = false,
  redirectTo,
}: AccessGuardProps) {
  const router = useRouter();
  const { isLoading, isSuperAdmin, canModule, canSpecial } = useAuth();

  let allowed = true;
  if (!isLoading) {
    if (superAdminOnly) {
      allowed = isSuperAdmin;
    } else if (matchAny) {
      const checks: boolean[] = [];
      if (crmModule) checks.push(canModule(crmModule, action));
      if (specialPrivilege) checks.push(canSpecial(specialPrivilege));
      allowed = isSuperAdmin || (checks.length > 0 && checks.some(Boolean));
    } else {
      if (crmModule && !canModule(crmModule, action)) {
        allowed = false;
      }
      if (specialPrivilege && !canSpecial(specialPrivilege)) {
        allowed = false;
      }
    }
  }

  useEffect(() => {
    if (!isLoading && !allowed && redirectTo) {
      router.replace(redirectTo);
    }
  }, [isLoading, allowed, redirectTo, router]);

  if (isLoading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-amber-500" />
          Verifying access permissions...
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-lg py-16">
        <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Access Restricted by Main Admin
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            {superAdminOnly
              ? 'This control center is strictly reserved for the Super Admin (Main Owner).'
              : 'You do not currently have special permission from the Super Admin to view this module.'}
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
