'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  UserRole,
  Profile,
  Employee,
  EmployeePermissions,
  CrmModule,
  ModulePermission,
  SpecialPrivilegeKey,
} from '@/lib/supabase/types';
import { createClient } from '@/lib/supabase/client';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  hasModuleAccess,
  hasSpecialAccess,
} from '@/lib/auth/permissions';

interface AuthContextType {
  user: { id: string; email?: string } | null;
  profile: Profile | null;
  employee: Employee | null;
  role: UserRole;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  permissions: EmployeePermissions;
  canModule: (crmModule: CrmModule, action?: keyof ModulePermission) => boolean;
  canSpecial: (privilege: SpecialPrivilegeKey) => boolean;
  isLoading: boolean;
  refreshAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  employee: null,
  role: 'employee',
  isAdmin: false,
  isSuperAdmin: false,
  permissions: DEFAULT_EMPLOYEE_PERMISSIONS,
  canModule: () => false,
  canSpecial: () => false,
  isLoading: true,
  refreshAuth: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [permissions, setPermissions] = useState<EmployeePermissions>(
    DEFAULT_EMPLOYEE_PERMISSIONS
  );
  const [isLoading, setIsLoading] = useState(true);

  const fetchAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setProfile(data.profile || null);
        setEmployee(data.employee || null);
        setPermissions(data.permissions || DEFAULT_EMPLOYEE_PERMISSIONS);
      } else {
        setUser(null);
        setProfile(null);
        setEmployee(null);
        setPermissions(DEFAULT_EMPLOYEE_PERMISSIONS);
      }
    } catch (err) {
      console.error('Error loading session:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAuth();

    // Listen to Supabase auth state changes
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        fetchAuth();
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
        setProfile(null);
        setEmployee(null);
        setPermissions(DEFAULT_EMPLOYEE_PERMISSIONS);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchAuth]);

  const role: UserRole = profile?.role || 'employee';
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isSuperAdmin = role === 'super_admin';

  const canModule = useCallback(
    (crmModule: CrmModule, action: keyof ModulePermission = 'view') =>
      hasModuleAccess(role, permissions, crmModule, action),
    [role, permissions]
  );

  const canSpecial = useCallback(
    (privilege: SpecialPrivilegeKey) => hasSpecialAccess(role, permissions, privilege),
    [role, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        employee,
        role,
        isAdmin,
        isSuperAdmin,
        permissions,
        canModule,
        canSpecial,
        isLoading,
        refreshAuth: fetchAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
