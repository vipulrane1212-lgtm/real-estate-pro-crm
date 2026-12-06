/**
 * Production mode: demo showcase records are permanently excluded from all queries.
 */
export function shouldIncludeDemo(_request?: Request): boolean {
  return false;
}

/**
 * Returns SQL condition string to exclude demo rows from production queries.
 */
export function getDemoCondition(alias?: string, includeDemo: boolean = false): string {
  if (includeDemo) {
    return '';
  }
  const prefix = alias ? `${alias}.` : '';
  return `(${prefix}is_demo IS FALSE OR ${prefix}is_demo IS NULL)`;
}
