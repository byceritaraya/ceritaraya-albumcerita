import { WeddingInvitationTemplate } from '../types';
import { ArunikaRenderer } from './renderer';

export const arunikaTemplate: WeddingInvitationTemplate = {
  slug: 'arunika',
  name: 'Arunika',
  version: 2,
  description: 'A classic and elegant wedding invitation template with modern typography and smooth animations.',
  componentKey: 'wedding-template-arunika',
  supportedSections: [
    'opening_gate',
    'cover',
    'event_details',
    'love_story',
    'couple',
    'location',
    'gallery',
    'wishes',
    'gift',
    'closing',
  ],
  defaultSections: [
    'opening_gate',
    'cover',
    'event_details',
    'love_story',
    'couple',
    'location',
    'gallery',
    'wishes',
    'gift',
    'closing',
  ],
  Renderer: ArunikaRenderer,
};
