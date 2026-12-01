import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, finalize, of, switchMap, tap } from 'rxjs';
import { apiError } from '../../../../../core/http/api-error';
import { Seat } from '../../../../user/user-mangment/feature/movie-booking/interfaces/seat.interface';
import { SeatSelectionService } from '../../../../user/user-mangment/feature/movie-booking/services/seat-selection.service';
import { BookingCreateService } from '../services/booking-create.service';

@Injectable()
export class BookingCreateFacade {
  private readonly service = inject(BookingCreateService);
  private readonly seats = inject(SeatSelectionService);
  readonly customerEmail = signal('');
  readonly selectedShowtimeId = signal<number | null>(null);
  readonly selectedSeats = signal<Seat[]>([]);
  readonly error = signal<string | null>(null);
  readonly loadingSeats = signal(false);
  readonly isSubmitting = signal(false);
  readonly showtimes = toSignal(this.service.getShowtimes().pipe(
    catchError(error => {
      this.error.set(apiError(error, 'Unable to load showtimes.').message);
      return of([]);
    }),
  ), { initialValue: [] });
  readonly selectedShowtime = computed(() => this.showtimes().find(item => item.id === this.selectedShowtimeId()));
  readonly seatOptions = toSignal(toObservable(this.selectedShowtimeId).pipe(
    tap(() => { this.error.set(null); this.selectedSeats.set([]); }),
    switchMap(id => {
      if (!id) return of(undefined);
      this.loadingSeats.set(true);
      return this.seats.getHallSeats(id).pipe(
        catchError(error => {
          this.error.set(apiError(error, 'Unable to load the seat layout.').message);
          return of(undefined);
        }),
        finalize(() => this.loadingSeats.set(false)),
      );
    }),
  ));
  readonly selectedSeatSet = computed(() => new Set(this.selectedSeats().map(item => item.seatId)));
  readonly summary = computed(() => {
    const showtime = this.selectedShowtime();
    const seats = this.selectedSeats();
    const format = (amount: number) => new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' }).format(amount);
    return {
      customerEmail: this.customerEmail().trim() || '—',
      showtimeTitle: showtime?.movieTitle ?? 'Select a showtime',
      showtimeMeta: showtime ? new Date(showtime.startsAt).toLocaleString() : '—',
      location: showtime ? [showtime.branchName, showtime.hallName].filter(Boolean).join(' · ') : '—',
      seats: seats.map(item => item.seatLabel).join(', ') || '—',
      pricePerSeat: format(showtime?.price ?? 0),
      totalPrice: format((showtime?.price ?? 0) * seats.length),
    };
  });
  private readonly submitLifetime = takeUntilDestroyed();

  toggleSeat(seat: Seat): void {
    if (this.loadingSeats() || this.isSubmitting()) return;
    this.selectedSeats.update(current => current.some(item => item.seatId === seat.seatId)
      ? current.filter(item => item.seatId !== seat.seatId)
      : [...current, seat]);
  }

  submit(onCreated: () => void): void {
    const customerEmail = this.customerEmail().trim();
    const movieShowTimeId = this.selectedShowtimeId();
    const seatIds = this.selectedSeats().map(seat => seat.seatId);
    if (this.isSubmitting() || !movieShowTimeId || this.loadingSeats()) return;
    if (!seatIds.length) {
      this.error.set('Select at least one seat.');
      return;
    }
    this.error.set(null);
    this.isSubmitting.set(true);
    this.service.createBooking({ customerEmail, movieShowTimeId, seatIds }).pipe(
      this.submitLifetime,
      finalize(() => this.isSubmitting.set(false)),
    ).subscribe({
      next: onCreated,
      error: error => this.error.set(apiError(error, error instanceof Error ? error.message : 'Unable to create this booking.').message),
    });
  }
}
