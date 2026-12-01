import { API_BASE_URL } from './api.origin';

export { API_BASE_URL };

export function apiAssetUrl(url: string | null | undefined): string {
  if (!url || /^https?:\/\//i.test(url)) return url ?? '';
  return `${API_BASE_URL}/${url.replace(/^\/+/, '')}`;
}

export function isApiRequest(url: string): boolean {
  const apiOrigin = new URL(API_BASE_URL || '/', document.baseURI).origin;
  const request = new URL(url, document.baseURI);
  return request.origin === apiOrigin && request.pathname.startsWith('/api/');
}
