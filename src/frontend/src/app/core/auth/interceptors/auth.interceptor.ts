import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, switchMap, throwError } from 'rxjs';
import { isApiRequest } from '../../config/api.config';
import { AuthService } from '../services/auth.service';
import { TokenStoreService } from '../token-store.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!isApiRequest(request.url) || new URL(request.url, document.baseURI).pathname.startsWith('/api/auth/')) {
    return next(request);
  }

  const tokens = inject(TokenStoreService);
  const initialToken = tokens.getAccessToken();
  if (!initialToken) return next(request);

  const auth = inject(AuthService);
  const withToken = (token: string) => request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return next(withToken(initialToken)).pipe(
    catchError(error => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) return throwError(() => error);
      const currentToken = tokens.getAccessToken();
      const refresh = currentToken && currentToken !== initialToken ? of(currentToken) : auth.refreshSession();
      return refresh.pipe(switchMap(token => token ? next(withToken(token)) : throwError(() => error)));
    }),
  );
};
