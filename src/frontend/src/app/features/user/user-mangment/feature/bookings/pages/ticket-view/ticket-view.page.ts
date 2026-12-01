// TicketViewPage — displays a single ticket with QR code, ticket info, download, and print actions
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { apiAssetUrl } from '../../../../../../../core/config/api.config';
import { toDataURL } from 'qrcode';
import { AuthStateService } from '../../../../../../../core/auth/services/auth-state.service';
import { TicketQrComponent } from '../../components/ticket-qr/ticket-qr.component';
import { TicketSkeletonComponent } from '../../components/ticket-skeleton/ticket-skeleton.component';
import { BookingsStore } from '../../state/bookings.store';

@Component({
  selector: 'app-ticket-view-page',
  standalone: true,
  imports: [TicketQrComponent, TicketSkeletonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ticket-view.page.html',
  styleUrl: './ticket-view.page.scss',
})
export class TicketViewPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authState = inject(AuthStateService);
  private readonly store = inject(BookingsStore);

  readonly ticket = this.store.selectedTicket;
  readonly loading = this.store.loading;

  readonly bookingId = signal<number | null>(null);

  readonly showNotFound = computed(() => !this.loading() && this.ticket() === null);

  readonly ticketPosterUrl = computed(() => {
    const ticket = this.ticket();
    if (!ticket) {
      return '';
    }

    return apiAssetUrl(ticket.moviePoster);
  });

  readonly showDate = computed(() => {
    const showStartTime = this.ticket()?.showStartTime;
    if (!showStartTime) {
      return '—';
    }

    return new Date(showStartTime).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  });

  readonly showTime = computed(() => {
    const showStartTime = this.ticket()?.showStartTime;
    if (!showStartTime) {
      return '—';
    }

    return new Date(showStartTime).toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    });
  });

  readonly durationText = computed(() => {
    const movieDuration = this.ticket()?.movieDuration;
    if (!movieDuration) {
      return '—';
    }

    return `${movieDuration.hours}h ${movieDuration.minutes}m`;
  });

  ngOnInit(): void {
    const bookingId = Number(this.route.snapshot.paramMap.get('bookingId'));
    const ticketId = Number(this.route.snapshot.paramMap.get('ticketId'));
    const userId = Number(this.authState.currentUserValue?.id);

    this.bookingId.set(!Number.isNaN(bookingId) && bookingId > 0 ? bookingId : null);

    if (!userId || Number.isNaN(ticketId) || ticketId <= 0) {
      this.store.clearSelection();
      return;
    }

    this.store.clearSelection();
    this.store.loadTicket(ticketId);
  }

  onBackToBooking(): void {
    const bookingId = this.bookingId();
    if (!bookingId) {
      this.router.navigate(['/my-bookings']);
      return;
    }

    this.router.navigate(['/my-bookings', bookingId]);
  }

  onPrintTicket(): void {
    window.print();
  }

  async onDownloadTicket(): Promise<void> {
    const ticket = this.ticket();
    if (!ticket) return;

    const printable = document.implementation.createHTMLDocument(`Ticket ${ticket.ticketNumber}`);
    const heading = printable.createElement('h1');
    heading.textContent = ticket.movieName;
    printable.body.append(heading);
    const fields = {
      'Ticket #': ticket.ticketNumber,
      'Booking ID': String(this.bookingId() ?? '—'),
      Branch: ticket.branchName,
      Hall: `${ticket.hallNumber} (${ticket.hallType})`,
      Date: this.showDate(),
      Time: this.showTime(),
      Seat: ticket.seatLabel,
      Duration: this.durationText(),
      Status: ticket.status,
    };
    for (const [label, value] of Object.entries(fields)) {
      const row = printable.createElement('p');
      row.textContent = `${label}: ${value}`;
      printable.body.append(row);
    }

    const image = printable.createElement('img');
    image.alt = 'Ticket QR code';
    image.src = await toDataURL(ticket.qrToken, { width: 220, margin: 2 });
    printable.body.append(image);
    const file = new Blob(['<!doctype html>', printable.documentElement.outerHTML], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ticket-${ticket.ticketNumber}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}
