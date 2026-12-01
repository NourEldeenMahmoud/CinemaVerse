namespace CinemaVerse.Services.DTOs.Common;

public record AdminBookingSummaryDto(int TotalBookings, int ConfirmedBookings, int PendingBookings, decimal TotalRevenue);
