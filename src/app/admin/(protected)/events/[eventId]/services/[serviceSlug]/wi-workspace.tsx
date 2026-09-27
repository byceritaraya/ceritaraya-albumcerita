'use client';

import { useTransition, useState } from 'react';
import Link from 'next/link';
import {
  Mail,
  Layers,
  ArrowLeft,
  Loader2,
  ListOrdered,
  CheckCircle2,
  Eye,
  Globe,
  Copy,
  ExternalLink,
  Send,
  CircleDashed,
  Archive,
  Check,
} from 'lucide-react';
import { assignWeddingInvitationTemplate } from '@/features/wedding-invitation/actions';
import {
  publishWeddingInvitation,
  unpublishWeddingInvitation,
} from '@/features/wedding-invitation/actions';
import { getWeddingInvitationTemplate } from '@/features/wedding-invitation/templates/registry';
import { SectionManagerList } from '@/features/wedding-invitation/components/section-manager-list';

type InvitationStatus = 'draft' | 'published' | 'archived' | null;

interface WiWorkspaceProps {
  eventId: string;
  eventName: string;
  hasConfiguration: boolean;
  assignedTemplateSlug: string | null;
  sectionRecords: {
    id: string;
    section_key: string;
    enabled: boolean;
    sort_order: number;
    data: Record<string, unknown>;
  }[];
  /** Current wedding_invitations.status value */
  invitationStatus?: InvitationStatus;
  /** events.slug — used to build the public /invitation/{slug} URL */
  eventSlug?: string | null;
}

/**
 * Wedding Invitation workspace — Phase 2J.5 Publish Management.
 *
 * Shows publish status panel + manage template & sections.
 */
export function WiWorkspace({
  eventId,
  eventName,
  hasConfiguration,
  assignedTemplateSlug,
  sectionRecords,
  invitationStatus = null,
  eventSlug = null,
}: WiWorkspaceProps) {
  const [isPending, startTransition] = useTransition();
  const [publishPending, startPublishTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  // Derive public URL once
  const publicUrl =
    eventSlug
      ? (typeof window !== 'undefined'
          ? `${window.location.origin}/invitation/${eventSlug}`
          : `/invitation/${eventSlug}`)
      : null;

  const handleAssignArunika = () => {
    startTransition(async () => {
      const result = await assignWeddingInvitationTemplate(eventId, 'arunika');
      if (result.error) {
        alert(`Assignment failed: ${result.error}`);
      }
    });
  };

  const handlePublish = () => {
    startPublishTransition(async () => {
      const result = await publishWeddingInvitation(eventId);
      if (result.error) {
        alert(`Publish failed: ${result.error}`);
      }
    });
  };

  const handleUnpublish = () => {
    startPublishTransition(async () => {
      const result = await unpublishWeddingInvitation(eventId);
      if (result.error) {
        alert(`Unpublish failed: ${result.error}`);
      }
    });
  };

  const handleCopy = () => {
    if (!publicUrl) return;
    navigator.clipboard.writeText(publicUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const assignedTemplate = assignedTemplateSlug
    ? getWeddingInvitationTemplate(assignedTemplateSlug)
    : null;

  return (
    <div className="min-h-screen bg-gray-50 px-6 py-10">
      {/* Breadcrumb nav */}
      <nav className="mb-6 flex items-center gap-2 text-sm text-gray-500">
        <Link
          href={`/admin/events/${eventId}`}
          className="inline-flex items-center gap-1.5 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Event
        </Link>
      </nav>

      {/* Page header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-gray-900 flex items-center justify-center flex-shrink-0">
            <Mail className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Wedding Invitation
            </h1>
            <p className="mt-0.5 text-sm text-gray-500">
              Workspace for <span className="font-semibold text-gray-700">{eventName}</span>
            </p>
          </div>
        </div>

        {assignedTemplateSlug && (
          <Link
            href={`/admin/events/${eventId}/services/wedding-invitation/preview`}
            target="_blank"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-xl hover:bg-gray-800 transition-colors shadow-sm"
          >
            <Eye className="w-4 h-4" />
            Preview
          </Link>
        )}
      </div>

      {/* ── Publish Panel ─────────────────────────────────────────────────── */}
      {hasConfiguration && (
        <PublishPanel
          status={invitationStatus}
          publicUrl={publicUrl}
          eventSlug={eventSlug}
          publishPending={publishPending}
          copied={copied}
          onPublish={handlePublish}
          onUnpublish={handleUnpublish}
          onCopy={handleCopy}
        />
      )}

      <div className="max-w-4xl grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">

        {/* Left Column: Assignment & Template Meta */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden p-6">
            <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Layers className="w-4 h-4 text-gray-500" />
              Template Assignment
            </h2>

            {!hasConfiguration || !assignedTemplateSlug ? (
              <div className="text-center py-6 border border-dashed border-gray-200 rounded-xl bg-gray-50">
                <p className="text-sm text-gray-500 mb-4">No template selected.</p>
                <div className="mb-4">
                  <span className="text-xs font-medium text-gray-500 block mb-1">Available Template:</span>
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-gray-100 text-gray-800">
                    Arunika
                  </span>
                </div>
                <button
                  onClick={handleAssignArunika}
                  disabled={isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                  Assign Arunika
                </button>
              </div>
            ) : (
              <div className="border border-green-100 bg-green-50 rounded-xl p-5">
                <div className="flex items-center gap-2 text-green-800 font-semibold mb-2">
                  <CheckCircle2 className="w-5 h-5" />
                  Assigned
                </div>
                <p className="text-sm text-green-900 font-medium">
                  {assignedTemplate ? assignedTemplate.name : assignedTemplateSlug}
                </p>
                <p className="text-xs text-green-700 mt-1">
                  v{assignedTemplate?.version ?? '?'} — {assignedTemplateSlug}
                </p>
              </div>
            )}
          </div>

          {assignedTemplate && (
            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6">
              <h2 className="text-sm font-semibold text-gray-900 mb-3">Template Metadata</h2>
              <p className="text-sm text-gray-600 mb-4">{assignedTemplate.description}</p>
              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Component Key</div>
                  <div className="text-sm font-mono text-gray-800 bg-gray-50 p-2 rounded border border-gray-100">
                    {assignedTemplate.componentKey}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">Supported Sections</div>
                  <div className="flex flex-wrap gap-1.5 mt-1">
                    {assignedTemplate.supportedSections.map((sec) => (
                      <span key={sec} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                        {sec}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Section Records */}
        <div className="lg:col-span-2">
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden h-full flex flex-col">
            <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-gray-500" />
                <h2 className="text-sm font-semibold text-gray-900">Section Manager</h2>
              </div>
              <span className="text-xs font-medium text-gray-500 bg-white px-2 py-1 rounded-md border border-gray-200 shadow-sm">
                {sectionRecords.length} sections
              </span>
            </div>

            <div className="p-6 flex-1 overflow-auto relative">
              {sectionRecords.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-gray-500 border-2 border-dashed border-gray-100 rounded-xl p-8">
                  <ListOrdered className="w-8 h-8 text-gray-300 mb-3" />
                  <p className="text-sm font-medium">No sections initialized.</p>
                  <p className="text-xs mt-1">Assign a template to generate default section records.</p>
                </div>
              ) : (
                <SectionManagerList
                  eventId={eventId}
                  initialSections={sectionRecords.map(r => ({
                    id: r.id,
                    section_key: r.section_key,
                    enabled: r.enabled,
                    sort_order: r.sort_order,
                    data: r.data
                  }))}
                />
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Publish Panel sub-component
// ─────────────────────────────────────────────────────────────────────────────

interface PublishPanelProps {
  status: InvitationStatus;
  publicUrl: string | null;
  eventSlug: string | null | undefined;
  publishPending: boolean;
  copied: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
  onCopy: () => void;
}

function StatusBadge({ status }: { status: InvitationStatus }) {
  if (status === 'published') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Published
      </span>
    );
  }
  if (status === 'archived') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
        <Archive className="w-3 h-3" />
        Archived
      </span>
    );
  }
  // draft or null
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
      <CircleDashed className="w-3 h-3" />
      Draft
    </span>
  );
}

function PublishPanel({
  status,
  publicUrl,
  eventSlug,
  publishPending,
  copied,
  onPublish,
  onUnpublish,
  onCopy,
}: PublishPanelProps) {
  const isPublished = status === 'published';
  const isArchived = status === 'archived';

  return (
    <div className="max-w-4xl mb-2">
      <div
        className={`rounded-2xl border shadow-sm overflow-hidden ${
          isPublished
            ? 'bg-emerald-50 border-emerald-200'
            : isArchived
            ? 'bg-gray-50 border-gray-200'
            : 'bg-white border-gray-200'
        }`}
      >
        <div className="px-6 py-4 border-b border-inherit flex items-center gap-2">
          <Globe className="w-4 h-4 text-gray-500" />
          <h2 className="text-sm font-semibold text-gray-900">Publish Management</h2>
        </div>

        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center gap-5">
          {/* Status + URL info */}
          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider w-20 shrink-0">Status</span>
              <StatusBadge status={status} />
            </div>

            <div className="flex items-start gap-3">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider w-20 shrink-0 pt-0.5">Public URL</span>
              {isPublished && publicUrl ? (
                <span className="text-sm font-mono text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200 break-all">
                  {publicUrl}
                </span>
              ) : eventSlug ? (
                <span className="text-sm text-gray-400 italic">
                  /invitation/{eventSlug} <span className="not-italic font-normal text-gray-400">(available after publishing)</span>
                </span>
              ) : (
                <span className="text-sm text-gray-400 italic">Not available</span>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isPublished && publicUrl && (
              <>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-sm"
                >
                  <ExternalLink className="w-4 h-4" />
                  Open
                </a>
                <button
                  id="wi-copy-link-btn"
                  onClick={onCopy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors shadow-sm"
                >
                  {copied ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-emerald-600">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      Copy Link
                    </>
                  )}
                </button>
                <button
                  id="wi-unpublish-btn"
                  onClick={onUnpublish}
                  disabled={publishPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {publishPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CircleDashed className="w-4 h-4" />
                  )}
                  Unpublish
                </button>
              </>
            )}

            {!isPublished && !isArchived && (
              <button
                id="wi-publish-btn"
                onClick={onPublish}
                disabled={publishPending}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {publishPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Publish Invitation
              </button>
            )}

            {isArchived && (
              <span className="text-xs text-gray-500 italic px-3 py-2">
                Archived — publish actions disabled.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
