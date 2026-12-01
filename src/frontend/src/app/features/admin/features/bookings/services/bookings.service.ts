import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../../../../../core/http/api-client.service';
import { AdminBookingDto, AdminPagedResponse } from '../../../admin-api.models';
import type { Booking, BookingsQuery, BookingsStats, UpdateBookingStatusPayload } from '../models/booking.model';

export interface BookingsApiResponse {
  items?: Booking[];
  data?: Booking[];
  results?: Booking[];
  total?: number;
  count?: number;
  totalCount?: number;
  stats?: {
    totalBookings?: number;
    confirmedBookings?: number;
    pendingBookings?: number;
    totalRevenue?: number;
  };
}

@Injectable({ providedIn: 'root' })
export class BookingsService {
  private readonly api = inject(ApiClientService);

  getBookings(query: BookingsQuery): Observable<BookingsApiResponse> {
    return this.api
      .get<AdminPagedResponse<AdminBookingDto>>('/api/admin/bookings', this.toParams(query))
      .pipe(
        map((response) => {
          const items = (response.items ?? []).map((item) =>
            this.mapBooking(item),
          );
          return {
            items,
            total: response.totalCount ?? items.length,
            count: response.totalCount ?? items.length,
          } satisfies BookingsApiResponse;
        }),
      );
  }

  updateBookingStatus(id: string, payload: UpdateBookingStatusPayload): Observable<void> {
    return this.api.patch<void, { status: string }>(
      `/api/admin/bookings/${id.replace(/^BKG-/, '')}/status`,
      { status: this.toApiStatus(payload.status) },
    );
  }

  getSummary(): Observable<BookingsStats> {
    return this.api.get<BookingsStats>('/api/admin/bookings/summary');
  }

  exportBookings(query: BookingsQuery): Observable<Blob> {
    const { Page, PageSize, ...filters } = this.toParams(query);
    return this.api.download('/api/admin/bookings/export', filters);
  }

  private toParams(query: BookingsQuery): Record<string, string | number | boolean> {
    return {
      SearchTerm: query.search,
      Status: query.status === 'ALL' ? '' : this.toApiStatus(query.status),
      CreatedFrom: query.dateFrom ? `${query.dateFrom}T00:00:00` : '',
      CreatedTo: query.dateTo ? `${query.dateTo}T23:59:59` : '',
      MinAmount: query.amountMin ?? '',
      MaxAmount: query.amountMax ?? '',
      Page: query.page,
      PageSize: query.pageSize,
    };
  }

  private mapBooking(dto: AdminBookingDto): Booking {
    if (!dto.bookingId) throw new Error('Booking response is missing its ID.');
    const created = dto.createdAt ? new Date(dto.createdAt) : new Date();
    const start = dto.showtime?.startTime ? new Date(dto.showtime.startTime) : null;

    const date =
      start && !Number.isNaN(start.getTime())
        ? start.toISOString().slice(0, 10)
        : created.toISOString().slice(0, 10);
    const time =
      start && !Number.isNaN(start.getTime())
        ? start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
        : created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

    const status = this.fromApiStatus(dto.status);

    return {
      id: `BKG-${dto.bookingId}`,
      customerName: dto.customerName ?? 'Unknown customer',
      customerEmail: dto.customerEmail ?? '—',
      movieTitle: dto.showtime?.movieTitle ?? 'Unknown movie',
      date,
      time,
      seats: (dto.bookedSeats ?? []).map((seat) => seat.seatLabel ?? '').filter(Boolean),
      amount: dto.totalAmount ?? 0,
      status,
      createdAt: created.toISOString().slice(0, 10),
    };
  }

  private fromApiStatus(status?: string): Booking['status'] {
    const normalized = (status ?? '').toLowerCase();
    if (normalized === 'confirmed') {
      return 'CONFIRMED';
    }
    if (normalized === 'cancelled' || normalized === 'canceled') {
      return 'CANCELLED';
    }
    if (normalized === 'expired') {
      return 'EXPIRED';
    }
    return 'PENDING';
  }

  private toApiStatus(status: string): string {
    const normalized = status.toUpperCase();
    if (normalized === 'CONFIRMED') {
      return 'Confirmed';
    }
    if (normalized === 'CANCELLED') {
      return 'Cancelled';
    }
    if (normalized === 'EXPIRED') {
      return 'Expired';
    }
    return 'Pending';
  }
}
