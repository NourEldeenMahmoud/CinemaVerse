import { Injectable, inject } from '@angular/core';
import { map, Observable, switchMap, throwError } from 'rxjs';
import { ApiClientService } from '../../../../../core/http/api-client.service';
import { AdminBookingDto, AdminPagedResponse, AdminShowtimeDto, AdminUserDto } from '../../../admin-api.models';
import type { BookingShowtimeOption, CreateBookingPayload } from '../models/booking-create.model';

@Injectable({ providedIn: 'root' })
export class BookingCreateService {
  private readonly api = inject(ApiClientService);

  getShowtimes(): Observable<BookingShowtimeOption[]> {
    const dateFrom = new Date().toISOString();
    return this.api.getAllPages<AdminShowtimeDto>(
      '/api/admin/showtimes', { dateFrom, sortBy: 'ShowStartTime', sortOrder: 'asc' },
    ).pipe(
      map(items => items.flatMap(item => item.id && item.showStartTime ? [{
        id: item.id,
        movieTitle: item.movieName ?? '',
        branchName: item.branchName ?? '',
        hallName: item.hallNumber ? `Hall ${item.hallNumber}` : '',
        startsAt: item.showStartTime,
        price: item.price ?? 0,
      }] : [])),
    );
  }

  createBooking({ customerEmail, movieShowTimeId, seatIds }: CreateBookingPayload): Observable<AdminBookingDto> {
    return this.api.get<AdminPagedResponse<AdminUserDto>>('/api/admin/users', {
      email: customerEmail,
      isActive: true,
      page: 1,
      pageSize: 1,
    }).pipe(switchMap(response => {
      const userId = response.items?.[0]?.userId;
      if (!userId) return throwError(() => new Error('No active customer has that email address.'));
      return this.api.post<AdminBookingDto, { userId: number; movieShowTimeId: number; seatIds: number[] }>(
        '/api/admin/bookings', { userId, movieShowTimeId, seatIds },
      );
    }));
  }
}
