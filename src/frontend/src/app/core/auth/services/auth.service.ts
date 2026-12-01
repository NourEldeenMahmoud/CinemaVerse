import { inject, Injectable } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { ApiClientService } from '../../http/api-client.service';
import { CurrentUser } from '../auth.models';
import { AuthResponse, AuthTokens, AuthUser } from '../models/auth-response';
import { LoginRequest } from '../models/login-request';
import { RegisterRequest } from '../models/register-request';
import { LogoutRequest } from '../models/logout-request';
import { decodeJwtPayload, extractRoleFromPayload, readStringClaim } from '../utils/jwt.util';
import { AuthStateService } from './auth-state.service';
import { TokenService } from './token.service';
import { TokenStoreService } from '../token-store.service';

const ADMIN_ROLES = ['admin', 'administrator', 'superadmin'];
const USER_ROLES = ['user', 'regularuser'];

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiClient = inject(ApiClientService);
  private readonly tokenService = inject(TokenService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly authState = inject(AuthStateService);

  private refreshRequest: Observable<string | null> | null = null;

  readonly currentUser$ = this.authState.currentUser$.pipe(map((user) => this.toCurrentUser(user)));

  constructor() {
    const token = this.tokenService.getToken();
    if (token) {
      const userFromToken = this.userFromToken(token);
      this.authState.setAuthenticated(userFromToken !== null && (this.hasValidAccessToken() || !!this.tokenStore.getRefreshToken()));
      this.authState.setCurrentUser(userFromToken);
    }
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.apiClient.post<AuthResponse, LoginRequest>('/api/auth/login', request).pipe(
      tap(tokens => this.saveSession(tokens)),
    );
  }

  register(request: RegisterRequest): Observable<{ userId: number }> {
    return this.apiClient.post<{ userId: number }, RegisterRequest>('/api/auth/register', request);
  }

  logout(): Observable<void> {
    return (this.refreshRequest ?? of(null)).pipe(
      switchMap(() => {
        const request = this.getRefreshRequest();
        return request ? this.apiClient.post<void, LogoutRequest>('/api/auth/logout', request) : of(void 0);
      }),
      catchError(() => of(void 0)),
      finalize(() => this.clearSession()),
    );
  }

  hasValidAccessToken(): boolean {
    const expiresAt = decodeJwtPayload(this.tokenStore.getAccessToken())?.['exp'];
    return typeof expiresAt === 'number' && expiresAt * 1000 > Date.now();
  }

  refreshSession(): Observable<string | null> {
    if (this.refreshRequest) return this.refreshRequest;

    const request = this.getRefreshRequest();
    if (!request) {
      this.clearSession();
      return of(null);
    }

    this.refreshRequest = this.apiClient.post<AuthTokens, LogoutRequest>('/api/auth/refresh-token', request).pipe(
      map(tokens => {
        if (this.tokenStore.getRefreshToken() !== request.refreshToken) return null;
        this.saveSession(tokens);
        return tokens.accessToken;
      }),
      catchError(error => {
        if ([400, 401, 403].includes(error.status) && this.tokenStore.getRefreshToken() === request.refreshToken) {
          this.clearSession();
        }
        return of(null);
      }),
      finalize(() => { this.refreshRequest = null; }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.refreshRequest;
  }

  private getRefreshRequest(): LogoutRequest | null {
    const refreshToken = this.tokenStore.getRefreshToken();
    const email = this.authState.currentUserValue?.email;
    return refreshToken && email ? { refreshToken, email } : null;
  }

  private saveSession(tokens: AuthTokens): void {
    this.tokenStore.setAccessToken(tokens.accessToken);
    this.tokenStore.setRefreshToken(tokens.refreshToken);
    this.authState.setCurrentUser(this.userFromToken(tokens.accessToken));
    this.authState.setAuthenticated(true);
  }

  isAuthenticated$(): Observable<boolean> {
    return this.authState.isAuthenticated$;
  }

  loadMe(): Observable<CurrentUser | null> {
    return of(this.toCurrentUser(this.authState.currentUserValue));
  }

  getCurrentRole(): string | null {
    const stateRole = this.authState.currentUserValue?.role;
    if (stateRole) {
      return stateRole;
    }

    const token = this.tokenService.getToken();
    const payload = decodeJwtPayload(token);
    if (!payload) {
      return null;
    }

    return extractRoleFromPayload(payload);
  }

  isAdmin(): boolean {
    return ADMIN_ROLES.includes(this.getCurrentRole()?.toLowerCase() ?? '');
  }

  isUser(): boolean {
    return USER_ROLES.includes(this.getCurrentRole()?.toLowerCase() ?? '');
  }

  private toCurrentUser(user: AuthUser | null): CurrentUser | null {
    if (!user?.email && !user?.role && !user?.id) {
      return null;
    }

    return {
      id: user.id ?? '',
      email: user.email ?? '',
      role: user.role ?? '',
    };
  }

  private clearSession(): void {
    this.tokenStore.clear();
    this.authState.clear();
  }

  private userFromToken(token: string): AuthUser | null {
    const payload = decodeJwtPayload(token);
    if (!payload) {
      return null;
    }

    return {
      id:
        readStringClaim(payload, 'sub') ??
        readStringClaim(payload, 'nameid') ??
        readStringClaim(
          payload,
          'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier',
        ) ??
        undefined,
      email:
        readStringClaim(payload, 'email') ??
        readStringClaim(
          payload,
          'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
        ) ??
        undefined,
      firstName:
        readStringClaim(payload, 'firstName') ??
        readStringClaim(payload, 'given_name') ??
        readStringClaim(
          payload,
          'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname',
        ) ??
        undefined,
      lastName:
        readStringClaim(payload, 'lastName') ??
        readStringClaim(payload, 'family_name') ??
        readStringClaim(payload, 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname') ??
        undefined,
      role: extractRoleFromPayload(payload) ?? undefined,
    };
  }
}
