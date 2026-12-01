namespace CinemaVerse.Services.DTOs.Payment.Response
{
    public class CreatePaymentIntentResponseDto
    {
        public string PaymentIntentId { get; set; } = string.Empty;
        public string? ClientSecret { get; set; }
        public string PublishableKey { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public string Currency { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty;
    }
}
