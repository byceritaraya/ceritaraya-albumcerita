import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createServiceClient } from '@/lib/supabase/service';
import { getWeddingInvitationTemplate } from '@/features/wedding-invitation/templates/registry';

interface PageProps {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function AdminWeddingInvitationPreviewPage({ params, searchParams }: PageProps) {
  const { eventId } = await params;
  const resolvedSearchParams = await searchParams;

  const toParam = resolvedSearchParams.to;
  const recipientName = typeof toParam === 'string' && toParam.trim() !== ''
    ? toParam.trim()
    : 'Tamu Undangan';

  const supabase = createServiceClient();

  // 1. Fetch event
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId);
  const { data: event, error: eventError } = await supabase
    .from('events')
    .select('id, name')
    .eq(isUuid ? 'id' : 'event_id', eventId)
    .single();

  if (eventError || !event) {
    notFound();
  }

  // 2. Fetch wedding invitation (allow any status, e.g., 'draft')
  const { data: invitation, error: invError } = await supabase
    .from('wedding_invitations')
    .select('id, event_id, status, template_id, wedding_invitation_templates(slug)')
    .eq('event_id', event.id)
    .maybeSingle();

  if (invError || !invitation) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6 text-center text-stone-500">
        Konfigurasi Wedding Invitation tidak ditemukan.
      </div>
    );
  }

  // 3. Resolve template from registry
  const templatesData = invitation.wedding_invitation_templates as unknown as { slug: string };
  const templateSlug = templatesData?.slug;
  
  if (!templateSlug) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6 text-center text-stone-500">
        Template undangan belum diatur. Silakan atur template terlebih dahulu di workspace.
      </div>
    );
  }

  const templateDefinition = getWeddingInvitationTemplate(templateSlug);
  if (!templateDefinition || !templateDefinition.Renderer) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6 text-center text-stone-500">
        Template &apos;{templateSlug}&apos; tidak memiliki renderer yang valid.
      </div>
    );
  }

  // 4. Fetch enabled sections
  const { data: rawSections } = await supabase
    .from('wedding_invitation_sections')
    .select('section_key, data, sort_order')
    .eq('invitation_id', invitation.id)
    .eq('enabled', true)
    .order('sort_order', { ascending: true });

  const sections = (rawSections || []) as { section_key: string; data: Record<string, unknown>; sort_order: number }[];

  const Renderer = templateDefinition.Renderer;

  return (
    <>
      <div className="absolute top-4 left-4 z-[9999]">
        <Link 
          href={`/admin/events/${eventId}/services/wedding-invitation`} 
          className="inline-flex items-center justify-center rounded-full bg-black/40 hover:bg-black/70 backdrop-blur-md px-4 py-2 text-xs font-medium text-white transition-all shadow-lg border border-white/10"
        >
          <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Editor
        </Link>
      </div>
      <Renderer 
        invitation={invitation as { id: string; event_id: string; status: string; }} 
        sections={sections} 
        preview={true}
        eventName={event.name}
        recipientName={recipientName}
      />
    </>
  );
}
