import { LeadType } from '@/lib/supabase/types';

export const LEAD_TYPE_OPTIONS: { id: LeadType; label: string }[] = [
  { id: 'buy', label: 'Buy' },
  { id: 'resale_residential', label: 'Resale Residential' },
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
 * Normalizes a single lead type string (mapping legacy 'sell' -> 'resale_residential').
 */
export function normalizeLeadType(raw?: string | null): LeadType {
  if (!raw || typeof raw !== 'string') return 'buy';
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'sell' || normalized === 'resale') {
    return 'resale_residential';
  }
  if (VALID_LEAD_TYPE_SET.has(normalized)) {
    return normalized as LeadType;
  }
  return 'buy';
}

/**
 * Normalizes single or multiple lead type inputs (array or comma/pipe string) to deduplicated LeadType[].
 */
export function normalizeLeadTypes(rawTypes?: unknown, fallbackSingle?: string | null): LeadType[] {
  const list: string[] = [];
  if (Array.isArray(rawTypes)) {
    for (const item of rawTypes) {
      if (typeof item === 'string' && item.trim()) list.push(item);
    }
  } else if (typeof rawTypes === 'string' && rawTypes.trim()) {
    for (const part of rawTypes.split(/[,|;]/)) {
      if (part.trim()) list.push(part);
    }
  }
  if (list.length === 0 && fallbackSingle) {
    list.push(fallbackSingle);
  }
  const deduped = Array.from(new Set(list.map((v) => normalizeLeadType(v))));
  return deduped.length > 0 ? deduped : ['buy'];
}

/**
 * Returns the array of LeadTypes for a Lead record (backwards compatible with legacy single lead_type).
 */
export function getLeadTypesList(lead?: { lead_type?: string | null; lead_types?: string[] | null } | null): LeadType[] {
  if (!lead) return ['buy'];
  return normalizeLeadTypes(lead.lead_types, lead.lead_type);
}

/**
 * Formats a LeadType code into a clean human-readable label.
 */
export function formatLeadTypeLabel(raw?: string | null): string {
  if (!raw) return 'Buy';
  const key = raw.trim().toLowerCase();
  if (key === 'sell' || key === 'resale') return 'Resale Residential';
  if (LEAD_TYPE_LABEL_MAP[key]) {
    return LEAD_TYPE_LABEL_MAP[key];
  }
  return key
    .split('_')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
    .join(' ');
}
