using CinemaVerse.Data.Models;
using CinemaVerse.Services.DTOs.AdminFlow.AdminShowtime.Response;
using CinemaVerse.Services.DTOs.UserFlow.Booking.Helpers;
using CinemaVerse.Services.DTOs.UserFlow.Movie.Flow;

namespace CinemaVerse.Services.Mappers
{
    public static class ShowtimeMapper
    {
        /// <summary>
        /// Maps to the simple ShowtimeDto used in BookingDetailsDto (MovieShowTimeId, StartTime, MovieTitle, PosterUrl).
        /// </summary>
        public static ShowtimeDto ToShowtimeDto(MovieShowTime movieShowTime)
        {
            return new ShowtimeDto
            {
                MovieShowTimeId = movieShowTime.Id,
                StartTime = DateTime.SpecifyKind(movieShowTime.ShowStartTime, DateTimeKind.Utc),
                MovieTitle = movieShowTime.Movie?.MovieName ?? string.Empty,
                PosterUrl = movieShowTime.Movie?.MoviePoster ?? string.Empty
            };
        }

        /// <summary>
        /// Maps to the full MovieShowTimeDto used in MovieDetailsDto.
        /// </summary>
        public static MovieShowTimeDto ToMovieShowTimeDto(MovieShowTime movieShowTime)
        {
            return new MovieShowTimeDto
            {
                MovieShowTimeId = movieShowTime.Id,
                ShowStartTime = DateTime.SpecifyKind(movieShowTime.ShowStartTime, DateTimeKind.Utc),
                HallId = movieShowTime.HallId,
                HallNumber = movieShowTime.Hall?.HallNumber ?? string.Empty,
                HallType = movieShowTime.Hall?.HallType ?? default,
                BranchId = movieShowTime.Hall?.BranchId ?? 0,
                BranchName = movieShowTime.Hall?.Branch?.BranchName ?? string.Empty,
                BranchLocation = movieShowTime.Hall?.Branch?.BranchLocation ?? string.Empty,
                TicketPrice = movieShowTime.Price
            };
        }

        public static ShowtimeDetailsDto ToShowtimeDetailsDto(MovieShowTime movieShowTime)
        {
            var totalSeats = movieShowTime.Hall?.Capacity ?? 0;
            var bookedSeats = movieShowTime.Bookings?
                .Where(b => b.Status == Data.Enums.BookingStatus.Confirmed || b.Status == Data.Enums.BookingStatus.Pending)
                .SelectMany(b => b.BookingSeats ?? Enumerable.Empty<BookingSeat>())
                .Count() ?? 0;

            return new ShowtimeDetailsDto
            {
                Id = movieShowTime.Id,
                MovieId = movieShowTime.MovieId,
                MovieName = movieShowTime.Movie?.MovieName ?? string.Empty,
                HallId = movieShowTime.HallId,
                HallNumber = movieShowTime.Hall?.HallNumber ?? string.Empty,
                BranchId = movieShowTime.Hall?.BranchId ?? 0,
                BranchName = movieShowTime.Hall?.Branch?.BranchName ?? string.Empty,
                ShowStartTime = DateTime.SpecifyKind(movieShowTime.ShowStartTime, DateTimeKind.Utc),
                ShowEndTime = DateTime.SpecifyKind(movieShowTime.ShowEndTime, DateTimeKind.Utc),
                Price = movieShowTime.Price,
                CreatedAt = movieShowTime.CreatedAt,
                TotalBookings = movieShowTime.Bookings?.Count ?? 0,
                TotalTickets = movieShowTime.Bookings?.SelectMany(b => b.Tickets ?? Enumerable.Empty<Ticket>()).Count() ?? 0,
                TotalSeats = totalSeats,
                AvailableSeats = Math.Max(0, totalSeats - bookedSeats)
            };
        }
    }
}
