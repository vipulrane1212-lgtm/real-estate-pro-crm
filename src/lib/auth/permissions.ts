import {
  CrmModule,
  EmployeePermissions,
  ModulePermission,
  SpecialPrivilegeKey,
  SpecialPrivileges,
  UserRole,
} from '@/lib/supabase/types';

export const MODULE_CATALOG: Array<{
  id: CrmModule;
  label: string;
  description: string;
}> = [
  { id: 'leads', label: 'Leads', description: 'Client inquiries & pipeline' },
  { id: 'properties', label: 'Properties', description: 'Property catalog & inventory' },
  { id: 'rentals', label: 'Rentals', description: 'Lease agreements & monthly rent' },
  { id: 'projects', label: 'Client Projects', description: 'Developer project submissions' },
  { id: 'follow_ups', label: 'Follow-ups', description: 'Callbacks & scheduled tasks' },
  { id: 'site_visits', label: 'Site Visits', description: 'On-site client inspections' },
  { id: 'calls', label: 'Calls', description: 'Dialer & call recordings' },
  { id: 'whatsapp', label: 'WhatsApp', description: 'Client WhatsApp messaging' },
  { id: 'brokerage', label: 'Sale Property Brokerage', description: 'Closed deals & commissions' },
  { id: 'documents', label: 'Documents', description: 'KYC & agreement vault' },
  { id: 'attendance', label: 'Attendance', description: 'Daily check-in & check-out' },
  { id: 'accounts', label: 'Office Expenses', description: 'Office expense ledger & receipts' },
  { id: 'reports', label: 'Reports & Analytics', description: 'Company analytics dashboards' },
  { id: 'neural_monitor', label: 'Neural Monitor & GPS', description: 'Live team radar & movement graph' },
  { id: 'employees', label: 'Employees Roster', description: 'Read-only directory view' },
  { id: 'settings', label: 'Settings View', description: 'Non-payroll company settings view' },
];

export const SPECIAL_PRIVILEGE_CATALOG: Array<{
  key: SpecialPrivilegeKey;
  label: string;
  description: string;
}> = [
  {
    key: 'view_all_leads',
    label: 'View All Team Leads',
    description: 'Can see leads assigned to other staff (default is own leads only).',
  },
  {
    key: 'reassign_leads',
    label: 'Reassign Leads',
    description: 'Can transfer or bulk-assign leads to different team members.',
  },
  {
    key: 'export_leads_csv',
    label: 'Export Leads CSV',
    description: 'Can download lead lists from /api/leads/export.',
  },
  {
    key: 'export_reports_excel',
    label: 'Export Reports Excel',
    description: 'Can download complete CRM Excel workbooks (/api/reports/export).',
  },
  {
    key: 'view_team_analytics',
    label: 'View Team Analytics & Leaderboard',
    description: 'Can view company brokerage totals and teammate rankings.',
  },
  {
    key: 'view_live_location',
    label: 'Track Live Team GPS & History',
    description: 'Can view live GPS coordinates and movement history of employees.',
  },
  {
    key: 'approve_project_submissions',
    label: 'Approve Client Projects',
    description: 'Can approve or reject developer project submissions into live inventory.',
  },
  {
    key: 'edit_deals_brokerage',
    label: 'Edit Deals & Collect Brokerage',
    description: 'Can update brokerage payment receipts and manage company deals.',
  },
];

const DENY_ALL_MOD: ModulePermission = {
  view: false,
  create: false,
  edit: false,
  delete: false,
};

const ALLOW_ALL_MOD: ModulePermission = {
  view: true,
  create: true,
  edit: true,
  delete: true,
};

export const DEFAULT_EMPLOYEE_PERMISSIONS: EmployeePermissions = {
  leads: { view: true, create: true, edit: true, delete: false },
  properties: { view: true, create: false, edit: false, delete: false },
  rentals: { view: true, create: true, edit: true, delete: false },
  projects: { view: false, create: false, edit: false, delete: false },
  follow_ups: { view: true, create: true, edit: true, delete: false },
  site_visits: { view: true, create: true, edit: true, delete: false },
  documents: { view: true, create: true, edit: false, delete: false },
  calls: { view: true, create: true, edit: false, delete: false },
  whatsapp: { view: true, create: true, edit: false, delete: false },
  brokerage: { view: true, create: true, edit: false, delete: false },
  attendance: { view: true, create: true, edit: false, delete: false },
  accounts: { ...DENY_ALL_MOD },
  reports: { ...DENY_ALL_MOD },
  employees: { ...DENY_ALL_MOD },
  settings: { ...DENY_ALL_MOD },
  neural_monitor: { ...DENY_ALL_MOD },
  special: {
    view_all_leads: false,
    reassign_leads: false,
    export_leads_csv: false,
    export_reports_excel: false,
    view_team_analytics: false,
    view_live_location: false,
    approve_project_submissions: false,
    edit_deals_brokerage: false,
  },
};

export const DEFAULT_TRUSTED_ADMIN_PERMISSIONS: EmployeePermissions = {
  leads: { view: true, create: true, edit: true, delete: false },
  properties: { view: true, create: true, edit: true, delete: false },
  rentals: { view: true, create: true, edit: true, delete: false },
  projects: { view: true, create: false, edit: false, delete: false },
  follow_ups: { view: true, create: true, edit: true, delete: false },
  site_visits: { view: true, create: true, edit: true, delete: false },
  documents: { view: true, create: true, edit: false, delete: false },
  calls: { view: true, create: true, edit: false, delete: false },
  whatsapp: { view: true, create: true, edit: false, delete: false },
  brokerage: { view: true, create: true, edit: false, delete: false },
  attendance: { view: true, create: true, edit: false, delete: false },
  accounts: { view: true, create: true, edit: false, delete: false },
  reports: { view: true, create: false, edit: false, delete: false },
  employees: { ...DENY_ALL_MOD },
  settings: { ...DENY_ALL_MOD },
  neural_monitor: { view: true, create: false, edit: false, delete: false },
  special: {
    view_all_leads: true,
    reassign_leads: true,
    export_leads_csv: false,
    export_reports_excel: false,
    view_team_analytics: true,
    view_live_location: true,
    approve_project_submissions: false,
    edit_deals_brokerage: false,
  },
};

export function createRootGodPermissions(): EmployeePermissions {
  const result: EmployeePermissions = { special: {} };
  for (const mod of MODULE_CATALOG) {
    result[mod.id] = { ...ALLOW_ALL_MOD };
  }
  const sp: SpecialPrivileges = {};
  for (const priv of SPECIAL_PRIVILEGE_CATALOG) {
    sp[priv.key] = true;
  }
  result.special = sp;
  return result;
}

/**
 * Resolves effective runtime permissions:
 * - Only `super_admin` receives full "One God" powers unconditionally.
 * - Any `admin` or `employee` receives strictly the permissions stored by `super_admin` in DB,
 *   merged cleanly onto fail-closed employee defaults.
 */
export function normalizePermissions(
  role: UserRole,
  rawPerms?: EmployeePermissions | null
): EmployeePermissions {
  if (role === 'super_admin') {
    return createRootGodPermissions();
  }

  const normalized: EmployeePermissions = {};
  const input = rawPerms && typeof rawPerms === 'object' ? rawPerms : {};

  for (const mod of MODULE_CATALOG) {
    const base =
      (DEFAULT_EMPLOYEE_PERMISSIONS[mod.id] as ModulePermission | undefined) || DENY_ALL_MOD;
    const provided = input[mod.id] as Partial<ModulePermission> | undefined;

    normalized[mod.id] = {
      view: typeof provided?.view === 'boolean' ? provided.view : base.view,
      create: typeof provided?.create === 'boolean' ? provided.create : base.create,
      edit: typeof provided?.edit === 'boolean' ? provided.edit : base.edit,
      delete: typeof provided?.delete === 'boolean' ? provided.delete : base.delete,
    };
  }

  const rawSpecial = (input.special && typeof input.special === 'object'
    ? input.special
    : {}) as Partial<SpecialPrivileges>;
  const sp: SpecialPrivileges = {};
  for (const priv of SPECIAL_PRIVILEGE_CATALOG) {
    sp[priv.key] = Boolean(rawSpecial[priv.key]);
  }
  normalized.special = sp;

  return normalized;
}

export function hasModuleAccess(
  role: UserRole,
  permissions: EmployeePermissions | undefined | null,
  module: CrmModule,
  action: keyof ModulePermission = 'view'
): boolean {
  if (role === 'super_admin') return true;
  const resolved = permissions || DEFAULT_EMPLOYEE_PERMISSIONS;
  const modPerm = resolved[module] as ModulePermission | undefined;
  return Boolean(modPerm && modPerm[action]);
}

export function hasSpecialAccess(
  role: UserRole,
  permissions: EmployeePermissions | undefined | null,
  privilege: SpecialPrivilegeKey
): boolean {
  if (role === 'super_admin') return true;
  const resolved = permissions || DEFAULT_EMPLOYEE_PERMISSIONS;
  return Boolean(resolved.special && resolved.special[privilege]);
}
