import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ApiClientService } from './api-client.service';
import { BookingService } from '../../features/user/user-mangment/feature/movie-booking/services/booking.service';
import { BookingsService as OwnBookingsService } from '../../features/user/user-mangment/feature/bookings/services/bookings.service';
import { PaymentService } from '../../features/user/user-mangment/feature/movie-booking/services/payment.service';
import { BookingsService as AdminBookingsService } from '../../features/admin/features/bookings/services/bookings.service';
import { BookingCreateService } from '../../features/admin/features/bookings/services/booking-create.service';
import { MoviePayloadMapper } from '../../features/admin/features/movies/services/movie-payload-mapper.service';
import { TicketsApiService } from '../../features/admin/features/tickets/services/tickets-api.service';

describe('CinemaVerse HTTP contracts', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates and opens a booking using the authenticated user on the server', () => {
    TestBed.inject(BookingService).createBooking({ movieShowTimeId: 7, seatIds: [18] }).subscribe();
    const create = http.expectOne({ method: 'POST', url: '/api/bookings' });
    expect(create.request.body).toEqual({ movieShowTimeId: 7, seatIds: [18] });
    create.flush({ bookingId: 93 }, { status: 201, statusText: 'Created' });

    const bookings = TestBed.inject(OwnBookingsService);
    bookings.getBookingById(93).subscribe();
    http.expectOne({ method: 'GET', url: '/api/bookings/93' }).flush({ bookingId: 93 });
    bookings.cancelBooking(93).subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/bookings/93' }).flush(true);
  });

  it('lets the server determine the payment amount and reads a boolean confirmation', () => {
    const payments = TestBed.inject(PaymentService);
    payments.createIntent(93).subscribe();
    const intent = http.expectOne({ method: 'POST', url: '/api/payments/intent' });
    expect(intent.request.body).toEqual({ bookingId: 93 });
    intent.flush({ amount: 136.8, currency: 'egp' });

    let confirmed;
    payments.confirm(93).subscribe(result => { confirmed = result; });
    const confirm = http.expectOne({ method: 'POST', url: '/api/payments/confirm' });
    expect(confirm.request.body).toEqual({ bookingId: 93 });
    confirm.flush(true);
    expect(confirmed).toBe(true);
  });

  it('sends PATCH and uses the backend enum for an expired booking', () => {
    TestBed.inject(AdminBookingsService).updateBookingStatus('BKG-93', { status: 'EXPIRED' }).subscribe();
    const request = http.expectOne({ method: 'PATCH', url: '/api/admin/bookings/93/status' });
    expect(request.request.body).toEqual({ status: 'Expired' });
    request.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('resolves the customer by email and submits the selected seat IDs', () => {
    TestBed.inject(BookingCreateService).createBooking({
      customerEmail: 'customer@example.invalid', movieShowTimeId: 7, seatIds: [18],
    }).subscribe();
    const lookup = http.expectOne(request => request.method === 'GET' && request.url === '/api/admin/users');
    expect(lookup.request.params.get('email')).toBe('customer@example.invalid');
    lookup.flush({ items: [{ userId: 42 }] });

    const create = http.expectOne({ method: 'POST', url: '/api/admin/bookings' });
    expect(create.request.body).toEqual({ userId: 42, movieShowTimeId: 7, seatIds: [18] });
    create.flush({ bookingId: 93 }, { status: 201, statusText: 'Created' });
  });

  it('keeps case-sensitive QR values in the request body', () => {
    TestBed.inject(TicketsApiService).checkIn('aBcD+eFgH/==').subscribe();
    const request = http.expectOne({ method: 'POST', url: '/api/admin/tickets/check-in' });
    expect(request.request.body).toEqual({ qrToken: 'aBcD+eFgH/==' });
    request.flush({ success: true, result: 'Success' });
  });

  it('serializes the actual movie status and keeps the uploaded asset URL portable', () => {
    const mapper = TestBed.inject(MoviePayloadMapper);
    const payload = mapper.toApiPayload({
      id: 'MOV-8', title: 'Integration', genres: ['Drama'], genreIds: [1], ageRating: 'PG',
      duration: 90, language: 'English', status: 'ACTIVE', releaseDate: '2026-08-01',
      internalRating: 10, trailerUrl: '', posterUrl: '/uploads/poster.png',
      description: 'A movie description.', cast: ['An actor'], castMembers: [], imageUrls: ['/uploads/poster.png'],
    });
    expect(payload.status).toBe('Active');
    expect(payload.movieDuration).toBe('01:30:00');
    expect(payload.moviePoster).toBe('/uploads/poster.png');
    expect(payload.trailerUrl).toBeNull();
  });

  it('omits blank query values and keeps zero and false', () => {
    TestBed.inject(ApiClientService).get('/api/example', { search: '', date: null, page: 0, active: false }).subscribe();
    const request = http.expectOne(item => item.url === '/api/example');
    expect(request.request.params.keys()).toEqual(['page', 'active']);
    expect(request.request.params.get('page')).toBe('0');
    expect(request.request.params.get('active')).toBe('false');
    request.flush({});
  });
});
