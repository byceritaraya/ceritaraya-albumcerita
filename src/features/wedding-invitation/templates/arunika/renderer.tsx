import React from 'react';
import { WeddingInvitationRendererProps } from '../types';
import { ArunikaLayout } from './components/layout';
import { SectionNavigation } from './components/section-navigation';

// Sections
import { ArunikaCoverSection } from './sections/cover';
import { getCoupleScenes } from './sections/couple';
import { ArunikaEventDetailsSection } from './sections/event-details';
import { ArunikaGallerySection } from './sections/gallery';
import { ArunikaLocationSection } from './sections/location';
import { ArunikaWishesSection } from './sections/wishes';
import { ArunikaClosingSection } from './sections/closing';

// Generic section component type (only data prop) for the registry
type GenericSectionComponent = React.ComponentType<{ data: Record<string, unknown> }>;

const SECTION_COMPONENTS: Record<string, GenericSectionComponent> = {
  cover: ArunikaCoverSection,
  gallery: ArunikaGallerySection,
  wishes: ArunikaWishesSection as GenericSectionComponent, // wishes doesn't use data prop currently
  closing: ArunikaClosingSection,
};

export function ArunikaRenderer({ sections, preview = false }: WeddingInvitationRendererProps) {

  // Create an array of renderable React nodes
  const renderableScenes: React.ReactNode[] = [];

  // Extract data for cross-section fallback logic (read-only, no mutation)
  const eventDetailsData = sections.find(s => s.section_key === 'event_details')?.data || {};
  const locationData = sections.find(s => s.section_key === 'location')?.data || {};

  for (const section of sections) {
    if (section.section_key === 'couple') {
      renderableScenes.push(...getCoupleScenes(section.data, section.section_key));
      continue;
    }

    // event_details and location have extended prop signatures; render them explicitly
    if (section.section_key === 'event_details') {
      renderableScenes.push(
        <ArunikaEventDetailsSection
          key={section.section_key}
          data={section.data}
          locationData={locationData}
        />
      );
      continue;
    }

    if (section.section_key === 'location') {
      renderableScenes.push(
        <ArunikaLocationSection
          key={section.section_key}
          data={section.data}
          legacyEventDetailsData={eventDetailsData}
        />
      );
      continue;
    }

    const Component = SECTION_COMPONENTS[section.section_key];
    if (Component) {
      renderableScenes.push(
        <Component key={section.section_key} data={section.data} />
      );
    }
  }

  return (
    <ArunikaLayout>
      {preview && (
        <div className="absolute top-4 right-4 z-50 bg-black/80 text-white text-[10px] font-mono px-2 py-1 rounded shadow-lg uppercase tracking-widest backdrop-blur-sm pointer-events-none">
          Admin Preview Mode
        </div>
      )}

      <SectionNavigation>
        {renderableScenes}
      </SectionNavigation>
    </ArunikaLayout>
  );
}
