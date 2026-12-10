import { query } from '@/lib/db';

export type NotificationType =
  | 'lead_assigned'
  | 'follow_up_assigned'
  | 'site_visit_assigned'
  | 'follow_up_overdue'
  | 'general';

interface CreateNotificationInput {
  employeeId: string | null | undefined;
  actorUserId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl?: string;
  entityId?: string | null;
}

/**
 * Resolves the target employee's user_id and inserts an in-app notification.
 * Non-blocking: logs warnings without failing the parent API mutation.
 */
export async function createEmployeeNotification({
  employeeId,
  actorUserId,
  type,
  title,
  message,
  linkUrl = '/dashboard',
  entityId = null,
}: CreateNotificationInput): Promise<void> {
  if (!employeeId) return;
  try {
    const empRows = await query<{ user_id: string }>(
      'SELECT user_id FROM public.employees WHERE id = $1 LIMIT 1',
      [employeeId]
    );
    const targetUserId = empRows[0]?.user_id;
    if (!targetUserId) return;
    // Do not notify if user assigned the task to themselves
    if (actorUserId && targetUserId === actorUserId) return;

    await query(
      `INSERT INTO public.notifications (
        user_id,
        employee_id,
        type,
        title,
        message,
        link_url,
        entity_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [targetUserId, employeeId, type, title, message, linkUrl, entityId]
    );
  } catch (err) {
    console.warn('Non-fatal notification insert error:', err);
  }
}
