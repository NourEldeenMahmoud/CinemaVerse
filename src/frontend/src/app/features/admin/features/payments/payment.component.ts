import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { PaymentsService } from './services/payments.service';
import { KpiCardComponent } from '../../features/dashboard/components/kpi-card/kpi-card.component';

type PaymentStatus = 'COMPLETED' | 'PENDING' | 'FAILED' | 'CANCELLED';

interface PaymentRow {
  sourceId?: number;
  id: string;
  paymentId: string;
  bookingId: string;
  transactionDate: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
}

interface PaymentViewModel extends PaymentRow {
  amountLabel: string;
  statusLabel: string;
  statusClass: string;
}

const STATUS_META: Record<PaymentStatus, { label: string; className: string }> = {
  COMPLETED: { label: 'Completed', className: 'payment-status-badge--completed' },
  PENDING: { label: 'Pending', className: 'payment-status-badge--pending' },
  FAILED: { label: 'Failed', className: 'payment-status-badge--failed' },
  CANCELLED: { label: 'Cancelled', className: 'payment-status-badge--cancelled' },
};

@Component({
  selector: 'app-payment',
  standalone: true,
  imports: [CommonModule, PaginationComponent, KpiCardComponent],
  templateUrl: './payment.component.html',
  styleUrl: './payment.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentComponent {
  private readonly paymentsService = inject(PaymentsService);

  readonly searchTerm = signal('');
  readonly currentPage = signal(1);
  readonly pageSize = signal(10);
  readonly selectedPayment = signal<PaymentViewModel | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);

  private readonly payments = signal<PaymentRow[]>([]);


  readonly filteredPayments = computed(() => {
    const search = this.searchTerm().trim().toLowerCase();
    const items = this.payments();

    if (!search) {
      return items;
    }

    return items.filter((payment) => {
      const target =
        `${payment.paymentId} ${payment.bookingId} ${payment.transactionDate} ${payment.status}`.toLowerCase();
      return target.includes(search);
    });
  });

  readonly paymentRows = computed<PaymentViewModel[]>(() =>
    this.filteredPayments().map((payment) => this.toViewModel(payment)),
  );

  readonly pagedPayments = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.paymentRows().slice(start, start + this.pageSize());
  });

  constructor() {
    this.loadPaymentsFromApi();
  }

  readonly stats = computed(() => {
    const payments = this.filteredPayments();
    const completed = payments.filter((payment) => payment.status === 'COMPLETED');
    const pending = payments.filter((payment) => payment.status === 'PENDING');
    const revenue = new Map<string, number>();
    for (const payment of completed)
      revenue.set(payment.currency, (revenue.get(payment.currency) ?? 0) + payment.amount);

    return {
      total: payments.length,
      completed: completed.length,
      pending: pending.length,
      revenue: [...revenue].map(([currency, amount]) => this.formatMoney(amount, currency)).join(' · ') || this.formatMoney(0, 'EGP'),
    };
  });

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchTerm.set(target?.value ?? '');
    this.currentPage.set(1);
  }

  onPageChange(page: number): void {
    this.currentPage.set(page);
  }

  onPageSizeChange(pageSize: number): void {
    this.pageSize.set(pageSize);
    this.currentPage.set(1);
  }

  openDetails(payment: PaymentViewModel): void {
    this.selectedPayment.set(payment);
  }

  closeDetails(): void {
    this.selectedPayment.set(null);
  }

  trackByPaymentId(_: number, payment: PaymentViewModel): string {
    return payment.id;
  }

  private loadPaymentsFromApi(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.paymentsService.getAllPayments().subscribe({
      next: (response) => {
        const items = response.map(
          (item, index) => {
            const status = (item.status ?? 'Pending').toUpperCase() as PaymentStatus;

            return {
              sourceId: item.paymentId,
              id: item.paymentId ? `pay-${item.paymentId}` : `pay-api-${index + 1}`,
              paymentId: item.paymentId ? `PMT-${item.paymentId}` : `PMT-${44000 + index + 1}`,
              bookingId: item.bookingId ? `BKG-${item.bookingId}` : 'BKG-—',
              transactionDate: item.transactionDate
                ? new Date(item.transactionDate).toISOString().slice(0, 16).replace('T', ' ')
                : '—',
              amount: item.amount ?? 0,
              currency: item.currency?.toUpperCase() || 'EGP',
              status: this.normalizeStatus(status),
            };
          },
        );

        this.payments.set(items);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set('Failed to load payments from API.');
        console.error('Load payments API failed', err);
      },
    });
  }

  private normalizeStatus(status: string): PaymentStatus {
    if (status === 'COMPLETED') return 'COMPLETED';
    if (status === 'FAILED') return 'FAILED';
    if (status === 'CANCELLED') return 'CANCELLED';
    return 'PENDING';
  }

  private formatMoney(amount: number, currency: string): string {
    return new Intl.NumberFormat('en-EG', { style: 'currency', currency }).format(amount);
  }

  private toViewModel(payment: PaymentRow): PaymentViewModel {
    const status = STATUS_META[payment.status];

    return {
      ...payment,
      amountLabel: this.formatMoney(payment.amount, payment.currency),
      statusLabel: status.label,
      statusClass: status.className,
    };
  }
}
