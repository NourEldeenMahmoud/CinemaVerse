import { HttpErrorResponse } from '@angular/common/http';

interface ApiErrorBody {
  message?: string;
  title?: string;
  code?: string;
  errors?: Record<string, string[]>;
  error?: ApiErrorBody | string;
}

export function apiError(error: unknown, fallback: string): { message: string; code: string | null } {
  if (!(error instanceof HttpErrorResponse)) return { message: fallback, code: null };
  const body = error.error as ApiErrorBody | string | null;
  if (typeof body === 'string') return { message: body.trim() || fallback, code: null };
  const inner = typeof body?.error === 'object' ? body.error : body;
  const details = inner?.errors ?? body?.errors;
  const firstDetail = Object.values(details ?? {}).flat().find(value => typeof value === 'string');
  const message = firstDetail
    ?? inner?.message
    ?? (typeof body?.error === 'string' ? body.error : undefined)
    ?? body?.title
    ?? fallback;
  return { message, code: inner?.code ?? body?.code ?? null };
}
