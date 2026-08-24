/**
 * Utility for resolving media object keys to browser-accessible URLs.
 * 
 * Uses the proxy route /api/media/download to fetch presigned media
 * so the frontend does not need to handle AWS SDK or bucket URLs.
 */

export function resolveMediaUrl(objectKey: string | undefined | null): string | undefined {
  if (!objectKey) return undefined;
  
  // If it's already an absolute URL (e.g. legacy external link), return it as-is.
  if (objectKey.startsWith('http://') || objectKey.startsWith('https://') || objectKey.startsWith('/api/')) {
    return objectKey;
  }

  return `/api/media/download?key=${encodeURIComponent(objectKey)}`;
}
