'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { getWeddingInvitationTemplate } from './templates/registry';
import { revalidatePath } from 'next/cache';
import type { SupabaseClient } from '@supabase/supabase-js';
import { uploadMedia, deleteMedia } from '@/lib/media';

/**
 * Resolves a public event ID (e.g. "E9LEJ3AP") to the internal database UUID.
 * If the input is already a UUID, it returns it directly.
 */
async function resolveInternalEventId(supabase: SupabaseClient, eventId: string): Promise<string> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId);
  if (isUuid) return eventId;

  const { data, error } = await supabase
    .from('events')
    .select('id')
    .eq('event_id', eventId)
    .single();

  if (error || !data) {
    throw new Error(`Event not found for ID: ${eventId}`);
  }
  return data.id;
}

/**
 * Assigns a Wedding Invitation template to an event's invitation record.
 * 
 * 1. Validates the template exists in the registry.
 * 2. Fetches the database template record.
 * 3. Upserts the `wedding_invitations` record.
 * 4. Initializes default sections for the template, avoiding duplicates.
 */
export async function assignWeddingInvitationTemplate(
  eventId: string,
  templateSlug: string
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();
    
    // 1. Validate template exists in our application registry
    const templateDefinition = getWeddingInvitationTemplate(templateSlug);
    if (!templateDefinition) {
      return { error: `Template '${templateSlug}' is not registered in the system.` };
    }

    // 2. Fetch the corresponding template ID from the database
    const { data: dbTemplate, error: templateError } = await supabase
      .from('wedding_invitation_templates')
      .select('id')
      .eq('slug', templateSlug)
      .eq('is_active', true)
      .maybeSingle();

    if (templateError) throw templateError;
    if (!dbTemplate) {
      return { error: `Template '${templateSlug}' does not exist or is inactive in the database.` };
    }

    // 3. Upsert the wedding_invitations record (ensure it exists and assign template)
    // First try to select it
    const { data: existingInvitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', eventId)
      .maybeSingle();

    if (invError) throw invError;
    
    let invitationId: string;

    if (!existingInvitation) {
      // Create new
      const { data: newInv, error: insertError } = await supabase
        .from('wedding_invitations')
        .insert({
          event_id: eventId,
          template_id: dbTemplate.id,
          status: 'draft',
        })
        .select('id')
        .single();
        
      if (insertError) throw insertError;
      invitationId = newInv.id;
    } else {
      // Update existing
      const { error: updateError } = await supabase
        .from('wedding_invitations')
        .update({ template_id: dbTemplate.id })
        .eq('id', existingInvitation.id);
        
      if (updateError) throw updateError;
      invitationId = existingInvitation.id;
    }

    // 4. Fetch existing sections to avoid duplicates
    const { data: existingSections, error: sectionsError } = await supabase
      .from('wedding_invitation_sections')
      .select('section_key')
      .eq('invitation_id', invitationId);

    if (sectionsError) throw sectionsError;

    const existingSectionKeys = new Set(existingSections?.map(s => s.section_key) || []);

    // 5. Initialize missing default sections
    const sectionsToInsert = templateDefinition.defaultSections
      .filter(sectionKey => !existingSectionKeys.has(sectionKey))
      .map((sectionKey, index) => ({
        invitation_id: invitationId,
        section_key: sectionKey,
        enabled: true,
        // Calculate a safe sort_order (e.g., append after existing, or just use index)
        // Since we are inserting missing ones, we just append them.
        sort_order: (existingSections?.length || 0) + index,
        data: {},
      }));

    if (sectionsToInsert.length > 0) {
      const { error: insertSectionsError } = await supabase
        .from('wedding_invitation_sections')
        .insert(sectionsToInsert);

      if (insertSectionsError) throw insertSectionsError;
    }

    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);
    return {};

  } catch (error: unknown) {
    console.error('[assignWeddingInvitationTemplate] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}

/**
 * Toggles the visibility of a specific wedding invitation section.
 * Validates that the section actually belongs to the specified event.
 * Returns an error if no row was matched (wrong sectionId for this event).
 */
export async function toggleSectionVisibility(
  eventId: string,
  sectionId: string,
  enabled: boolean
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();

    // 1. Basic input validation
    if (!sectionId || typeof sectionId !== 'string') {
      return { error: 'Invalid section ID.' };
    }

    // 2. Resolve public short-ID → internal UUID before querying wedding_invitations
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // 3. Resolve the invitation belonging to the event
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) {
      return { error: 'Wedding invitation configuration not found for this event.' };
    }

    // 3. Verify the section exists and belongs to this invitation before updating
    const { data: sectionCheck, error: checkError } = await supabase
      .from('wedding_invitation_sections')
      .select('id, section_key')
      .eq('id', sectionId)
      .eq('invitation_id', invitation.id)
      .maybeSingle();

    if (checkError) throw checkError;
    if (!sectionCheck) {
      return { error: 'Section not found or does not belong to this event.' };
    }

    // Protect Opening Gate from being hidden
    if (sectionCheck.section_key === 'opening_gate' && !enabled) {
      return { error: 'Opening Gate section cannot be hidden.' };
    }

    // 4. Perform the update
    const { error: updateError } = await supabase
      .from('wedding_invitation_sections')
      .update({ enabled })
      .eq('id', sectionId)
      .eq('invitation_id', invitation.id);

    if (updateError) throw updateError;

    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);
    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation/preview`);
    return {};

  } catch (error: unknown) {
    console.error('[toggleSectionVisibility] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}

/**
 * Reorders wedding invitation sections using a database RPC to ensure atomicity
 * and prevent cross-event updates.
 * Pre-validates input before calling the RPC.
 */
export async function reorderSections(
  eventId: string,
  orderedSectionIds: string[]
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();

    // 1. Server-side input pre-validation (do not rely solely on client or RPC)
    if (!Array.isArray(orderedSectionIds) || orderedSectionIds.length === 0) {
      return { error: 'Section order list must not be empty.' };
    }
    if (orderedSectionIds.some(id => typeof id !== 'string' || id.trim() === '')) {
      return { error: 'All section IDs must be non-empty strings.' };
    }
    const uniqueIds = new Set(orderedSectionIds);
    if (uniqueIds.size !== orderedSectionIds.length) {
      return { error: 'Section IDs must not contain duplicates.' };
    }

    // 2. Resolve public short-ID → internal UUID before querying wedding_invitations
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // 3. Resolve the invitation belonging to the event
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) {
      return { error: 'Wedding invitation configuration not found for this event.' };
    }

    // 4. Server-side check for opening_gate position
    const { data: sections, error: sectionsError } = await supabase
      .from('wedding_invitation_sections')
      .select('id, section_key')
      .in('id', orderedSectionIds);

    if (sectionsError) throw sectionsError;

    const openingGateSection = sections?.find(s => s.section_key === 'opening_gate');
    if (openingGateSection) {
      // If opening_gate exists, it MUST be the very first element in orderedSectionIds
      if (orderedSectionIds[0] !== openingGateSection.id) {
        return { error: 'Opening Gate section must always be the first section.' };
      }
    }

    // 5. Call the RPC to reorder atomically (RPC performs full-set + ownership validation)
    const { error: rpcError } = await supabase.rpc('reorder_wedding_invitation_sections', {
      p_invitation_id: invitation.id,
      p_section_ids: orderedSectionIds,
    });

    if (rpcError) throw rpcError;

    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);
    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation/preview`);
    return {};

  } catch (error: unknown) {
    console.error('[reorderSections] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}

// ── Section Validators ────────────────────────────────────────────────────────

/**
 * Validator context provided to each section validator.
 * Contains the resolved internal event UUID so validators can enforce
 * that submitted image object keys belong to the correct event.
 */
interface ValidatorContext {
  /** Resolved internal (UUID) event ID — used for cross-event key validation */
  internalEventId: string;
}

type ValidationResult =
  | { isValid: true; sanitizedData: Record<string, unknown> }
  | { isValid: false; error: string };

type ValidatorFn = (data: Record<string, unknown>, ctx: ValidatorContext) => ValidationResult;


/**
 * Validates that an image object key:
 *  1. Is a non-empty string
 *  2. Matches the expected `wedding-invitations/{internalEventId}/{sectionKey}/...` prefix
 *  3. Does not contain path traversal sequences
 */
function validateImageKey(
  value: unknown,
  fieldName: string,
  internalEventId: string,
  sectionKey: string
): ValidationResult | null {
  if (value === undefined) return null; // not present — OK
  if (typeof value !== 'string') {
    return { isValid: false, error: `${fieldName} must be a string.` };
  }
  const trimmed = value.trim();
  if (trimmed === '') return null; // empty string — will be omitted from sanitized output

  // Reject path traversal
  if (trimmed.includes('..') || trimmed.includes('//')) {
    return { isValid: false, error: `${fieldName} contains an invalid path.` };
  }

  // Reject non-string-path characters that shouldn't appear in object keys
  if (/[\x00-\x1f]/.test(trimmed)) {
    return { isValid: false, error: `${fieldName} contains invalid characters.` };
  }

  // Enforce that the key belongs to the correct event and section
  const expectedPrefix = `wedding-invitations/${internalEventId}/${sectionKey}/`;
  if (!trimmed.startsWith(expectedPrefix)) {
    return { isValid: false, error: `${fieldName} does not match the expected event/section prefix.` };
  }

  // Ensure the suffix (filename part) is non-empty and sane
  const suffix = trimmed.slice(expectedPrefix.length);
  if (!suffix || suffix.includes('/')) {
    return { isValid: false, error: `${fieldName} has an invalid file name segment.` };
  }

  return null; // passes all checks
}

const sectionValidators: Record<string, ValidatorFn> = {
  /**
   * Opening Gate section validator.
   */
  opening_gate: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['title', 'greeting', 'button_text', 'background_image_key'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for opening_gate section.` };
      }
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    if (data.title !== undefined) {
      if (typeof data.title !== 'string') return { isValid: false, error: 'title must be a string.' };
      const t = data.title.trim();
      if (t.length > 200) return { isValid: false, error: 'title must be 200 characters or fewer.' };
      if (t) sanitized.title = t;
    }
    if (data.greeting !== undefined) {
      if (typeof data.greeting !== 'string') return { isValid: false, error: 'greeting must be a string.' };
      const t = data.greeting.trim();
      if (t.length > 100) return { isValid: false, error: 'greeting must be 100 characters or fewer.' };
      if (t) sanitized.greeting = t;
    }
    if (data.button_text !== undefined) {
      if (typeof data.button_text !== 'string') return { isValid: false, error: 'button_text must be a string.' };
      const t = data.button_text.trim();
      if (t.length > 100) return { isValid: false, error: 'button_text must be 100 characters or fewer.' };
      if (t) sanitized.button_text = t;
    }
    if (data.background_image_key !== undefined) {
      const keyError = validateImageKey(data.background_image_key, 'background_image_key', ctx.internalEventId, 'opening_gate');
      if (keyError !== null) return keyError;
      const trimmed = (data.background_image_key as string).trim();
      if (trimmed) sanitized.background_image_key = trimmed;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Cover section validator.
   * Allowed fields: title, subtitle, cover_image_key
   * Image keys are validated against the caller's internalEventId.
   */
  cover: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['title', 'subtitle', 'cover_image_key'];

    // Whitelist enforcement — reject unexpected fields
    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for cover section.` };
      }
      // Reject nested objects and arrays
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    if (data.title !== undefined) {
      if (typeof data.title !== 'string') return { isValid: false, error: 'title must be a string.' };
      const t = data.title.trim();
      if (t.length > 200) return { isValid: false, error: 'title must be 200 characters or fewer.' };
      if (t) sanitized.title = t;
    }
    if (data.subtitle !== undefined) {
      if (typeof data.subtitle !== 'string') return { isValid: false, error: 'subtitle must be a string.' };
      const t = data.subtitle.trim();
      if (t.length > 200) return { isValid: false, error: 'subtitle must be 200 characters or fewer.' };
      if (t) sanitized.subtitle = t;
    }
    if (data.cover_image_key !== undefined) {
      const keyError = validateImageKey(data.cover_image_key, 'cover_image_key', ctx.internalEventId, 'cover');
      if (keyError !== null) return keyError;
      const trimmed = (data.cover_image_key as string).trim();
      if (trimmed) sanitized.cover_image_key = trimmed;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Couple section validator.
   * Allowed fields: bride_name, bride_image_key, groom_name, groom_image_key
   * All image keys are validated against the caller's internalEventId.
   * Nested objects are rejected outright.
   */
  couple: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = [
      'bride_name', 'bride_image_key', 'groom_name', 'groom_image_key',
      'bride_caption', 'bride_father_name', 'bride_mother_name',
      'groom_caption', 'groom_father_name', 'groom_mother_name'
    ];

    // Whitelist enforcement
    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for couple section.` };
      }
      // Nested objects and arrays are never acceptable
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    // Name and family string fields
    const stringFields = [
      'bride_name', 'groom_name',
      'bride_caption', 'bride_father_name', 'bride_mother_name',
      'groom_caption', 'groom_father_name', 'groom_mother_name'
    ] as const;

    for (const field of stringFields) {
      if (data[field] !== undefined) {
        if (typeof data[field] !== 'string') {
          return { isValid: false, error: `${field} must be a string.` };
        }
        const t = (data[field] as string).trim();
        if (t.length > 200) {
          return { isValid: false, error: `${field} must be 200 characters or fewer.` };
        }
        if (t) sanitized[field] = t;
      }
    }

    // Image key fields — validated against event UUID and section prefix
    for (const keyField of ['bride_image_key', 'groom_image_key'] as const) {
      if (data[keyField] !== undefined) {
        const keyError = validateImageKey(data[keyField], keyField, ctx.internalEventId, 'couple');
        if (keyError !== null) return keyError;
        const trimmed = (data[keyField] as string).trim();
        if (trimmed) sanitized[keyField] = trimmed;
      }
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Event details section validator.
   * Allowed fields: title, date, time, timezone, background_image_key
   */
  event_details: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['title', 'caption', 'date', 'time', 'timezone', 'background_image_key'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for event_details section.` };
      }
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    if (data.title !== undefined) {
      if (typeof data.title !== 'string') return { isValid: false, error: 'title must be a string.' };
      const t = data.title.trim();
      if (t.length > 200) return { isValid: false, error: 'title must be 200 characters or fewer.' };
      if (t) sanitized.title = t;
    }

    if (data.caption !== undefined) {
      if (typeof data.caption !== 'string') return { isValid: false, error: 'caption must be a string.' };
      const t = data.caption.trim();
      if (t.length > 500) return { isValid: false, error: 'caption must be 500 characters or fewer.' };
      if (t) sanitized.caption = t;
    }

    if (data.date !== undefined) {
      if (typeof data.date !== 'string') return { isValid: false, error: 'date must be a string.' };
      const t = data.date.trim();
      if (t !== '') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) {
          return { isValid: false, error: 'date must be in YYYY-MM-DD format.' };
        }
        const parsed = new Date(t + 'T00:00:00Z');
        if (isNaN(parsed.getTime())) {
          return { isValid: false, error: 'date is not a valid calendar date.' };
        }
        sanitized.date = t;
      }
    }

    if (data.time !== undefined) {
      if (typeof data.time !== 'string') return { isValid: false, error: 'time must be a string.' };
      const t = data.time.trim();
      if (t !== '') {
        if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(t)) {
          return { isValid: false, error: 'time must be in HH:mm format.' };
        }
        sanitized.time = t;
      }
    }

    if (data.timezone !== undefined) {
      if (typeof data.timezone !== 'string') return { isValid: false, error: 'timezone must be a string.' };
      const t = data.timezone.trim();
      if (t !== '') {
        if (t !== 'Asia/Makassar') {
          return { isValid: false, error: 'timezone must be Asia/Makassar for this phase.' };
        }
        sanitized.timezone = t;
      }
    } else {
      sanitized.timezone = 'Asia/Makassar'; // default
    }

    if (data.background_image_key !== undefined) {
      const keyError = validateImageKey(data.background_image_key, 'background_image_key', ctx.internalEventId, 'event_details');
      if (keyError !== null) return keyError;
      const trimmed = (data.background_image_key as string).trim();
      if (trimmed) sanitized.background_image_key = trimmed;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Gallery section validator.
   * Allowed fields: image_keys
   * All image keys are validated against the caller's internalEventId.
   */
  gallery: (data, ctx) => {
    const allowedFields = ['image_keys'];

    // Whitelist enforcement
    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for gallery section.` };
      }
    }

    if (data.image_keys !== undefined) {
      if (!Array.isArray(data.image_keys)) {
        return { isValid: false, error: 'image_keys must be an array.' };
      }
      if (data.image_keys.length > 20) {
        return { isValid: false, error: 'Gallery may contain at most 20 images.' };
      }

      const sanitizedKeys: string[] = [];
      const seenKeys = new Set<string>();

      for (let i = 0; i < data.image_keys.length; i++) {
        const item = data.image_keys[i];
        
        // validateImageKey will handle non-string checking, path traversal, etc.
        const keyError = validateImageKey(item, `image_keys[${i}]`, ctx.internalEventId, 'gallery');
        if (keyError !== null) return keyError;

        const trimmed = (item as string).trim();
        if (trimmed) {
          if (seenKeys.has(trimmed)) {
            return { isValid: false, error: `Duplicate key found: ${trimmed}` };
          }
          seenKeys.add(trimmed);
          sanitizedKeys.push(trimmed);
        }
      }
      return { isValid: true, sanitizedData: { image_keys: sanitizedKeys } };
    }

    return { isValid: true, sanitizedData: {} };
  },


  location: (data) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['venue', 'address', 'google_maps_url', 'events'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for location section.` };
      }
      // Arrays are allowed for 'events'
      if (key !== 'events' && typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    // Legacy fields
    if (data.venue !== undefined) {
      if (typeof data.venue !== 'string') return { isValid: false, error: 'venue must be a string.' };
      const t = data.venue.trim();
      if (t.length > 300) return { isValid: false, error: 'venue must be 300 characters or fewer.' };
      if (t) sanitized.venue = t;
    }

    if (data.address !== undefined) {
      if (typeof data.address !== 'string') return { isValid: false, error: 'address must be a string.' };
      const t = data.address.trim();
      if (t.length > 500) return { isValid: false, error: 'address must be 500 characters or fewer.' };
      if (t) sanitized.address = t;
    }

    if (data.google_maps_url !== undefined) {
      if (typeof data.google_maps_url !== 'string') {
        return { isValid: false, error: 'google_maps_url must be a string.' };
      }
      const t = data.google_maps_url.trim();
      if (t !== '') {
        let parsed: URL;
        try {
          parsed = new URL(t);
        } catch {
          return { isValid: false, error: 'google_maps_url is not a valid URL.' };
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return { isValid: false, error: 'google_maps_url must use http or https.' };
        }
        sanitized.google_maps_url = t;
      }
    }

    // New multi-events array
    if (data.events !== undefined) {
      if (!Array.isArray(data.events)) {
        return { isValid: false, error: 'events must be an array.' };
      }
      
      const sanitizedEvents = [];
      for (const [index, evt] of data.events.entries()) {
        if (typeof evt !== 'object' || evt === null) {
          return { isValid: false, error: `events[${index}] must be an object.` };
        }
        const sEvt: Record<string, unknown> = {};
        
        // Allowed fields for event item
        const evtAllowedFields = ['id', 'event_name', 'date', 'start_time', 'end_time', 'venue_name', 'address', 'google_maps_url'];
        for (const key of Object.keys(evt)) {
          if (!evtAllowedFields.includes(key)) {
            return { isValid: false, error: `Unexpected field '${key}' in events[${index}].` };
          }
        }
        
        if (typeof evt.id !== 'string') return { isValid: false, error: `events[${index}].id must be a string.` };
        sEvt.id = evt.id;

        if (typeof evt.event_name !== 'string') return { isValid: false, error: `events[${index}].event_name must be a string.` };
        sEvt.event_name = evt.event_name.trim();

        if (evt.date !== undefined) {
          if (typeof evt.date !== 'string') return { isValid: false, error: `events[${index}].date must be a string.` };
          sEvt.date = evt.date.trim();
        }

        if (evt.start_time !== undefined) {
          if (typeof evt.start_time !== 'string') return { isValid: false, error: `events[${index}].start_time must be a string.` };
          sEvt.start_time = evt.start_time.trim();
        }
        
        if (evt.end_time !== undefined) {
          if (typeof evt.end_time !== 'string') return { isValid: false, error: `events[${index}].end_time must be a string.` };
          sEvt.end_time = evt.end_time.trim();
        }

        if (evt.venue_name !== undefined) {
          if (typeof evt.venue_name !== 'string') return { isValid: false, error: `events[${index}].venue_name must be a string.` };
          sEvt.venue_name = evt.venue_name.trim();
        }

        if (evt.address !== undefined) {
          if (typeof evt.address !== 'string') return { isValid: false, error: `events[${index}].address must be a string.` };
          sEvt.address = evt.address.trim();
        }

        if (evt.google_maps_url !== undefined) {
          if (typeof evt.google_maps_url !== 'string') return { isValid: false, error: `events[${index}].google_maps_url must be a string.` };
          sEvt.google_maps_url = evt.google_maps_url.trim();
        }
        
        sanitizedEvents.push(sEvt);
      }
      sanitized.events = sanitizedEvents;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Wishes section validator.
   * Allowed fields: heading, subtitle
   * Both are optional display-configuration strings stored in the section JSONB.
   * Guest wish data (wedding_wishes table) is NOT validated here.
   */
  wishes: (data) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['heading', 'subtitle'];

    // Whitelist enforcement — reject unexpected fields
    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for wishes section.` };
      }
      // Reject nested objects and arrays
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    if (data.heading !== undefined) {
      if (typeof data.heading !== 'string') return { isValid: false, error: 'heading must be a string.' };
      const t = data.heading.trim();
      if (t.length > 200) return { isValid: false, error: 'heading must be 200 characters or fewer.' };
      if (t) sanitized.heading = t;
    }

    if (data.subtitle !== undefined) {
      if (typeof data.subtitle !== 'string') return { isValid: false, error: 'subtitle must be a string.' };
      const t = data.subtitle.trim();
      if (t.length > 300) return { isValid: false, error: 'subtitle must be 300 characters or fewer.' };
      if (t) sanitized.subtitle = t;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  /**
   * Closing section validator.
   * Allowed fields: title, message, background_image_key
   * Image key is validated against the caller's internalEventId.
   */
  closing: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['title', 'message', 'background_image_key'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for closing section.` };
      }
      if (typeof data[key] === 'object' && data[key] !== null) {
        return { isValid: false, error: `Field '${key}' must not be a nested object or array.` };
      }
    }

    if (data.title !== undefined) {
      if (typeof data.title !== 'string') return { isValid: false, error: 'title must be a string.' };
      const t = data.title.trim();
      if (t.length > 200) return { isValid: false, error: 'title must be 200 characters or fewer.' };
      if (t) sanitized.title = t;
    }

    if (data.message !== undefined) {
      if (typeof data.message !== 'string') return { isValid: false, error: 'message must be a string.' };
      const t = data.message.trim();
      if (t.length > 1000) return { isValid: false, error: 'message must be 1000 characters or fewer.' };
      if (t) sanitized.message = t;
    }

    if (data.background_image_key !== undefined) {
      const keyError = validateImageKey(data.background_image_key, 'background_image_key', ctx.internalEventId, 'closing');
      if (keyError !== null) return keyError;
      const trimmed = (data.background_image_key as string).trim();
      if (trimmed) sanitized.background_image_key = trimmed;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  love_story: (data, ctx) => {
    const sanitized: Record<string, unknown> = {};
    // heading: optional section title (e.g. 'Our Story')
    // items: array of StoryItem objects
    const allowedFields = ['heading', 'items'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for love_story section.` };
      }
    }

    if (data.heading !== undefined) {
      if (typeof data.heading !== 'string') return { isValid: false, error: 'heading must be a string.' };
      const t = data.heading.trim();
      if (t.length > 100) return { isValid: false, error: 'heading must be 100 characters or fewer.' };
      if (t) sanitized.heading = t;
    }

    if (data.items !== undefined) {
      if (!Array.isArray(data.items)) {
        return { isValid: false, error: 'items must be an array.' };
      }
      
      const sanitizedItems = [];
      for (const [index, item] of data.items.entries()) {
        if (typeof item !== 'object' || item === null) {
          return { isValid: false, error: `items[${index}] must be an object.` };
        }
        const sItem: Record<string, unknown> = {};
        
        // date_label: the display date string (e.g. '2019', 'Juli 2021')
        const itemFields = ['id', 'date_label', 'title', 'description', 'image_key'];
        for (const key of Object.keys(item)) {
          if (!itemFields.includes(key)) {
            return { isValid: false, error: `Unexpected field '${key}' in items[${index}].` };
          }
        }
        
        if (item.id !== undefined) {
          if (typeof item.id !== 'string') return { isValid: false, error: `items[${index}].id must be a string.` };
          sItem.id = item.id;
        }

        if (typeof item.date_label !== 'string') return { isValid: false, error: `items[${index}].date_label must be a string.` };
        sItem.date_label = item.date_label.trim();

        if (typeof item.title !== 'string') return { isValid: false, error: `items[${index}].title must be a string.` };
        sItem.title = item.title.trim();

        // description is optional
        if (item.description !== undefined) {
          if (typeof item.description !== 'string') return { isValid: false, error: `items[${index}].description must be a string.` };
          const desc = item.description.trim();
          if (desc) sItem.description = desc;
        }

        if (item.image_key !== undefined) {
          const keyError = validateImageKey(item.image_key, `items[${index}].image_key`, ctx.internalEventId, 'love_story');
          if (keyError !== null) return keyError;
          const trimmedKey = (item.image_key as string).trim();
          if (trimmedKey) sItem.image_key = trimmedKey;
        }
        
        sanitizedItems.push(sItem);
      }
      sanitized.items = sanitizedItems;
    }

    return { isValid: true, sanitizedData: sanitized };
  },

  gift: (data) => {
    const sanitized: Record<string, unknown> = {};
    const allowedFields = ['intro', 'accounts'];

    for (const key of Object.keys(data)) {
      if (!allowedFields.includes(key)) {
        return { isValid: false, error: `Unexpected field '${key}' for gift section.` };
      }
    }

    if (data.intro !== undefined) {
      if (typeof data.intro !== 'string') return { isValid: false, error: 'intro must be a string.' };
      sanitized.intro = data.intro.trim();
    }

    if (data.accounts !== undefined) {
      if (!Array.isArray(data.accounts)) {
        return { isValid: false, error: 'accounts must be an array.' };
      }
      
      const sanitizedAccounts = [];
      for (const [index, account] of data.accounts.entries()) {
        if (typeof account !== 'object' || account === null) {
          return { isValid: false, error: `accounts[${index}] must be an object.` };
        }
        const sAccount: Record<string, unknown> = {};
        
        const accountFields = ['id', 'bank_name', 'account_holder', 'account_number'];
        for (const key of Object.keys(account)) {
          if (!accountFields.includes(key)) {
            return { isValid: false, error: `Unexpected field '${key}' in accounts[${index}].` };
          }
        }
        
        if (typeof account.id !== 'string') return { isValid: false, error: `accounts[${index}].id must be a string.` };
        sAccount.id = account.id;

        if (typeof account.bank_name !== 'string') return { isValid: false, error: `accounts[${index}].bank_name must be a string.` };
        sAccount.bank_name = account.bank_name.trim();

        if (typeof account.account_holder !== 'string') return { isValid: false, error: `accounts[${index}].account_holder must be a string.` };
        sAccount.account_holder = account.account_holder.trim();

        if (typeof account.account_number !== 'string') return { isValid: false, error: `accounts[${index}].account_number must be a string.` };
        sAccount.account_number = account.account_number.trim();

        sanitizedAccounts.push(sAccount);
      }
      sanitized.accounts = sanitizedAccounts;
    }

    return { isValid: true, sanitizedData: sanitized };
  },
};

/**
 * Updates the JSONB `data` field of a specific wedding invitation section.
 *
 * Validation is context-aware: each validator receives the resolved
 * internalEventId so it can enforce that submitted image object keys
 * belong to the correct event (cross-event injection prevention).
 */
export async function updateSectionData(
  eventId: string,
  sectionId: string,
  data: Record<string, unknown>
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();

    if (!sectionId || typeof sectionId !== 'string') return { error: 'Invalid section ID.' };
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'Section data must be a plain object.' };

    const internalEventId = await resolveInternalEventId(supabase, eventId);

    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) return { error: 'Wedding invitation configuration not found for this event.' };

    const { data: sectionCheck, error: checkError } = await supabase
      .from('wedding_invitation_sections')
      .select('id, section_key')
      .eq('id', sectionId)
      .eq('invitation_id', invitation.id)
      .maybeSingle();

    if (checkError) throw checkError;
    if (!sectionCheck) return { error: 'Section not found or does not belong to this event.' };

    const validator = sectionValidators[sectionCheck.section_key];
    if (!validator) return { error: `Updates to section type '${sectionCheck.section_key}' are not supported yet.` };

    // Pass the resolved internalEventId as context so validators can enforce
    // per-event image key constraints.
    const validationResult = validator(data, { internalEventId });
    if (!validationResult.isValid) return { error: `Validation failed: ${validationResult.error}` };

    const { error: updateError } = await supabase
      .from('wedding_invitation_sections')
      .update({ data: validationResult.sanitizedData })
      .eq('id', sectionId)
      .eq('invitation_id', invitation.id);

    if (updateError) throw updateError;

    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);
    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation/preview`);
    return {};

  } catch (error: unknown) {
    console.error('[updateSectionData] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}


/**
 * Uploads a media file for a specific Wedding Invitation section.
 * Validates the section exists and belongs to the event before generating
 * a server-side path for the upload.
 */
export async function uploadSectionMedia(
  eventId: string,
  sectionKey: string,
  formData: FormData
): Promise<{ error?: string; objectKey?: string }> {
  try {
    const file = formData.get('file') as File | null;
    if (!file) return { error: 'No file provided' };

    // File validation
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return { error: 'Only JPEG, PNG, and WebP images are allowed.' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { error: 'File size must be under 5MB.' };
    }

    const supabase = createServiceClient();
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // Verify invitation exists
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) {
      return { error: 'Wedding invitation configuration not found for this event.' };
    }

    // Server-side path generation
    const ext = file.name.split('.').pop();
    const objectKey = `wedding-invitations/${internalEventId}/${sectionKey}/${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await uploadMedia({
      objectKey,
      body: buffer,
      contentType: file.type,
    });

    if ('error' in result) {
      return { error: result.error };
    }

    return { objectKey: result.objectKey };
  } catch (error: unknown) {
    console.error('[uploadSectionMedia] error:', error);
    return { error: 'Failed to upload media.' };
  }
}

/**
 * Safely deletes a media object if it matches the valid wedding-invitations prefix
 * for the given event and section.
 */
export async function deleteSectionMedia(
  eventId: string,
  sectionKey: string,
  objectKey: string
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // Strict path validation to prevent cross-event/cross-bucket deletion
    const expectedPrefix = `wedding-invitations/${internalEventId}/${sectionKey}/`;
    if (!objectKey.startsWith(expectedPrefix)) {
      return { error: 'Invalid object key prefix.' };
    }

    const result = await deleteMedia(objectKey);
    if (result.error) return { error: result.error };

    return {};
  } catch (error: unknown) {
    console.error('[deleteSectionMedia] error:', error);
    return { error: 'Failed to delete media.' };
  }
}

/**
 * Submits a guest wish for a specific wedding invitation.
 * 
 * @param invitationId - Bound server-side to prevent client tampering.
 * @param payload - Client-submitted data including honeypot.
 */
export async function submitGuestWish(
  invitationId: string,
  payload: { guestName: string; message: string; attendance?: string; website?: string }
): Promise<{ success: boolean; error?: string; wish?: { id: string; guest_name: string; message: string; attendance?: string; created_at: string } }> {
  try {
    // 1. Minimal Honeypot protection
    if (payload.website && payload.website.trim() !== '') {
      // Silently ignore bots filling the honeypot
      return { success: false, error: 'Ucapan belum dapat dikirim saat ini.' };
    }

    // 2. Strict Input Validation
    if (typeof payload.guestName !== 'string' || typeof payload.message !== 'string') {
      return { success: false, error: 'Input tidak valid.' };
    }

    const guestName = payload.guestName.trim();
    const message = payload.message.trim();

    if (guestName.length < 1 || guestName.length > 100) {
      return { success: false, error: 'Nama harus diisi dan maksimal 100 karakter.' };
    }

    if (message.length < 1 || message.length > 2000) {
      return { success: false, error: 'Ucapan harus diisi dan maksimal 2000 karakter.' };
    }

    const supabase = createServiceClient();

    // 3. Verify Invitation Status
    // Only allow submission if the invitation exists and is actually published.
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('status')
      .eq('id', invitationId)
      .single();

    if (invError || !invitation) {
      return { success: false, error: 'Ucapan belum dapat dikirim saat ini.' };
    }

    if (invitation.status !== 'published') {
      return { success: false, error: 'Ucapan belum dapat dikirim saat ini.' };
    }

    // 4. Database Insert
    // is_visible defaults to true in the database schema.
    const { data: newWish, error: insertError } = await supabase
      .from('wedding_wishes')
      .insert({
        invitation_id: invitationId,
        guest_name: guestName,
        message: message,
        attendance: payload.attendance || null,
      })
      .select('id, guest_name, message, attendance, created_at')
      .single();

    if (insertError) {
      console.error('[submitGuestWish] insert error:', insertError);
      return { success: false, error: 'Ucapan belum dapat dikirim. Silakan coba lagi.' };
    }

    return { success: true, wish: newWish };
  } catch (error: unknown) {
    console.error('[submitGuestWish] unexpected error:', error);
    return { success: false, error: 'Ucapan belum dapat dikirim. Silakan coba lagi.' };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Publish / Unpublish actions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Publishes a wedding invitation for the given event.
 *
 * Security:
 * - Resolves internal event UUID from public event ID.
 * - Verifies the wedding_invitations record belongs to this event.
 * - Never accepts invitation_id from the client.
 */
export async function publishWeddingInvitation(
  eventId: string
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();

    // 1. Resolve public short-ID → internal UUID
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // 2. Fetch event slug for cache revalidation
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('slug')
      .eq('id', internalEventId)
      .single();

    if (eventError || !event) {
      return { error: 'Event not found.' };
    }

    // 3. Resolve the wedding invitation belonging to this event
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) {
      return { error: 'Wedding invitation configuration not found for this event.' };
    }

    // 4. Update status to published (ownership double-checked via event_id)
    const { error: updateError } = await supabase
      .from('wedding_invitations')
      .update({ status: 'published' })
      .eq('id', invitation.id)
      .eq('event_id', internalEventId);

    if (updateError) throw updateError;

    // 5. Revalidate public and admin paths
    if (event.slug) {
      revalidatePath(`/invitation/${event.slug}`);
    }
    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);

    return {};
  } catch (error: unknown) {
    console.error('[publishWeddingInvitation] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}

/**
 * Unpublishes a wedding invitation (sets status back to draft).
 *
 * Security: Same ownership guards as publishWeddingInvitation.
 */
export async function unpublishWeddingInvitation(
  eventId: string
): Promise<{ error?: string }> {
  try {
    const supabase = createServiceClient();

    // 1. Resolve public short-ID → internal UUID
    const internalEventId = await resolveInternalEventId(supabase, eventId);

    // 2. Fetch event slug for cache revalidation
    const { data: event, error: eventError } = await supabase
      .from('events')
      .select('slug')
      .eq('id', internalEventId)
      .single();

    if (eventError || !event) {
      return { error: 'Event not found.' };
    }

    // 3. Resolve the wedding invitation belonging to this event
    const { data: invitation, error: invError } = await supabase
      .from('wedding_invitations')
      .select('id')
      .eq('event_id', internalEventId)
      .single();

    if (invError || !invitation) {
      return { error: 'Wedding invitation configuration not found for this event.' };
    }

    // 4. Update status back to draft (ownership double-checked via event_id)
    const { error: updateError } = await supabase
      .from('wedding_invitations')
      .update({ status: 'draft' })
      .eq('id', invitation.id)
      .eq('event_id', internalEventId);

    if (updateError) throw updateError;

    // 5. Revalidate public and admin paths
    if (event.slug) {
      revalidatePath(`/invitation/${event.slug}`);
    }
    revalidatePath(`/admin/events/${eventId}/services/wedding-invitation`);

    return {};
  } catch (error: unknown) {
    console.error('[unpublishWeddingInvitation] error:', error);
    const err = error as Error;
    return { error: err.message || 'An unexpected error occurred.' };
  }
}
