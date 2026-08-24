import { redirect } from 'next/navigation';

/**
 * Legacy slug compatibility redirect.
 *
 * The canonical service slug was changed from `web-invitation` to
 * `wedding-invitation` in Phase 2J.1 (migration 20260823000000).
 *
 * Before the database migration is applied to the remote Supabase instance,
 * the Services Hub page reads the old slug from the DB and generates a link
 * to /admin/services/web-invitation, which would 404.
 *
 * This redirect ensures any hit to the old slug is transparently forwarded
 * to the canonical route. Once the DB migration has been applied and the
 * hub page generates /admin/services/wedding-invitation links, this
 * redirect still remains harmless (stale bookmarks will still work).
 */
export default function WebInvitationLegacyRedirect() {
  redirect('/admin/services/wedding-invitation');
}
