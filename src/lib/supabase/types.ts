export type UserRole = 'super_admin' | 'admin' | 'employee';

export type CompensationTier =
  | 'management'
  | 'field_staff'
  | 'field_option_a'
  | 'field_option_b'
  | 'only_incentive'
  | 'custom';
export type IncentiveScope = 'company' | 'individual';
export type IncentiveMode = 'completed_blocks' | 'percentage_above_threshold';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  email?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ModulePermission {
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
}

export type CrmModule =
  | 'leads'
  | 'properties'
  | 'rentals'
  | 'projects'
  | 'follow_ups'
  | 'site_visits'
  | 'documents'
  | 'calls'
  | 'whatsapp'
  | 'brokerage'
  | 'attendance'
  | 'accounts'
  | 'reports'
  | 'employees'
  | 'settings'
  | 'neural_monitor';

export type SpecialPrivilegeKey =
  | 'view_all_leads'
  | 'reassign_leads'
  | 'export_leads_csv'
  | 'export_reports_excel'
  | 'view_team_analytics'
  | 'view_live_location'
  | 'approve_project_submissions'
  | 'edit_deals_brokerage';

export interface SpecialPrivileges {
  view_all_leads?: boolean;
  reassign_leads?: boolean;
  export_leads_csv?: boolean;
  export_reports_excel?: boolean;
  view_team_analytics?: boolean;
  view_live_location?: boolean;
  approve_project_submissions?: boolean;
  edit_deals_brokerage?: boolean;
}

export interface EmployeePermissions {
  leads?: ModulePermission;
  properties?: ModulePermission;
  rentals?: ModulePermission;
  projects?: ModulePermission;
  follow_ups?: ModulePermission;
  site_visits?: ModulePermission;
  documents?: ModulePermission;
  calls?: ModulePermission;
  whatsapp?: ModulePermission;
  brokerage?: ModulePermission;
  attendance?: ModulePermission;
  accounts?: ModulePermission;
  reports?: ModulePermission;
  employees?: ModulePermission;
  settings?: ModulePermission;
  neural_monitor?: ModulePermission;
  special?: SpecialPrivileges;
  [key: string]: ModulePermission | SpecialPrivileges | undefined;
}

export interface Employee {
  id: string;
  user_id: string;
  designation: string;
  joining_date: string;
  permissions: EmployeePermissions;
  manager_id: string | null;
  is_active: boolean;
  compensation_tier?: CompensationTier;
  fixed_salary?: number;
  incentive_scope?: IncentiveScope;
  incentive_mode?: IncentiveMode;
  incentive_threshold?: number;
  incentive_block_size?: number;
  incentive_percentage?: number;
  incentive_block_reward?: number | null;
  is_incentive_percentage_locked?: boolean;
  include_in_payroll?: boolean;
  enable_attendance_deduction?: boolean;
  created_at: string;
  updated_at: string;
  // Joined relation fields:
  profile?: Profile;
}

export interface PayrollSettings {
  id: string;
  business_source: 'closed_brokerage' | 'paid_brokerage';
  closing_day: number;
  reset_day: number;
  management_default_fixed_salary: number;
  management_default_threshold: number;
  management_default_block_size: number;
  management_default_percentage: number;
  management_default_block_reward: number;
  management_default_mode: IncentiveMode;
  field_default_fixed_salary: number;
  field_default_threshold: number;
  field_fixed_incentive_percentage: number;
  field_option_b_fixed_salary: number;
  field_option_b_threshold: number;
  field_option_b_percentage: number;
  only_incentive_percentage: number;
  enable_attendance_deduction?: boolean;
  office_start_hour?: number;
  office_start_minute?: number;
  late_grace_minutes?: number;
  office_end_hour?: number;
  office_end_minute?: number;
  late_marks_per_day?: number;
  early_marks_per_day?: number;
  updated_by?: string | null;
  updated_at: string;
}

export interface CompanyMonthlyBusiness {
  id: string;
  month_year: string;
  total_deal_value: number;
  total_company_business: number;
  closed_deals_count: number;
  rentals_count: number;
  total_payroll_fixed: number;
  total_payroll_incentive: number;
  total_payroll_payout: number;
  status: 'open' | 'finalized';
  finalized_at?: string | null;
  is_demo: boolean;
}

export interface MonthlySalaryRecord {
  id?: string;
  month_year: string;
  employee_id: string;
  employee_name?: string;
  employee_email?: string;
  designation?: string;
  role?: UserRole;
  compensation_tier: CompensationTier;
  fixed_salary: number;
  individual_business: number;
  company_business: number;
  applicable_business: number;
  applicable_threshold: number;
  incentive_scope: IncentiveScope;
  incentive_mode: IncentiveMode;
  block_size_applied: number;
  completed_blocks: number;
  incentive_rate_applied: number;
  incentive_amount: number;
  bonus_adjustment: number;
  adjustment_note?: string | null;
  final_total_amount: number;
  needed_for_next_milestone?: number;
  next_milestone_label?: string | null;
  status: 'live' | 'finalized' | 'paid';
  late_marks_count?: number;
  early_leave_marks_count?: number;
  attendance_deducted_days?: number;
  attendance_deduction_amount?: number;
  paid_at?: string | null;
  finalized_at?: string | null;
  formula_summary?: string;
}

export interface BusinessAdjustment {
  id: string;
  month_year: string;
  employee_id: string | null;
  employee_name?: string | null;
  title: string;
  amount: number;
  adjustment_type: 'company_only' | 'employee_and_company';
  notes?: string | null;
  created_at: string;
}

export interface RolePermission {
  id: string;
  role: UserRole;
  module: string;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  created_at: string;
}

export interface CompanySettings {
  id: string;
  company_name: string;
  logo_url: string | null;
  phone: string | null;
  whatsapp_number: string | null;
  address: string | null;
  email: string | null;
  website: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: 'INSERT' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT';
  entity_type: string;
  entity_id: string | null;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
  actor_profile?: Profile | null;
}

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'follow_up'
  | 'site_visit'
  | 'negotiation'
  | 'closed_won'
  | 'closed_lost';

export type LeadType =
  | 'buy'
  | 'resale_residential'
  | 'rent'
  | 'new_project'
  | 'commercial'
  | 'commercial_rent'
  | 'commercial_sell'
  | 'commercial_new_project';

export type LeadSource =
  | 'housing'
  | 'instagram'
  | 'whatsapp'
  | 'google'
  | 'facebook'
  | 'meta_ads'
  | 'website'
  | 'manual'
  | 'csv'
  | 'other'
  | 'walk_in'
  | 'reference';

export interface Lead {
  id: string;
  lead_number: number;
  full_name: string;
  email: string | null;
  phone: string;
  alternate_phone: string | null;
  status: LeadStatus;
  source: LeadSource;
  source_detail?: string | null;
  is_demo: boolean;
  lead_type: LeadType;
  lead_types?: LeadType[];
  budget_min: number | null;
  budget_max: number | null;
  property_type: string | null;
  location: string | null;
  preferred_location: string | null;
  requirement: string | null;
  remarks: string | null;
  assigned_to: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  assigned_employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
      phone: string | null;
    };
  } | null;
}

export interface LeadHistoryItem {
  id: string;
  lead_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action_type: 'created' | 'status_change' | 'note' | 'call' | 'visit' | 'follow_up' | 'assignment' | 'updated';
  title: string;
  description: string | null;
  details: Record<string, unknown>;
  is_demo?: boolean;
  created_at: string;
}

export type PropertyType =
  | 'new_project'
  | 'resale'
  | 'rental'
  | 'commercial'
  | 'plot_land';

export type PropertyStatus = 'available' | 'hold' | 'sold' | 'rented';

export interface PropertyPhotoItem {
  url: string;
  room?: string;
  caption?: string;
}

export interface PropertyVideoItem {
  url: string;
  title?: string;
  room?: string;
  type?: 'upload' | 'youtube' | 'vimeo' | 'direct';
}

export interface Property {
  id: string;
  property_code: string | null;
  title: string;
  description: string | null;
  property_type: PropertyType;
  listing_type: 'sale' | 'rent' | 'lease';
  price: number;
  size_sqft: number | null;
  bhk: string | null;
  bedrooms: number | null;
  bathrooms: number | null;
  location: string | null;
  address: string;
  city: string;
  state: string;
  pincode: string | null;
  status: PropertyStatus;
  assigned_agent_id: string | null;
  photos: Array<string | PropertyPhotoItem>;
  videos?: PropertyVideoItem[];
  video_url: string | null;
  document_url: string | null;
  view_360_url: string | null;
  owner_name: string | null;
  owner_phone: string | null;
  off_crm_agent_name?: string | null;
  off_crm_agent_phone?: string | null;
  amenities: string[];
  created_at: string;
  updated_at: string;
  assigned_agent?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
      phone: string | null;
    };
  } | null;
}

export type FollowUpType = 'call' | 'visit' | 'whatsapp' | 'meeting';
export type FollowUpStatus = 'pending' | 'completed' | 'rescheduled' | 'cancelled';

export interface FollowUp {
  id: string;
  lead_id: string;
  assigned_to: string;
  scheduled_at: string;
  status: FollowUpStatus;
  follow_up_type: FollowUpType;
  remarks: string | null;
  outcome: string | null;
  reminder_at: string | null;
  snoozed_until: string | null;
  acknowledged_at: string | null;
  repeat_count: number;
  completed_at: string | null;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
    status: string;
    location: string | null;
    requirement: string | null;
    lead_type: string | null;
  } | null;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type CallOutcome = 'connected' | 'not_answered' | 'busy' | 'wrong_number';

export interface CallRecord {
  id: string;
  lead_id: string;
  employee_id: string;
  call_type: 'incoming' | 'outgoing' | 'missed';
  outcome: CallOutcome;
  duration_seconds: number;
  client_phone: string | null;
  recording_url: string | null;
  notes: string | null;
  call_time: string;
  provider_call_id: string | null;
  created_at: string;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
  } | null;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type WhatsAppTemplateName =
  | 'intro'
  | 'property_share'
  | 'site_visit_reminder'
  | 'follow_up'
  | 'festival_greeting'
  | 'custom';

export interface WhatsAppMessage {
  id: string;
  lead_id: string;
  employee_id: string;
  recipient_phone: string;
  template_name: WhatsAppTemplateName;
  message_text: string;
  status: 'sent_via_wa_me' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  provider_message_id: string | null;
  created_at: string;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
  } | null;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type SiteVisitStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';
export type SiteVisitFeedback = 'interested' | 'not_interested' | 'negotiating' | null;

export interface SiteVisit {
  id: string;
  lead_id: string;
  property_id: string;
  assigned_to: string;
  visit_date: string;
  status: SiteVisitStatus;
  feedback: SiteVisitFeedback;
  outcome_note: string | null;
  cancellation_reason: string | null;
  client_interest_level: 'hot' | 'warm' | 'cold' | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
    location: string | null;
  } | null;
  property?: {
    id: string;
    title: string;
    location: string | null;
    price: number;
    bhk: string | null;
  } | null;
  assigned_employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
      phone: string | null;
    };
  } | null;
}

export interface Deal {
  id: string;
  deal_number: number;
  lead_id: string;
  property_id: string;
  employee_id: string | null;
  deal_value: number;
  commission_amount: number;
  brokerage_percentage: number;
  deal_date: string;
  closed_date: string;
  agreement_end_date?: string | null;
  status: 'in_progress' | 'closed_won' | 'cancelled';
  notes: string | null;
  created_at: string;
  updated_at: string;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
  } | null;
  property?: {
    id: string;
    title: string;
    location: string | null;
    price: number;
  } | null;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type BrokerageType = 'percentage' | 'months';

export interface BrokerageRecord {
  id: string;
  deal_id?: string | null;
  rental_id?: string | null;
  agent_id: string | null;
  total_brokerage: number;
  paid_brokerage: number;
  pending_brokerage: number;
  brokerage_type?: BrokerageType;
  brokerage_percentage: number | null;
  brokerage_months?: number | null;
  payment_status: 'unpaid' | 'partially_paid' | 'fully_paid';
  payment_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  deal?: Deal | null;
  rental?: RentalRecord | null;
  agent?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type DocumentType =
  | 'aadhaar'
  | 'pan'
  | 'agreement'
  | 'index_2'
  | 'oc'
  | 'cc'
  | 'rera'
  | 'other';

export interface DocumentRecord {
  id: string;
  title: string;
  document_type: DocumentType;
  file_url: string;
  file_type?: string | null;
  file_size?: number | null;
  bucket_name: string;
  lead_id?: string | null;
  property_id?: string | null;
  deal_id?: string | null;
  uploaded_by?: string | null;
  expiry_date?: string | null;
  remarks?: string | null;
  created_at: string;
  updated_at: string;
  uploader?: {
    id: string;
    full_name: string;
  } | null;
  lead?: {
    id: string;
    full_name: string;
    phone: string;
  } | null;
  property?: {
    id: string;
    title: string;
  } | null;
  deal?: {
    id: string;
    deal_number: number;
  } | null;
}

export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'tea_coffee'
  | 'travel'
  | 'marketing'
  | 'stationery'
  | 'salary_advance'
  | 'other';

export interface ExpenseRecord {
  id: string;
  headline?: string;
  title?: string;
  category?: ExpenseCategory | string;
  amount: number;
  expense_date: string;
  paid_to: string | null;
  employee_id?: string | null;
  approved_by?: string | null;
  receipt_url: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
}

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'half_day';

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  check_in_selfie_url?: string | null;
  check_in_latitude?: number | null;
  check_in_longitude?: number | null;
  check_in_address?: string | null;
  check_out_selfie_url?: string | null;
  check_out_latitude?: number | null;
  check_out_longitude?: number | null;
  check_out_address?: string | null;
  status: AttendanceStatus | string;
  is_late: boolean;
  is_early_leave?: boolean;
  notes: string | null;
  created_at: string;
  employee?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
      phone?: string | null;
      role?: UserRole;
    };
  } | null;
}

export interface DashboardStats {
  totalLeads: number;
  newLeads: number;
  pendingFollowUps: number;
  siteVisitsToday: number;
  closedDeals: number;
  availableProperties: number;
}

export interface DashboardActivityItem {
  id: string;
  lead_id: string;
  lead_name: string | null;
  action_type: string;
  title: string;
  description: string | null;
  actor_name: string | null;
  created_at: string;
}

export interface OwnerDashboardFinancials {
  overallBusiness: number;
  currentCycleBusiness: number;
  cycleStartDate: string;
  cycleEndDate: string;
  businessSource: 'closed_brokerage' | 'paid_brokerage';
  officeExpenses: number;
  payrollFixed: number;
  payrollIncentives: number;
  payrollBonus: number;
  totalExpenses: number;
  netProfitLoss: number;
}

export type RentalStatus = 'active' | 'pending_booking' | 'notice_period' | 'completed' | 'terminated';

export interface RentalRecord {
  id: string;
  rental_number: number;
  property_id: string | null;
  tenant_name: string;
  tenant_phone: string;
  tenant_email?: string | null;
  tenant_id?: string | null;
  tenant_id_number?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  off_crm_broker_name?: string | null;
  off_crm_broker_phone?: string | null;
  agent_id?: string | null;
  monthly_rent: number;
  deposit_amount: number;
  rent_due_day: number;
  agreement_start_date: string;
  agreement_end_date: string;
  status: RentalStatus;
  brokerage_type?: BrokerageType;
  brokerage_percentage: number | null;
  brokerage_months?: number | null;
  brokerage_amount: number;
  booking_amount: number;
  booking_date?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  property?: {
    id: string;
    title: string;
    location: string | null;
    price?: number;
    address?: string | null;
  } | null;
  agent?: {
    id: string;
    designation: string;
    profile?: {
      full_name: string;
    };
  } | null;
  payments?: RentPaymentRecord[];
  brokerage_ledger?: {
    id: string;
    commission_amount: number;
    received_amount: number;
    payment_status: 'pending' | 'partial' | 'paid';
    payment_date?: string | null;
  } | null;
}

export type RentPaymentStatus = 'pending' | 'paid' | 'overdue';

export interface RentPaymentRecord {
  id: string;
  rental_id: string;
  month_year: string;
  due_date: string;
  amount: number;
  status: RentPaymentStatus;
  paid_date?: string | null;
  payment_mode?: 'upi' | 'bank_transfer' | 'cash' | 'cheque' | string | null;
  transaction_reference?: string | null;
  notes?: string | null;
  collected_by?: string | null;
  created_at: string;
  updated_at: string;
}

export type ProjectSubmissionStatus =
  | 'pending'
  | 'under_review'
  | 'site_visit_scheduled'
  | 'approved'
  | 'rejected';

export interface ProjectSubmissionRecord {
  id: string;
  project_name: string;
  project_type: 'flat' | 'land' | 'commercial' | 'other' | string;
  location: string;
  price_range?: string | null;
  price_min?: number | null;
  price_max?: number | null;
  description?: string | null;
  photos: string[];
  client_name: string;
  client_phone: string;
  client_email?: string | null;
  status: ProjectSubmissionStatus;
  admin_notes?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_property_id?: string | null;
  created_property?: {
    id: string;
    title: string;
    property_code: string;
  } | null;
  created_at: string;
  updated_at: string;
  reviewer?: {
    full_name: string;
  } | null;
}

export interface EmployeeDailyReport {
  id: string;
  user_id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  role: string;
  designation: string;
  is_active: boolean;
  joining_date?: string | null;
  today: {
    leadsAssigned: number;
    callsLogged: number;
    visitsDone: number;
    followupsCompleted: number;
  };
  thisMonth: {
    leadsAssigned: number;
    callsLogged: number;
    visitsDone: number;
    followupsCompleted: number;
    dealsClosed: number;
    brokerageEarned: number;
  };
  allTime: {
    leadsAssigned: number;
    callsLogged: number;
    visitsDone: number;
    dealsClosed: number;
    totalBrokerage: number;
  };
}

export type IntegrationProvider =
  | 'meta_lead_ads'
  | 'housing'
  | 'google_ads'
  | 'whatsapp_business'
  | 'instagram_dms';

export interface IntegrationConfig {
  id: string;
  provider: IntegrationProvider;
  is_connected: boolean;
  settings: Record<string, unknown>;
  last_sync_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

