import type { SectionEditorComponent } from './types';
import { CoverSectionEditor } from './cover-editor';
import { CoupleSectionEditor } from './couple-editor';
import { EventDetailsSectionEditor } from './event-details-editor';
import { GallerySectionEditor } from './gallery-editor';
import { LocationSectionEditor } from './location-editor';
import { WishesSectionEditor } from './wishes-editor';
import { ClosingSectionEditor } from './closing-editor';
import { OpeningGateEditor } from './opening-gate-editor';
import { LoveStorySectionEditor } from './love-story-editor';
import { GiftSectionEditor } from './gift-editor';

/**
 * Registry mapping section_key → editor component.
 *
 * Only sections with a complete, persisted editor implementation
 * appear here. Unknown keys return null — the host renders
 * a "Coming Soon" state instead of faking editing support.
 *
 * To add a new editor:
 * 1. Create `./your-key-editor.tsx` implementing SectionEditorProps
 * 2. Import it here
 * 3. Add one line: your_key: YourKeyEditor
 */
const sectionEditorRegistry: Record<string, SectionEditorComponent> = {
  opening_gate: OpeningGateEditor,
  cover: CoverSectionEditor,
  couple: CoupleSectionEditor,
  event_details: EventDetailsSectionEditor,
  gallery: GallerySectionEditor,
  location: LocationSectionEditor,
  wishes: WishesSectionEditor,
  closing: ClosingSectionEditor,
  love_story: LoveStorySectionEditor,
  gift: GiftSectionEditor,
};

/**
 * Returns the editor component for a given section_key,
 * or null if no editor is registered yet.
 */
export function getSectionEditor(sectionKey: string): SectionEditorComponent | null {
  return sectionEditorRegistry[sectionKey] ?? null;
}
