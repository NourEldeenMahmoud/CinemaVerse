using CinemaVerse.Data.Enums;
using CinemaVerse.Data.Models;
using CinemaVerse.Data.Repositories;
using CinemaVerse.Services.Constants;
using CinemaVerse.Services.DTOs.AdminFlow.AdminTicket.Requests;
using CinemaVerse.Services.DTOs.AdminFlow.AdminTicket.Response;
using CinemaVerse.Services.DTOs.Common;
using CinemaVerse.Services.Interfaces.Admin;
using CinemaVerse.Services.Interfaces.User;
using CinemaVerse.Services.Mappers;
using Microsoft.Extensions.Logging;

namespace CinemaVerse.Services.Implementations.Admin
{
    public class AdminTicketService : IAdminTicketService
    {
        private readonly IUnitOfWork _unitOfWork;
        private readonly ILogger<AdminTicketService> _logger;
        private readonly ITicketService _ticketService;

        public AdminTicketService(IUnitOfWork unitOfWork, ILogger<AdminTicketService> logger, ITicketService ticketService)
        {
            _unitOfWork = unitOfWork;
            _logger = logger;
            _ticketService = ticketService;
        }



        public async Task<TicketCheckResultDto> CheckTicketByQrTokenAsync(string qrToken)
        {
            try
            {

                if (string.IsNullOrWhiteSpace(qrToken))
                    throw new ArgumentException("QR token cannot be null or empty.", nameof(qrToken));

                var ticket = await _unitOfWork.Tickets.GetTicketByQrTokenAsync(qrToken);

                if (ticket == null)
                    return new TicketCheckResultDto
                    {
                        IsFound = false,
                        Message = "Ticket not found."
                    };

                var baseDto = TicketMapper.ToTicketDetailsDto(ticket);

                var result = new TicketCheckResultDto
                {
                    TicketNumber = baseDto.TicketNumber,
                    Status = baseDto.Status,
                    MovieName = baseDto.MovieName,
                    ShowStartTime = baseDto.ShowStartTime,
                    MovieDuration = baseDto.MovieDuration,
                    HallNumber = baseDto.HallNumber,
                    HallType = baseDto.HallType,
                    SeatLabel = baseDto.SeatLabel,
                    Price = baseDto.Price,
                    BranchName = baseDto.BranchName,
                    IsFound = true,
                    Message = "Ticket found."
                };


                return result;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Ticket lookup failed.");
                throw;
            }
        }

        public async Task<PagedResultDto<AdminTicketListItemDto>> GetAllTicketsAsync(AdminTicketFilterDto filter)
        {
            try
            {
                _logger.LogInformation("Getting all tickets with filter: {@Filter}", filter);

                // Validate pagination
                if (filter.Page <= 0)
                    filter.Page = 1;

                if (filter.PageSize <= 0 || filter.PageSize > PaginationConstants.MaxPageSize)
                    filter.PageSize = PaginationConstants.DefaultPageSize;

                var query = _unitOfWork.Tickets.GetQueryable();

                if (filter.Status.HasValue)
                {
                    query = query.Where(t => t.Status == filter.Status.Value);
                }

                if (filter.BookingId.HasValue)
                {
                    query = query.Where(t => t.BookingId == filter.BookingId.Value);
                }

                if (filter.ShowtimeId.HasValue)
                {
                    query = query.Where(t => t.Booking.MovieShowTimeId == filter.ShowtimeId.Value);
                }

                if (filter.UserId.HasValue)
                {
                    query = query.Where(t => t.Booking.UserId == filter.UserId.Value);
                }

                if (filter.StartDate.HasValue)
                {
                    query = query.Where(t => t.CreatedAt >= filter.StartDate.Value);
                }

                if (filter.EndDate.HasValue)
                {
                    query = query.Where(t => t.CreatedAt <= filter.EndDate.Value);
                }

                if (!string.IsNullOrWhiteSpace(filter.TicketNumber))
                {
                    query = query.Where(t => t.TicketNumber.Contains(filter.TicketNumber));
                }

                var totalCount = await _unitOfWork.Tickets.CountAsync(query);

                Func<IQueryable<Ticket>, IOrderedQueryable<Ticket>> orderByFunc = q =>
                    q.OrderByDescending(t => t.CreatedAt);

                var tickets = await _unitOfWork.Tickets.GetPagedAsync(
                    query: query,
                    orderBy: orderByFunc,
                    skip: (filter.Page - 1) * filter.PageSize,
                    take: filter.PageSize,
                    includeProperties: "Booking.User,Booking.MovieShowTime.Movie.MovieImages,Booking.MovieShowTime.Hall.Branch,Seat"
                );

                var ticketDtos = new List<AdminTicketListItemDto>();
                foreach (var ticket in tickets)
                {
                    var baseDto = TicketMapper.ToTicketDetailsDto(ticket);

                    var adminDto = new AdminTicketListItemDto
                    {
                        TicketId = baseDto.TicketId,
                        TicketNumber = baseDto.TicketNumber,
                        MovieName = baseDto.MovieName,
                        ShowStartTime = baseDto.ShowStartTime,
                        Status = baseDto.Status,
                        Price = baseDto.Price,
                        BranchName = baseDto.BranchName,
                        UserEmail = ticket.Booking?.User?.Email ?? string.Empty,
                        UserFullName = ticket.Booking?.User?.FullName ?? string.Empty,
                        BookingStatus = ticket.Booking?.Status ?? BookingStatus.Pending
                    };

                    ticketDtos.Add(adminDto);
                }

                _logger.LogInformation("Retrieved {Count} tickets out of {Total} total",
                    ticketDtos.Count, totalCount);

                return new PagedResultDto<AdminTicketListItemDto>
                {
                    Items = ticketDtos,
                    Page = filter.Page,
                    PageSize = filter.PageSize,
                    TotalCount = totalCount
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting all tickets");
                throw;
            }
        }

        public async Task<AdminTicketDetailsDto> GetTicketByIdAsync(int ticketId)
        {
            try
            {
                _logger.LogInformation("Getting ticket with ID {TicketId}", ticketId);

                if (ticketId <= 0)
                    throw new ArgumentException("Ticket ID must be a positive integer.", nameof(ticketId));

                var ticket = await _unitOfWork.Tickets.GetTicketWithDetailsAsync(ticketId);

                if (ticket == null)
                    throw new KeyNotFoundException($"Ticket with ID {ticketId} not found.");

                _logger.LogInformation("Successfully retrieved ticket {TicketId}", ticketId);
                return TicketMapper.ToAdminTicketDetailsDto(ticket);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting ticket with ID {TicketId}", ticketId);
                throw;
            }
        }

        public async Task<List<AdminTicketDetailsDto>> GetTicketsByBookingIdAsync(int bookingId)
        {
            try
            {
                _logger.LogInformation("Getting tickets for booking ID {BookingId}", bookingId);

                if (bookingId <= 0)
                    throw new ArgumentException("Booking ID must be a positive integer.", nameof(bookingId));

                var query = _unitOfWork.Tickets.GetQueryable()
                    .Where(t => t.BookingId == bookingId);

                var tickets = await _unitOfWork.Tickets.GetPagedAsync(
                    query: query,
                    orderBy: q => q.OrderBy(t => t.CreatedAt),
                    skip: 0,
                    take: int.MaxValue, // Get all tickets for this booking
                    includeProperties: "Booking.User,Booking.MovieShowTime.Movie.MovieImages,Booking.MovieShowTime.Hall.Branch,Seat"
                );

                if (tickets == null || !tickets.Any())
                    return new List<AdminTicketDetailsDto>();

                var ticketDetails = tickets.Select(TicketMapper.ToAdminTicketDetailsDto).ToList();

                _logger.LogInformation("Successfully retrieved {Count} tickets for booking ID {BookingId}",
                    ticketDetails.Count, bookingId);

                return ticketDetails;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting tickets for booking ID {BookingId}", bookingId);
                throw;
            }
        }

        public async Task<List<AdminTicketDetailsDto>> GetTicketsByShowtimeIdAsync(int showtimeId)
        {
            try
            {
                _logger.LogInformation("Getting tickets for showtime ID {ShowtimeId}", showtimeId);

                if (showtimeId <= 0)
                    throw new ArgumentException("Showtime ID must be a positive integer.", nameof(showtimeId));

                var query = _unitOfWork.Tickets.GetQueryable()
                    .Where(t => t.Booking.MovieShowTimeId == showtimeId);

                var tickets = await _unitOfWork.Tickets.GetPagedAsync(
                    query: query,
                    orderBy: q => q.OrderBy(t => t.CreatedAt),
                    skip: 0,
                    take: int.MaxValue, // Get all tickets for this showtime
                    includeProperties: "Booking.User,Booking.MovieShowTime.Movie.MovieImages,Booking.MovieShowTime.Hall.Branch,Seat"
                );

                if (tickets == null || !tickets.Any())
                    return new List<AdminTicketDetailsDto>();

                var ticketDetails = tickets.Select(TicketMapper.ToAdminTicketDetailsDto).ToList();

                _logger.LogInformation("Successfully retrieved {Count} tickets for showtime ID {ShowtimeId}",
                    ticketDetails.Count, showtimeId);

                return ticketDetails;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting tickets for showtime ID {ShowtimeId}", showtimeId);
                throw;
            }
        }

        public async Task<TicketCheckInResultDto> MarkTicketAsUsedAsync(string qrToken)
        {
            var ticket = await _unitOfWork.Tickets.GetTicketByQrTokenAsync(qrToken);
            if (ticket == null)
                return CheckInResult(TicketCheckInResult.NotFound, "Ticket not found.");
            if (ticket.Status == TicketStatus.Used)
                return CheckInResult(TicketCheckInResult.AlreadyUsed, "Ticket has already been used.");
            if (ticket.Status == TicketStatus.Cancelled || ticket.Booking.Status == BookingStatus.Cancelled)
                return CheckInResult(TicketCheckInResult.Cancelled, "Ticket is cancelled.");
            if (ticket.Booking.MovieShowTime.ShowEndTime <= DateTime.UtcNow)
                return CheckInResult(TicketCheckInResult.InvalidStatus, "This showtime has ended.");
            if (ticket.Status != TicketStatus.Active || ticket.Booking.Status != BookingStatus.Confirmed)
                return CheckInResult(TicketCheckInResult.InvalidStatus, "Ticket is not active.");

            return await _unitOfWork.Tickets.TryCheckInAsync(ticket.Id, DateTime.UtcNow)
                ? CheckInResult(TicketCheckInResult.Success, "Ticket checked in.")
                : CheckInResult(TicketCheckInResult.InvalidStatus, "Ticket status changed. Look it up again.");
        }

        private static TicketCheckInResultDto CheckInResult(TicketCheckInResult result, string message) => new()
        {
            Success = result == TicketCheckInResult.Success,
            Result = result,
            Message = message
        };

        public async Task DeleteTicketAsync(int ticketId)
        {
            try
            {
                _logger.LogInformation("Deleting ticket with ID {TicketId}", ticketId);

                if (ticketId <= 0)
                    throw new ArgumentException("Ticket ID must be a positive integer.", nameof(ticketId));

                var ticket = await _unitOfWork.Tickets.GetTicketWithDetailsAsync(ticketId);
                if (ticket == null)
                    throw new KeyNotFoundException($"Ticket with ID {ticketId} not found.");

                if (ticket.Status == Data.Enums.TicketStatus.Used)
                    throw new InvalidOperationException($"Cannot delete ticket {ticketId} because it has already been used.");

                await _unitOfWork.Tickets.DeleteAsync(ticket);
                await _unitOfWork.SaveChangesAsync();

                _logger.LogInformation("Successfully deleted ticket {TicketId}", ticketId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error deleting ticket with ID {TicketId}", ticketId);
                throw;
            }
        }

        public async Task<TicketSummaryDto> GetTicketSummaryAsync()
        {
            try
            {
                _logger.LogInformation("Getting ticket summary");
                var totalTickets = await _unitOfWork.Tickets.CountAsync();
                var activeTickets = await _unitOfWork.Tickets.CountAsync(t => t.Status == Data.Enums.TicketStatus.Active);
                var usedTickets = await _unitOfWork.Tickets.CountAsync(t => t.Status == Data.Enums.TicketStatus.Used);
                var cancelledTickets = await _unitOfWork.Tickets.CountAsync(t => t.Status == Data.Enums.TicketStatus.Cancelled);

                var allTickets = await _unitOfWork.Tickets.GetPagedAsync(
                    query: _unitOfWork.Tickets.GetQueryable(),
                    orderBy: null, skip: 0, take: int.MaxValue);
                var totalRevenue = allTickets.Sum(t => t.Price);

                return new TicketSummaryDto
                {
                    TotalTickets = totalTickets,
                    ActiveTickets = activeTickets,
                    UsedTickets = usedTickets,
                    CancelledTickets = cancelledTickets,
                    TotalRevenue = totalRevenue
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting ticket summary");
                throw;
            }
        }
    }
}