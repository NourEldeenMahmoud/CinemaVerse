import { Injectable, inject } from '@angular/core';
import { map, Observable, of } from 'rxjs';
import { QrTicketResult } from '../models/ticket.models';
import { TicketsApiService } from './tickets-api.service';

@Injectable({ providedIn: 'root' })
export class TicketLookupService {
  private readonly ticketsApi = inject(TicketsApiService);

  validateTokenFormat(token: string): boolean {
    return /^[a-zA-Z0-9+/_=-]{8,128}$/.test(token.trim());
  }

  normalizeToken(token: string): string {
    return token.trim();
  }

  lookupByTokenAsync(token: string): Observable<QrTicketResult | null> {
    if (!this.validateTokenFormat(token)) return of(null);

    return this.ticketsApi.checkQr(token.trim()).pipe(map(result => {
      if (!result.isFound) return null;

      return {
        ticketNumber: result.ticketNumber ?? '',
        movie: result.movieName ?? 'Unknown movie',
        showtime: result.showStartTime ? new Date(result.showStartTime).toLocaleString() : '—',
        location: [result.branchName, result.hallNumber].filter(Boolean).join(' · '),
        seat: result.seatLabel ?? '—',
        price: new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(result.price ?? 0),
        status: result.status === 'Active' ? 'ACTIVE' : result.status === 'Used' ? 'USED' : 'CANCELLED',
        duration: '—',
        format: result.hallType ?? 'Standard',
      };
    }));
  }
}
