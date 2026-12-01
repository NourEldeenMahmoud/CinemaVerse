import { Injectable, inject } from '@angular/core';
import { ApiClientService } from '../../../../../../core/http/api-client.service';
import { PaymentIntentResponse } from '../interfaces/payment.interface';

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly apiClient = inject(ApiClientService);

  createIntent(bookingId: number) {
    return this.apiClient.post<PaymentIntentResponse, { bookingId: number }>('/api/payments/intent', { bookingId });
  }

  confirm(bookingId: number) {
    return this.apiClient.post<boolean, { bookingId: number }>('/api/payments/confirm', { bookingId });
  }
}
