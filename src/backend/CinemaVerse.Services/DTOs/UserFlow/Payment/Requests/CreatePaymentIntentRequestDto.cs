using System.ComponentModel.DataAnnotations;

namespace CinemaVerse.Services.DTOs.UserFlow.Payment.Requests
{
    public class CreatePaymentIntentRequestDto
    {
        [Range(1, int.MaxValue)]
        public int BookingId { get; set; }
    }
}
