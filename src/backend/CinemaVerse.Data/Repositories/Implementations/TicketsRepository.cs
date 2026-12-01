using CinemaVerse.Data.Data;
using CinemaVerse.Data.Enums;
using CinemaVerse.Data.Models;
using CinemaVerse.Data.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;


namespace CinemaVerse.Data.Repositories.Implementations
{
    public class TicketsRepository : Repository<Ticket>, ITicketsRepository
    {

        public TicketsRepository(AppDbContext context, ILogger<Ticket> logger)
            : base(context, logger)
        {}
        public async Task<List<int>> GetIssuedSeatIdsAsync(int bookingId)
        {
            try
            {
                _logger.LogInformation("Getting issued seat IDs for booking {BookingId}", bookingId);
                if (bookingId<=0)
                {
                    _logger.LogWarning("Invalid Booking ID: {BookingId}", bookingId);
                    throw new ArgumentException("Invalid Booking ID.");
                }
                var IssuedSeat = await _dbSet
                .Where(t => t.BookingId == bookingId)
                .Select(t => t.SeatId)
                .ToListAsync();

                return IssuedSeat;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex,"Error getting issued seat IDs for booking {BookingId}", bookingId);
                throw;
            }
            
        }
        public async Task<Ticket?> GetTicketWithDetailsAsync(int TicketId)
        {
            try
            {
                if (TicketId <= 0)
                {
                    _logger.LogWarning("Invalid Ticket ID: {TicketId}", TicketId);
                    throw new ArgumentException("Invalid Ticket ID.");
                }
                _logger.LogInformation("Getting ticket {TicketId} with details", TicketId);
                var Result = await _dbSet
                    .AsNoTracking()
                    .Include(t => t.Seat)
                        .ThenInclude(s => s.Hall)
                            .ThenInclude(h => h.Branch)
                    .Include(t => t.Booking)
                        .ThenInclude(b => b.User)
                    .Include(t => t.Booking)
                        .ThenInclude(b => b.MovieShowTime)
                            .ThenInclude(ms => ms.Movie)
                                .ThenInclude(m => m.MovieImages)
                    .FirstOrDefaultAsync(t => t.Id == TicketId);

                if (Result == null)
                {
                    _logger.LogWarning("Ticket with ticket Id {TicketId} not found", TicketId);
                }
                else
                {
                    _logger.LogInformation("Ticket with ticket Id {TicketId} retrieved successfully", TicketId);
                }
                return Result;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting ticket by ticket Id {TicketId}", TicketId);
                throw;
            }
        }

        public async Task<IEnumerable<Ticket>> GetUserTicketsAsync(int userId)
        {
            try
            {
                _logger.LogInformation("Getting user tickets for user {UserId}", userId);
                var Result = await _dbSet
                    .AsNoTracking()
                    .Where(t => t.Booking.UserId == userId)
                    .Include(t => t.Booking)
                        .ThenInclude(b => b.MovieShowTime)
                        .ThenInclude(ms => ms.Movie)
                    .Include(t => t.Seat)
                    .OrderByDescending(t => t.Booking.CreatedAt)
                    .ToListAsync();

                _logger.LogDebug("Retrieved {Count} tickets for user {UserId}", Result.Count, userId);
                return Result;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting user tickets for user {UserId}", userId);
                throw;
            }
        }

        public Task<Ticket?> GetTicketByQrTokenAsync(string qrToken) =>
            _dbSet.AsNoTracking()
                .Include(ticket => ticket.Seat)
                .Include(ticket => ticket.Booking.MovieShowTime.Movie)
                .Include(ticket => ticket.Booking.MovieShowTime.Hall.Branch)
                .SingleOrDefaultAsync(ticket => EF.Functions.Collate(ticket.QrToken, "Latin1_General_100_BIN2") == qrToken);

        public async Task<bool> TryCheckInAsync(int ticketId, DateTime now) =>
            await _dbSet.Where(ticket => ticket.Id == ticketId && ticket.Status == TicketStatus.Active
                    && ticket.Booking.Status == BookingStatus.Confirmed && ticket.Booking.MovieShowTime.ShowEndTime > now)
                .ExecuteUpdateAsync(update => update.SetProperty(ticket => ticket.Status, TicketStatus.Used)) == 1;

    }
}
