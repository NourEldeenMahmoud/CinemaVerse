export interface PaymentIntentResponse {
  paymentIntentId: string;
  clientSecret: string | null;
  publishableKey: string;
  amount: number;
  currency: string;
  status: string;
}
