import React from 'react';
import { WeddingInvitationRendererProps } from '../types';
import { ArunikaLayout } from './components/layout';
import { SectionNavigation } from './components/section-navigation';

// Sections
import { ArunikaOpeningGateSection } from './sections/opening-gate';
import { ArunikaCoverSection } from './sections/cover';
import { getCoupleScenes } from './sections/couple';
import { ArunikaEventDetailsSection } from './sections/event-details';
import { ArunikaGallerySection } from './sections/gallery';
import { ArunikaLocationSection } from './sections/location';
import { ArunikaWishesSection } from './sections/wishes';
import { ArunikaClosingSection } from './sections/closing';
import { ArunikaLoveStorySection } from './sections/love-story';
import { ArunikaGiftSection } from './sections/gift';

// Generic section component type (only data prop) for the registry
type GenericSectionComponent = React.ComponentType<{ data: Record<string, unknown> }>;

const SECTION_COMPONENTS: Record<string, GenericSectionComponent> = {
  cover: ArunikaCoverSection,
  gallery: ArunikaGallerySection,
  closing: ArunikaClosingSection,
  love_story: ArunikaLoveStorySection,
  gift: ArunikaGiftSection,
};

export function ArunikaRenderer({ sections, preview = false, invitation, eventName, recipientName }: WeddingInvitationRendererProps) {

  // Create an array of renderable React nodes for SectionNavigation (NOT including Opening Gate)
  const renderableScenes: React.ReactNode[] = [];

  // Extract data for cross-section fallback logic (read-only, no mutation)
  const eventDetailsData = sections.find(s => s.section_key === 'event_details')?.data || {};
  const locationData = sections.find(s => s.section_key === 'location')?.data || {};

  // Extract Opening Gate data separately — it renders OUTSIDE SectionNavigation as an overlay
  const openingGateSection = sections.find(s => s.section_key === 'opening_gate');

  for (const section of sections) {
    // Opening Gate is rendered outside SectionNavigation — skip it here
    if (section.section_key === 'opening_gate') continue;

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

    if (section.section_key === 'wishes') {
      renderableScenes.push(
        <ArunikaWishesSection
          key={section.section_key}
          data={section.data}
          invitationId={invitation.id}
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
        <div className="absolute top-4 right-4 z-[200] bg-black/80 text-white text-[10px] font-mono px-2 py-1 rounded shadow-lg uppercase tracking-widest backdrop-blur-sm pointer-events-none">
          Admin Preview Mode
        </div>
      )}

      {/* Opening Gate renders as a fixed overlay OUTSIDE SectionNavigation.
          This ensures it never occupies a scroll slot and does not affect
          the layout of Cover or any other section. */}
      <ArunikaOpeningGateSection
        data={openingGateSection?.data}
        eventName={eventName}
        recipientName={recipientName}
      />

      <SectionNavigation>
        {renderableScenes}
      </SectionNavigation>
    </ArunikaLayout>
  );
}
