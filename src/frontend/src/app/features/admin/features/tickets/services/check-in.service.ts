import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CheckInResponse } from '../models/ticket.models';
import { TicketsApiService } from './tickets-api.service';

@Injectable({ providedIn: 'root' })
export class CheckInService {
  private readonly ticketsApi = inject(TicketsApiService);

  async checkInAsync(token: string): Promise<CheckInResponse> {
    const response = await firstValueFrom(this.ticketsApi.checkIn(token));
    if (response.success && response.result === 'Success') {
      return { result: 'success', checkedInAt: new Date().toISOString() };
    }
    return {
      result: response.result === 'AlreadyUsed' ? 'already_used' : 'invalid_status',
      reason: response.message ?? 'Ticket check-in was not accepted.',
    };
  }
}
