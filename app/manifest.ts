// app/manifest.ts — Web App Manifest for PWA installability
// This file is served as /manifest.webmanifest automatically by Next.js 14.

import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'NYCBuildings.ai',
    short_name: 'NYC Buildings',
    description: 'NYC building intelligence in a search bar.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F4F0E8',
    theme_color: '#1A1612',
    orientation: 'portrait',
    categories: ['business', 'productivity', 'utilities'],
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
