import { CurrencyPipe, DatePipe, Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { loadStripe, Stripe, StripeElements, StripePaymentElement } from '@stripe/stripe-js';
import { firstValueFrom } from 'rxjs';
import { apiError } from '../../../../../../../core/http/api-error';
import { IBooking } from '../../../bookings/interfaces/booking.interface';
import { BookingsService } from '../../../bookings/services/bookings.service';
import { PaymentService } from '../../services/payment.service';

type Status = 'loading' | 'ready' | 'submitting' | 'verifying' | 'pending' | 'error';

@Component({
  selector: 'app-payment-page',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './payment.page.html',
  styleUrl: './payment.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly bookings = inject(BookingsService);
  private readonly payments = inject(PaymentService);
  private readonly host = viewChild.required<ElementRef<HTMLDivElement>>('stripeHost');
  private stripe: Stripe | null = null;
  private elements: StripeElements | null = null;
  private paymentElement: StripePaymentElement | null = null;
  private destroyed = false;
  private bookingId = 0;
  private returnUrl = '';

  readonly booking = signal<IBooking | null>(null);
  readonly status = signal<Status>('loading');
  readonly message = signal<string | null>(null);
  readonly currency = signal('EGP');

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const pathBookingId = this.route.snapshot.paramMap.get('bookingId');
    this.bookingId = Number(pathBookingId ?? query.get('bookingId'));
    const returnUrl = new URL(window.location.href);
    returnUrl.search = '';
    if (!pathBookingId) returnUrl.searchParams.set('bookingId', String(this.bookingId));
    this.returnUrl = returnUrl.href;
    if (query.has('payment_intent') || query.has('payment_intent_client_secret') || query.has('redirect_status')) {
      this.location.replaceState(this.router.url.split('?')[0], returnUrl.searchParams.toString());
      void this.initialize(true);
      return;
    }
    void this.initialize();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.paymentElement?.destroy();
  }

  async initialize(returningFromStripe = false): Promise<void> {
    this.status.set('loading');
    this.message.set(null);
    if (!Number.isSafeInteger(this.bookingId) || this.bookingId <= 0) {
      this.status.set('error');
      this.message.set('Choose a booking before opening checkout.');
      return;
    }

    try {
      const booking = await firstValueFrom(this.bookings.getBookingById(this.bookingId));
      if (this.destroyed) return;
      this.booking.set(booking);
      if (booking.status === 'Confirmed') {
        this.openBooking();
        return;
      }
      if (booking.status === 'Expired' || booking.status === 'Cancelled') {
        this.status.set('error');
        this.message.set('This booking is no longer available for payment.');
        return;
      }
      if (returningFromStripe) {
        await this.checkPayment();
        return;
      }

      const intent = await firstValueFrom(this.payments.createIntent(this.bookingId));
      if (this.destroyed) return;
      this.currency.set(intent.currency.toUpperCase());
      if (intent.status === 'succeeded' || intent.status === 'processing') {
        await this.checkPayment();
        return;
      }
      if (!intent.clientSecret || intent.status === 'canceled') {
        this.status.set('error');
        this.message.set('This payment session is no longer available.');
        return;
      }

      const stripe = await loadStripe(intent.publishableKey);
      if (this.destroyed) return;
      if (!stripe) throw new Error('Stripe could not be loaded.');
      this.paymentElement?.destroy();
      this.stripe = stripe;
      this.elements = stripe.elements({ clientSecret: intent.clientSecret });
      this.paymentElement = this.elements.create('payment', { layout: 'tabs' });
      this.paymentElement.on('ready', () => this.status.set('ready'));
      this.paymentElement.on('loaderror', () => {
        this.status.set('error');
        this.message.set('The secure payment form could not be loaded. Please retry.');
      });
      this.paymentElement.mount(this.host().nativeElement);
    } catch (error) {
      this.status.set('error');
      this.message.set(apiError(error, 'Unable to prepare checkout. Please retry.').message);
    }
  }

  async submitPayment(): Promise<void> {
    if (!this.stripe || !this.elements || this.status() !== 'ready') return;
    this.status.set('submitting');
    this.message.set(null);

    try {
      const result = await this.stripe.confirmPayment({
        elements: this.elements,
        confirmParams: { return_url: this.returnUrl },
        redirect: 'if_required',
      });
      if (this.destroyed) return;
      if (result.error) {
        this.status.set('ready');
        this.message.set(result.error.message ?? 'Payment could not be completed.');
        return;
      }
      await this.checkPayment();
    } catch {
      this.status.set('pending');
      this.message.set('Check the payment status before attempting another charge.');
    }
  }

  async checkPayment(): Promise<void> {
    this.status.set('verifying');
    this.message.set(null);
    try {
      const confirmed = await firstValueFrom(this.payments.confirm(this.bookingId));
      if (this.destroyed) return;
      if (confirmed) {
        this.openBooking();
        return;
      }
      const booking = await firstValueFrom(this.bookings.getBookingById(this.bookingId));
      this.booking.set(booking);
      if (booking.status === 'Confirmed') {
        this.openBooking();
        return;
      }
      if (booking.status !== 'Pending') {
        this.status.set('error');
        this.message.set('This booking is no longer available. Check your booking for its final status.');
        return;
      }
      this.status.set('pending');
      this.message.set('Payment is not confirmed yet. Check its status or reopen the payment form.');
    } catch (error) {
      this.status.set('pending');
      this.message.set(apiError(error, 'Unable to verify payment. Check its status before retrying.').message);
    }
  }

  private openBooking(): void {
    void this.router.navigate(['/my-bookings', this.bookingId], { replaceUrl: true });
  }
}
