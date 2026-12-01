using System.ComponentModel.DataAnnotations;

namespace CinemaVerse.Services.DTOs.Payment.Requests
{
    public class ConfirmPaymentRequestDto
    {
        [Range(1, int.MaxValue)]
        public int BookingId { get; set; }
    }
}
