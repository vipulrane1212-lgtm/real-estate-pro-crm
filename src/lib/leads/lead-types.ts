import { LeadType } from '@/lib/supabase/types';

export const LEAD_TYPE_OPTIONS: { id: LeadType; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'sell', label: 'Sell' },
  { id: 'rent', label: 'Rent' },
  { id: 'new_project', label: 'New Project' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'commercial_rent', label: 'Commercial Rent' },
  { id: 'commercial_sell', label: 'Commercial Sell' },
  { id: 'commercial_new_project', label: 'Commercial New Project' },
];

const LEAD_TYPE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  LEAD_TYPE_OPTIONS.map((opt) => [opt.id, opt.label])
);

const VALID_LEAD_TYPE_SET = new Set<string>(LEAD_TYPE_OPTIONS.map((opt) => opt.id));

/**
 * Normalizes arbitrary lead type strings (e.g. "New Project", "commercial-rent") to canonical LeadType.
 */
export function normalizeLeadType(raw?: string | null): LeadType {
  if (!raw || typeof raw !== 'string') return 'buy';
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (VALID_LEAD_TYPE_SET.has(normalized)) {
    return normalized as LeadType;
  }
  return 'buy';
}

/**
 * Formats a LeadType code into a clean human-readable label.
 */
export function formatLeadTypeLabel(raw?: string | null): string {
  if (!raw) return 'Buy';
  const key = raw.trim().toLowerCase();
  if (LEAD_TYPE_LABEL_MAP[key]) {
    return LEAD_TYPE_LABEL_MAP[key];
  }
  return key
    .split('_')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
}
