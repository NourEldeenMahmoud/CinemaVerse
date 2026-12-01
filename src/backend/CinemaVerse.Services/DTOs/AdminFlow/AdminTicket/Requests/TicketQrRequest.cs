using System.ComponentModel.DataAnnotations;

namespace CinemaVerse.Services.DTOs.AdminFlow.AdminTicket.Requests;

public sealed class TicketQrRequest
{
    [Required, StringLength(128)]
    public string? QrToken { get; set; }
}
