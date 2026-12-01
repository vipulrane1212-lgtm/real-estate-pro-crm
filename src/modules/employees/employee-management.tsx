'use client';

import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  CheckCircle,
  XCircle,
  Settings2,
  Calendar,
  Phone,
  Mail,
  RefreshCw,
  Loader2,
  UserCheck,
  PhoneCall,
  MapPin,
  CalendarCheck,
  TrendingUp,
  Award,
  Users,
  IndianRupee,
  Shield,
} from 'lucide-react';
import {
  CompensationTier,
  Employee,
  EmployeeDailyReport,
  EmployeePermissions,
  IncentiveMode,
  IncentiveScope,
  PayrollSettings,
  SpecialPrivilegeKey,
  UserRole,
} from '@/lib/supabase/types';
import {
  getCompensationTierLabel,
  resolveTierPresetValues,
} from '@/lib/payroll/incentive-calculator';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { EmptyState } from '@/components/ui/empty-state';
import { useAuth } from '@/modules/auth/auth-context';
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  DEFAULT_TRUSTED_ADMIN_PERMISSIONS,
  MODULE_CATALOG,
  SPECIAL_PRIVILEGE_CATALOG,
} from '@/lib/auth/permissions';

interface PerformancePayload {
  performance: EmployeeDailyReport[];
  todayTotals: {
    leadsAssigned: number;
    callsLogged: number;
    visitsCompleted: number;
    followupsCompleted: number;
  };
  leaderboard: Array<{
    rank: number;
    employee_id: string;
    name: string;
    designation: string;
    deals_closed: number;
    brokerage_earned: number;
    active_leads: number;
  }>;
}

export function EmployeeManagement() {
  const { isSuperAdmin } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [perfData, setPerfData] = useState<PerformancePayload | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'roster' | 'performance' | 'leaderboard'>('roster');

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditPermsModalOpen, setIsEditPermsModalOpen] = useState(false);
  const [isEditCompModalOpen, setIsEditCompModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Create form state
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    designation: '',
    joiningDate: '',
    role: 'employee' as 'employee' | 'admin',
    compensationTier: 'field_option_a' as CompensationTier,
    fixedSalary: 10000,
    incentiveScope: 'individual' as IncentiveScope,
    incentiveMode: 'percentage_above_threshold' as IncentiveMode,
    incentiveThreshold: 50000,
    incentiveBlockSize: 0,
    incentivePercentage: 10,
    includeInPayroll: true,
    permissions: DEFAULT_EMPLOYEE_PERMISSIONS as EmployeePermissions,
  });

  // Edit compensation form state
  const [compForm, setCompForm] = useState({
    compensationTier: 'field_option_a' as CompensationTier,
    fixedSalary: 10000,
    incentiveScope: 'individual' as IncentiveScope,
    incentiveMode: 'percentage_above_threshold' as IncentiveMode,
    incentiveThreshold: 50000,
    incentiveBlockSize: 0,
    incentivePercentage: 10,
    includeInPayroll: true,
  });

  const [payrollDefaults, setPayrollDefaults] = useState<Partial<PayrollSettings> | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Editing permissions & role state
  const [editingPermissions, setEditingPermissions] = useState<EmployeePermissions>({});
  const [editingRole, setEditingRole] = useState<UserRole>('employee');

  const fetchData = async () => {
    try {
      setIsRefreshing(true);
      const [empRes, perfRes] = await Promise.all([
        fetch('/api/employees'),
        fetch('/api/employees/performance'),
      ]);

      if (empRes.ok) {
        const empJson = await empRes.json();
        setEmployees(empJson.employees || []);
      }

      if (perfRes.ok) {
        const perfJson = await perfRes.json();
        setPerfData(perfJson);
      }

      if (isSuperAdmin) {
        const payRes = await fetch('/api/payroll/settings');
        if (payRes.ok) {
          const payJson = await payRes.json();
          setPayrollDefaults(payJson.settings || null);
        }
      }
    } catch (err) {
      console.error('Failed to load employee data:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const applyCreateTierPreset = (tier: CompensationTier) => {
    if (tier === 'custom') {
      setFormData((prev) => ({ ...prev, compensationTier: 'custom' }));
      return;
    }
    const preset = resolveTierPresetValues(tier, payrollDefaults);
    setFormData((prev) => ({
      ...prev,
      compensationTier: preset.compensationTier,
      fixedSalary: preset.fixedSalary,
      incentiveScope: preset.incentiveScope,
      incentiveMode: preset.incentiveMode,
      incentiveThreshold: preset.incentiveThreshold,
      incentiveBlockSize: preset.incentiveBlockSize,
      incentivePercentage: preset.incentivePercentage,
    }));
  };

  const applyEditTierPreset = (tier: CompensationTier) => {
    if (tier === 'custom') {
      setCompForm((prev) => ({ ...prev, compensationTier: 'custom' }));
      return;
    }
    const preset = resolveTierPresetValues(tier, payrollDefaults);
    setCompForm((prev) => ({
      ...prev,
      compensationTier: preset.compensationTier,
      fixedSalary: preset.fixedSalary,
      incentiveScope: preset.incentiveScope,
      incentiveMode: preset.incentiveMode,
      incentiveThreshold: preset.incentiveThreshold,
      incentiveBlockSize: preset.incentiveBlockSize,
      incentivePercentage: preset.incentivePercentage,
    }));
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const res = await fetch('/api/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create employee');
      }

      setSuccessMessage('Employee account, salary rule & permissions created cleanly.');
      setIsCreateModalOpen(false);
      setFormData({
        fullName: '',
        email: '',
        password: '',
        phone: '',
        designation: '',
        joiningDate: new Date().toISOString().split('T')[0],
        role: 'employee',
        compensationTier: 'field_option_a',
        fixedSalary: Number(payrollDefaults?.field_default_fixed_salary ?? 10000),
        incentiveScope: 'individual',
        incentiveMode: 'percentage_above_threshold',
        incentiveThreshold: Number(payrollDefaults?.field_default_threshold ?? 50000),
        incentiveBlockSize: 0,
        incentivePercentage: Number(payrollDefaults?.field_fixed_incentive_percentage ?? 10),
        includeInPayroll: true,
        permissions: DEFAULT_EMPLOYEE_PERMISSIONS,
      });
      fetchData();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Creation error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (employee: Employee) => {
    try {
      const newStatus = !employee.is_active;
      const res = await fetch(`/api/employees/${employee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: newStatus }),
      });

      if (res.ok) {
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update status');
      }
    } catch (err) {
      console.error('Failed to toggle employee status:', err);
    }
  };

  const openCreateModal = () => {
    setErrorMessage('');
    setFormData((prev) => ({
      ...prev,
      joiningDate: prev.joiningDate || new Date().toISOString().split('T')[0],
    }));
    setIsCreateModalOpen(true);
  };

  const openPermissionsModal = (emp: Employee) => {
    setSelectedEmployee(emp);
    setEditingPermissions(emp.permissions || DEFAULT_EMPLOYEE_PERMISSIONS);
    setEditingRole(emp.profile?.role || 'employee');
    setIsEditPermsModalOpen(true);
  };

  const openCompensationModal = (emp: Employee) => {
    setSelectedEmployee(emp);
    setCompForm({
      compensationTier: emp.compensation_tier || 'field_option_a',
      fixedSalary: Number(emp.fixed_salary ?? 10000),
      incentiveScope: emp.incentive_scope || 'individual',
      incentiveMode: emp.incentive_mode || 'percentage_above_threshold',
      incentiveThreshold: Number(emp.incentive_threshold ?? 50000),
      incentiveBlockSize: Number(emp.incentive_block_size ?? 0),
      incentivePercentage: Number(emp.incentive_percentage ?? 10),
      includeInPayroll: emp.include_in_payroll !== false,
    });
    setIsEditCompModalOpen(true);
  };

  const handlePermissionChange = (
    moduleKey: string,
    action: 'view' | 'create' | 'edit' | 'delete',
    value: boolean
  ) => {
    setEditingPermissions((prev) => {
      const existingMod = prev[moduleKey] as
        | { view?: boolean; create?: boolean; edit?: boolean; delete?: boolean }
        | undefined;
      const currentMod = existingMod || { view: false, create: false, edit: false, delete: false };
      return {
        ...prev,
        [moduleKey]: {
          view: Boolean(currentMod.view),
          create: Boolean(currentMod.create),
          edit: Boolean(currentMod.edit),
          delete: Boolean(currentMod.delete),
          [action]: value,
        },
      };
    });
  };

  const handleSpecialPrivilegeChange = (key: SpecialPrivilegeKey, value: boolean) => {
    setEditingPermissions((prev) => ({
      ...prev,
      special: {
        ...(prev.special || {}),
        [key]: value,
      },
    }));
  };

  const handleSavePermissions = async () => {
    if (!selectedEmployee) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/employees/${selectedEmployee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          permissions: editingPermissions,
          role: editingRole,
        }),
      });

      if (res.ok) {
        setSuccessMessage(
          `Updated permissions & special trust access for ${selectedEmployee.profile?.full_name || 'staff member'}.`
        );
        setIsEditPermsModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update permissions');
      }
    } catch (err) {
      console.error('Failed to update permissions:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveCompensation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/employees/${selectedEmployee.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          compensationTier: compForm.compensationTier,
          fixedSalary: compForm.fixedSalary,
          incentiveScope: compForm.incentiveScope,
          incentiveMode: compForm.incentiveMode,
          incentiveThreshold: compForm.incentiveThreshold,
          incentiveBlockSize: compForm.incentiveBlockSize,
          incentivePercentage: compForm.incentivePercentage,
          incentiveBlockReward: null,
          includeInPayroll: compForm.includeInPayroll,
        }),
      });

      if (res.ok) {
        setSuccessMessage(
          `Salary & threshold settings saved for ${selectedEmployee.profile?.full_name || 'employee'}.`
        );
        setIsEditCompModalOpen(false);
        fetchData();
      } else {
        const err = await res.json();
        alert(err.error || 'Failed to update salary rule');
      }
    } catch (err) {
      console.error('Failed updating compensation:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayTotals = perfData?.todayTotals || {
    leadsAssigned: 0,
    callsLogged: 0,
    visitsCompleted: 0,
    followupsCompleted: 0,
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Employee, Salary &amp; Trust Permissions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {isSuperAdmin
              ? 'Owner Control Center: Manage staff accounts, salaries, incentive thresholds, and special access grants.'
              : 'Team performance telemetry & directory.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchData}
            disabled={isRefreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          {isSuperAdmin && (
            <Button variant="primary" size="sm" onClick={openCreateModal}>
              <UserPlus className="h-4 w-4" />
              Add Employee
            </Button>
          )}
        </div>
      </div>

      {successMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {successMessage}
        </div>
      )}

      {/* Daily Metrics */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
              Leads Assigned Today
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Users className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{todayTotals.leadsAssigned}</span>
            <span className="text-xs text-slate-500">across team</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
              Calls Logged Today
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <PhoneCall className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{todayTotals.callsLogged}</span>
            <span className="text-xs text-slate-500">client interactions</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
              Visits Done Today
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
              <MapPin className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{todayTotals.visitsCompleted}</span>
            <span className="text-xs text-slate-500">site inspections</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-slate-500">
              Follow-ups Completed
            </span>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <CalendarCheck className="h-4.5 w-4.5" />
            </div>
          </div>
          <div className="mt-2 sm:mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{todayTotals.followupsCompleted}</span>
            <span className="text-xs text-slate-500">scheduled tasks</span>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center border-b border-slate-200 gap-4 sm:gap-6 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab('roster')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px ${
            activeTab === 'roster'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Team Roster &amp; Access ({employees.length})
        </button>
        <button
          onClick={() => setActiveTab('performance')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px ${
            activeTab === 'performance'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Daily &amp; Monthly Reports
        </button>
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`shrink-0 whitespace-nowrap pb-3 text-xs sm:text-sm font-semibold transition-colors cursor-pointer border-b-2 -mb-px ${
            activeTab === 'leaderboard'
              ? 'border-amber-500 text-amber-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Agent Leaderboard
        </button>
      </div>

      {/* TAB 1: Team Roster */}
      {activeTab === 'roster' && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-200 px-6 py-4 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-900">
              Employee Directory ({employees.length})
            </h3>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center p-12">
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
              <span className="ml-2 text-sm text-slate-500">Loading roster...</span>
            </div>
          ) : employees.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No data yet"
                description="No employee accounts have been created yet."
                icon={UserCheck}
                actionText={isSuperAdmin ? 'Add Employee' : undefined}
                onAction={isSuperAdmin ? openCreateModal : undefined}
              />
            </div>
          ) : (
            <>
              {/* Mobile Roster Cards */}
              <div className="divide-y divide-slate-200 md:hidden">
                {employees.map((emp) => {
                  const profile = emp.profile;
                  const isActive = emp.is_active;
                  const isOwnerRow = profile?.role === 'super_admin';

                  return (
                    <div key={emp.id} className="p-4 space-y-3 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 truncate">
                            {profile?.full_name || 'Agent'}
                          </div>
                          <div className="text-xs text-slate-600 font-medium">
                            {emp.designation} &bull;{' '}
                            <span className="capitalize">{profile?.role?.replace('_', ' ') || 'employee'}</span>
                          </div>
                        </div>
                        {isActive ? (
                          <Badge variant="success" className="gap-1 shrink-0">
                            <CheckCircle className="h-3 w-3" /> Active
                          </Badge>
                        ) : (
                          <Badge variant="danger" className="gap-1 shrink-0">
                            <XCircle className="h-3 w-3" /> Inactive
                          </Badge>
                        )}
                      </div>

                      {isSuperAdmin && emp.include_in_payroll && (
                        <div className="rounded-lg bg-amber-50/70 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center justify-between">
                          <span>Fixed: <strong>₹{(emp.fixed_salary ?? 0).toLocaleString('en-IN')}</strong></span>
                          <span>
                            {emp.incentive_mode === 'completed_blocks'
                              ? `${emp.incentive_percentage}% / ₹${((emp.incentive_block_size || 100000) / 1000).toFixed(0)}k block`
                              : (emp.incentive_threshold ?? 0) === 0
                              ? `${emp.incentive_percentage}% from ₹0`
                              : `${emp.incentive_percentage}% > ₹${((emp.incentive_threshold || 0) / 1000).toFixed(0)}k`}
                          </span>
                        </div>
                      )}

                      <div className="space-y-1 text-xs text-slate-500">
                        {profile?.email && (
                          <div className="flex items-center gap-1.5 truncate">
                            <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{profile.email}</span>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-3">
                          {profile?.phone && (
                            <span className="flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5 text-slate-400" />
                              {profile.phone}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            Joined {emp.joining_date || 'N/A'}
                          </span>
                        </div>
                      </div>

                      {isSuperAdmin && !isOwnerRow && (
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openCompensationModal(emp)}
                            className="flex-1 text-emerald-800 border-emerald-200 bg-emerald-50/50"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Salary
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openPermissionsModal(emp)}
                            className="flex-1 text-amber-800 border-amber-200 bg-amber-50/50"
                          >
                            <Settings2 className="h-3.5 w-3.5" />
                            Trust Access
                          </Button>
                          <Button
                            variant={isActive ? 'outline' : 'secondary'}
                            size="sm"
                            onClick={() => handleToggleStatus(emp)}
                          >
                            {isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Employee</th>
                      <th className="px-6 py-3">Role &amp; Designation</th>
                      {isSuperAdmin && <th className="px-6 py-3">Salary &amp; Incentive Rule</th>}
                      <th className="px-6 py-3">Status</th>
                      {isSuperAdmin && <th className="px-6 py-3">Special Permissions</th>}
                      {isSuperAdmin && <th className="px-6 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {employees.map((emp) => {
                      const profile = emp.profile;
                      const isActive = emp.is_active;
                      const isOwnerRow = profile?.role === 'super_admin';
                      const specialGrantedCount = Object.values(emp.permissions?.special || {}).filter(Boolean).length;

                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="px-6 py-4">
                            <div className="font-semibold text-slate-900">
                              {profile?.full_name || 'Agent'}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                              {profile?.email && (
                                <span className="flex items-center gap-1 text-slate-600">
                                  <Mail className="h-3 w-3 text-slate-400" />
                                  {profile.email}
                                </span>
                              )}
                              {profile?.phone && (
                                <span className="flex items-center gap-1 text-slate-600">
                                  <Phone className="h-3 w-3 text-slate-400" />
                                  {profile.phone}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="font-medium text-slate-800">{emp.designation}</div>
                            <div className="text-xs text-slate-500 capitalize">
                              {profile?.role === 'super_admin'
                                ? 'Owner'
                                : profile?.role === 'admin'
                                ? 'Trusted Admin'
                                : 'Field Employee'}
                            </div>
                          </td>

                          {isSuperAdmin && (
                            <td className="px-6 py-4">
                              {isOwnerRow || emp.include_in_payroll === false ? (
                                <span className="text-xs text-slate-400">Owner (Not in payroll)</span>
                              ) : (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs text-slate-900">
                                      ₹{(emp.fixed_salary ?? 0).toLocaleString('en-IN')}/mo
                                    </span>
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                      {getCompensationTierLabel(emp.compensation_tier)}
                                    </span>
                                    <button
                                      onClick={() => openCompensationModal(emp)}
                                      className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {emp.incentive_mode === 'completed_blocks'
                                      ? `0 up to ₹${((emp.incentive_threshold || 0) / 1000).toFixed(0)}k; ${emp.incentive_percentage}% per ₹${((emp.incentive_block_size || 100000) / 1000).toFixed(0)}k (${emp.incentive_scope})`
                                      : (emp.incentive_threshold ?? 0) === 0
                                      ? `No limit — ${emp.incentive_percentage}% from ₹0 (${emp.incentive_scope})`
                                      : `0 up to ₹${((emp.incentive_threshold || 0) / 1000).toFixed(0)}k; ${emp.incentive_percentage}% above (${emp.incentive_scope})`}
                                  </div>
                                </div>
                              )}
                            </td>
                          )}

                          <td className="px-6 py-4">
                            {isActive ? (
                              <Badge variant="success" className="gap-1">
                                <CheckCircle className="h-3 w-3" /> Active
                              </Badge>
                            ) : (
                              <Badge variant="danger" className="gap-1">
                                <XCircle className="h-3 w-3" /> Inactive
                              </Badge>
                            )}
                          </td>

                          {isSuperAdmin && (
                            <td className="px-6 py-4">
                              {isOwnerRow ? (
                                <Badge variant="gold" className="gap-1 text-[10px]">
                                  <Shield className="h-3 w-3" /> Root God Access
                                </Badge>
                              ) : (
                                <button
                                  onClick={() => openPermissionsModal(emp)}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline cursor-pointer"
                                >
                                  <Settings2 className="h-3.5 w-3.5" />
                                  Configure Access ({specialGrantedCount} special)
                                </button>
                              )}
                            </td>
                          )}

                          {isSuperAdmin && (
                            <td className="px-6 py-4 text-right">
                              {!isOwnerRow && (
                                <Button
                                  variant={isActive ? 'outline' : 'secondary'}
                                  size="sm"
                                  onClick={() => handleToggleStatus(emp)}
                                >
                                  {isActive ? 'Deactivate' : 'Activate'}
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      )}

      {/* TAB 2: Daily & Monthly Reports */}
      {activeTab === 'performance' && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-200 px-4 sm:px-6 py-4 bg-slate-50/50">
            <h3 className="text-sm font-semibold text-slate-900">
              Real-Time Daily &amp; Monthly Activity Reports
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live breakdown of leads assigned today, calls logged, visits done, and monthly deals
            </p>
          </div>

          {!perfData?.performance || perfData.performance.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No data yet"
                description="No employee activity recorded yet."
                icon={TrendingUp}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Employee</th>
                    <th className="px-4 py-3 text-center">Today Leads</th>
                    <th className="px-4 py-3 text-center">Today Calls</th>
                    <th className="px-4 py-3 text-center">Today Visits</th>
                    <th className="px-4 py-3 text-center">Today Follow-ups</th>
                    <th className="px-4 py-3 text-center">Month Deals</th>
                    <th className="px-6 py-3 text-right">Month Brokerage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {perfData.performance.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">{p.designation}</div>
                      </td>
                      <td className="px-4 py-4 text-center font-semibold text-slate-900">
                        {p.today.leadsAssigned}
                      </td>
                      <td className="px-4 py-4 text-center font-semibold text-emerald-600">
                        {p.today.callsLogged}
                      </td>
                      <td className="px-4 py-4 text-center font-semibold text-purple-600">
                        {p.today.visitsDone}
                      </td>
                      <td className="px-4 py-4 text-center font-semibold text-amber-600">
                        {p.today.followupsCompleted}
                      </td>
                      <td className="px-4 py-4 text-center font-bold text-slate-900">
                        {p.thisMonth.dealsClosed}
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-emerald-700">
                        ₹{p.thisMonth.brokerageEarned.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Agent Leaderboard */}
      {activeTab === 'leaderboard' && (
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-200 px-4 sm:px-6 py-4 bg-slate-50/50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Award className="h-4.5 w-4.5 text-amber-500" />
                Agent Performance Leaderboard
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by total deals closed and gross brokerage brought into the firm
              </p>
            </div>
          </div>

          {!perfData?.leaderboard || perfData.leaderboard.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No data yet"
                description="Leaderboard will rank agents as deals and brokerage are registered."
                icon={Award}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Rank</th>
                    <th className="px-6 py-3">Agent</th>
                    <th className="px-6 py-3">Designation</th>
                    <th className="px-4 py-3 text-center">Active Leads</th>
                    <th className="px-4 py-3 text-center">Deals Closed</th>
                    <th className="px-6 py-3 text-right">Total Brokerage Earned</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {perfData.leaderboard.map((agent) => (
                    <tr key={agent.employee_id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-4 font-bold text-amber-700">#{agent.rank}</td>
                      <td className="px-6 py-4 font-semibold text-slate-900">{agent.name}</td>
                      <td className="px-6 py-4 text-slate-500">{agent.designation}</td>
                      <td className="px-4 py-4 text-center font-medium text-slate-700">
                        {agent.active_leads}
                      </td>
                      <td className="px-4 py-4 text-center font-bold text-slate-900">
                        {agent.deals_closed}
                      </td>
                      <td className="px-6 py-4 text-right font-bold text-emerald-700">
                        ₹{agent.brokerage_earned.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Modal: Create Employee (with Salary, Threshold & Trust Setup) */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Add New Employee & Salary Structure"
        description="Owner only: Create login credentials, configure Fixed Salary & Incentive Thresholds, and choose trust level."
        maxWidth="xl"
      >
        <form onSubmit={handleCreateEmployee} className="space-y-4">
          {errorMessage && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name *</label>
              <input
                type="text"
                required
                value={formData.fullName}
                onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Rohan Sharma"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Role Trust Level *</label>
              <select
                value={formData.role}
                onChange={(e) => {
                  const newRole = e.target.value === 'admin' ? 'admin' : 'employee';
                  setFormData((prev) => ({
                    ...prev,
                    role: newRole,
                    permissions:
                      newRole === 'admin'
                        ? DEFAULT_TRUSTED_ADMIN_PERMISSIONS
                        : DEFAULT_EMPLOYEE_PERMISSIONS,
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="employee">Field Employee (Isolated Self Data Only)</option>
                <option value="admin">Trusted Admin (Management / Custom Grants)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Email Address (Login) *</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="rohan@diksharealestate.com"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Temporary Password *</label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="••••••••••••"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Designation *</label>
              <input
                type="text"
                required
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Sales Executive"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone Number</label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="+91 98765 00000"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Joining Date</label>
              <input
                type="date"
                value={formData.joiningDate}
                onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Salary & Incentive Threshold Setup Box */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <IndianRupee className="h-4 w-4 text-amber-600" />
                Salary &amp; Incentive Threshold Setup
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['field_option_a', 'field_option_b', 'only_incentive', 'management', 'custom'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyCreateTierPreset(preset)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                      formData.compensationTier === preset
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-amber-200 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {preset === 'field_option_a'
                      ? 'Field Opt A (₹10k + 10% > ₹50k)'
                      : preset === 'field_option_b'
                      ? 'Field Opt B (₹15k + 10% > ₹1L)'
                      : preset === 'only_incentive'
                      ? 'Only Incentive (₹0 + 25%)'
                      : preset === 'management'
                      ? 'Management (₹20k + 2% > ₹2L)'
                      : 'Custom Rule'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Fixed Salary (₹/mo)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={formData.fixedSalary}
                  onChange={(e) =>
                    setFormData({ ...formData, fixedSalary: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Business Scope
                </label>
                <select
                  value={formData.incentiveScope}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      incentiveScope: e.target.value as IncentiveScope,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="individual">Own Closed Business</option>
                  <option value="company">Company Total Business</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Calculation Mode
                </label>
                <select
                  value={formData.incentiveMode}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      incentiveMode: e.target.value as IncentiveMode,
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="percentage_above_threshold">% Above Threshold</option>
                  <option value="completed_blocks">Completed Blocks (Step)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Exempt Buffer (₹0 up to)
                </label>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={formData.incentiveThreshold}
                  onChange={(e) =>
                    setFormData({ ...formData, incentiveThreshold: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>

              {formData.incentiveMode === 'completed_blocks' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Block Size (e.g. ₹1L or ₹2L)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={10000}
                    value={formData.incentiveBlockSize || 100000}
                    onChange={(e) =>
                      setFormData({ ...formData, incentiveBlockSize: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-700">
                  Incentive Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={formData.incentivePercentage}
                  onChange={(e) =>
                    setFormData({ ...formData, incentivePercentage: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
              Create Account &amp; Save Rules
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Edit Existing Employee Salary & Threshold Controls */}
      <Modal
        isOpen={isEditCompModalOpen}
        onClose={() => setIsEditCompModalOpen(false)}
        title={`Edit Salary & Threshold: ${selectedEmployee?.profile?.full_name || 'Agent'}`}
        description="Owner control over Fixed Salary, Exempt Buffer, Block Size, and Incentive %."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveCompensation} className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['field_option_a', 'field_option_b', 'only_incentive', 'management', 'custom'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => applyEditTierPreset(tier)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  compForm.compensationTier === tier
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tier === 'field_option_a'
                  ? 'Field Opt A (₹10k / 10%)'
                  : tier === 'field_option_b'
                  ? 'Field Opt B (₹15k / 10%)'
                  : tier === 'only_incentive'
                  ? 'Only Incentive (₹0 / 25%)'
                  : tier === 'management'
                  ? 'Management (₹20k / 2%)'
                  : 'Custom'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Fixed Monthly Salary (₹)
              </label>
              <input
                type="number"
                min={0}
                step={500}
                value={compForm.fixedSalary}
                onChange={(e) =>
                  setCompForm({ ...compForm, fixedSalary: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Business Scope</label>
              <select
                value={compForm.incentiveScope}
                onChange={(e) =>
                  setCompForm({ ...compForm, incentiveScope: e.target.value as IncentiveScope })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="individual">Own Closed Business</option>
                <option value="company">Total Company Business</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Calculation Mode
              </label>
              <select
                value={compForm.incentiveMode}
                onChange={(e) =>
                  setCompForm({ ...compForm, incentiveMode: e.target.value as IncentiveMode })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="completed_blocks">Completed Blocks (Must finish full block)</option>
                <option value="percentage_above_threshold">Continuous % Above Threshold</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Exempt Business Buffer (₹0 up to)
              </label>
              <input
                type="number"
                min={0}
                step={5000}
                value={compForm.incentiveThreshold}
                onChange={(e) =>
                  setCompForm({ ...compForm, incentiveThreshold: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {compForm.incentiveMode === 'completed_blocks' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Block Threshold Size (₹ e.g. 100000 or 200000)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={10000}
                  value={compForm.incentiveBlockSize || 100000}
                  onChange={(e) =>
                    setCompForm({ ...compForm, incentiveBlockSize: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm font-semibold"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Incentive Percentage (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={compForm.incentivePercentage}
                onChange={(e) =>
                  setCompForm({ ...compForm, incentivePercentage: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={compForm.includeInPayroll}
              onChange={(e) => setCompForm({ ...compForm, includeInPayroll: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            Include this member in automated monthly salary &amp; incentive ledger
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsEditCompModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" size="sm" isLoading={isSubmitting}>
              Save Compensation Rule
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Configure Special Powers & Module Access ("Only One God" Super Admin Grants) */}
      <Modal
        isOpen={isEditPermsModalOpen}
        onClose={() => setIsEditPermsModalOpen(false)}
        title={`Trust & Special Permissions: ${selectedEmployee?.profile?.full_name || 'Agent'}`}
        description="Only the Owner controls permissions. Grant special privileges strictly based on trust."
        maxWidth="xl"
      >
        <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
          {/* Role Selector */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div>
              <div className="text-xs font-bold text-slate-900">Account Trust Tier</div>
              <div className="text-[11px] text-slate-500">
                Even Trusted Admins remain governed solely by the toggles below.
              </div>
            </div>
            <select
              value={editingRole}
              onChange={(e) =>
                setEditingRole(e.target.value === 'admin' ? 'admin' : 'employee')
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold"
            >
              <option value="employee">Field Employee</option>
              <option value="admin">Trusted Admin</option>
            </select>
          </div>

          {/* Section 1: Special Trust Privileges */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Special Trust Privileges (Restricted by Default)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SPECIAL_PRIVILEGE_CATALOG.map((sp) => {
                const checked = Boolean(editingPermissions.special?.[sp.key]);
                return (
                  <label
                    key={sp.key}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-colors ${
                      checked
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => handleSpecialPrivilegeChange(sp.key, e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">{sp.label}</div>
                      <div className="text-[11px] text-slate-500 leading-snug">{sp.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Section 2: Module CRUD Matrix */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-700">
              CRM Module Permissions
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-semibold uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Module</th>
                    <th className="px-3 py-2.5 text-center">View</th>
                    <th className="px-3 py-2.5 text-center">Create</th>
                    <th className="px-3 py-2.5 text-center">Edit</th>
                    <th className="px-3 py-2.5 text-center">Delete</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {MODULE_CATALOG.map((mod) => {
                    const currentMod = (editingPermissions[mod.id] as {
                      view?: boolean;
                      create?: boolean;
                      edit?: boolean;
                      delete?: boolean;
                    }) || {
                      view: false,
                      create: false,
                      edit: false,
                      delete: false,
                    };

                    return (
                      <tr key={mod.id} className="hover:bg-slate-50/50">
                        <td className="px-4 py-2">
                          <div className="font-medium text-slate-800">{mod.label}</div>
                          <div className="text-[10px] text-slate-400">{mod.description}</div>
                        </td>
                        {(['view', 'create', 'edit', 'delete'] as const).map((action) => (
                          <td key={action} className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={!!currentMod[action]}
                              onChange={(e) =>
                                handlePermissionChange(mod.id, action, e.target.checked)
                              }
                              className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditPermsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="gold"
              size="sm"
              isLoading={isSubmitting}
              onClick={handleSavePermissions}
            >
              Save Trust Permissions
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
