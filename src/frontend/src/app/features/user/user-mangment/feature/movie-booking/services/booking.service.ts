import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { ApiClientService } from '../../../../../../core/http/api-client.service';
import { IBooking } from '../../bookings/interfaces/booking.interface';
import { CreateBookingRequest } from '../interfaces/seat.interface';

@Injectable({ providedIn: 'root' })
export class BookingService {
  private readonly apiClient = inject(ApiClientService);

  createBooking(request: CreateBookingRequest): Observable<IBooking> {
    return this.apiClient.post<IBooking, CreateBookingRequest>(
      '/api/bookings',
      request,
    );
  }
}
