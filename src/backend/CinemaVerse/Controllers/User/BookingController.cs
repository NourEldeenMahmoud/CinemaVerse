using CinemaVerse.Extensions;
using CinemaVerse.Services.DTOs.AdminFlow.AdminBooking.Requests;
using CinemaVerse.Services.DTOs.Common;
using CinemaVerse.Services.Interfaces.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CinemaVerse.API.Controllers.User
{
    [Authorize]

    [Route("api/bookings")]
    [ApiController]
    public class BookingController : ControllerBase
    {
        private readonly ILogger<BookingController> _logger;
        private readonly IBookingService _bookingService;

        public BookingController(IBookingService bookingService, ILogger<BookingController> logger)
        {
            _bookingService = bookingService;
            _logger = logger;
        }

        [HttpPost]
        public async Task<IActionResult> CreateBooking([FromBody] BookingSeatsRequestDto request)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });

            var createBookingDto = new CreateBookingRequestDto
            {
                UserId = currentUserId.Value,
                MovieShowTimeId = request.MovieShowTimeId,
                SeatIds = request.SeatIds
            };
            _logger.LogInformation("User: Creating booking for UserId {UserId}, MovieShowTimeId {MovieShowTimeId}, SeatCount {SeatCount}", createBookingDto.UserId, createBookingDto.MovieShowTimeId, createBookingDto.SeatIds?.Count ?? 0);
            var result = await _bookingService.CreateBookingAsync(createBookingDto);
            _logger.LogInformation("User: Successfully created booking {BookingId} for UserId: {UserId}",
                result.BookingId, createBookingDto.UserId);
            return CreatedAtAction(
                nameof(GetUserBookingById),
                new { bookingId = result.BookingId },
                result);
        }

        [HttpGet]
        [HttpGet("user/{userId:int}")]
        [ProducesResponseType(typeof(PagedResultDto<BookingDetailsDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> GetUserBookings([FromRoute] int? userId, [FromQuery] AdminBookingFilterDto? filter = null)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            if (userId.HasValue && userId != currentUserId)
                return Forbid();

            var result = await _bookingService.GetUserBookingsAsync(currentUserId.Value, filter ?? new AdminBookingFilterDto());
            return Ok(result);
        }

        [HttpGet("{bookingId:int}")]
        [ProducesResponseType(typeof(BookingDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> GetUserBookingById([FromRoute] int bookingId)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            var result = await _bookingService.GetUserBookingByIdAsync(currentUserId.Value, bookingId);
            return Ok(result);
        }

        [HttpDelete("{bookingId:int}")]
        [ProducesResponseType(typeof(bool), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> CancelUserBooking([FromRoute] int bookingId)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            var result = await _bookingService.CancelUserBookingAsync(currentUserId.Value, bookingId);
            return Ok(result);
        }
    }
}
