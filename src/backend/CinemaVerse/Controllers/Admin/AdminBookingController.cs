using CinemaVerse.Extensions;
using CinemaVerse.Services.DTOs.AdminFlow.AdminBooking.Requests;
using CinemaVerse.Services.DTOs.Common;
using CinemaVerse.Services.Interfaces.Admin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CinemaVerse.API.Controllers.Admin
{
    [Authorize(Roles = "Admin")]
    [Route("api/admin/bookings")]
    [ApiController]
    public class AdminBookingController : ControllerBase
    {
        private readonly ILogger<AdminBookingController> _logger;
        private readonly IAdminBookingService _adminBookingService;

        public AdminBookingController(IAdminBookingService adminBookingService, ILogger<AdminBookingController> logger)
        {
            _adminBookingService = adminBookingService;
            _logger = logger;
        }

        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<BookingDetailsDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> GetAllBookings([FromQuery] AdminBookingFilterDto filter)
        {
            if (filter == null)
                filter = new AdminBookingFilterDto();
            _logger.LogInformation("Admin: Getting all Bookings, Page {Page}, PageSize {PageSize}", filter.Page, filter.PageSize);
            var result = await _adminBookingService.GetAllBookingsAsync(filter);
            return Ok(result);
        }

        [HttpGet("{id}")]
        [ProducesResponseType(typeof(BookingDetailsDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> GetBookingById([FromRoute] int id)
        {
            _logger.LogInformation("Admin: Getting Booking by ID: {BookingId}", id);
            var result = await _adminBookingService.GetBookingByIdAsync(id);
            return Ok(result);
        }

        [HttpPost]
        [ProducesResponseType(typeof(BookingDetailsDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> CreateBooking([FromBody] CreateBookingRequestDto createBookingDto)
        {
            if (createBookingDto == null)
                return BadRequest(new { error = "Request body is required." });

            _logger.LogInformation("Admin: Creating booking for UserId {UserId}, MovieShowTimeId {MovieShowTimeId}, SeatCount {SeatCount}", createBookingDto.UserId, createBookingDto.MovieShowTimeId, createBookingDto.SeatIds?.Count ?? 0);
            var bookingId = await _adminBookingService.CreateBookingAsync(createBookingDto);
            _logger.LogInformation("Booking created successfully with ID: {BookingId}", bookingId);
            var result = await _adminBookingService.GetBookingByIdAsync(bookingId);
            return CreatedAtAction(nameof(GetBookingById), new { id = bookingId }, result);
        }

        [HttpPut("{id}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> EditBooking([FromRoute] int id, [FromBody] UpdateBookingRequestDto updateBookingDto)
        {
            if (updateBookingDto == null)
                return BadRequest(new { error = new CinemaVerse.Models.ErrorResponse { Message = "Request body is required.", Code = "VALIDATION_ERROR" } });

            _logger.LogInformation("Admin: Updating Booking with ID: {BookingId}", id);
            await _adminBookingService.UpdateBookingStatusAsync(id, updateBookingDto.NewStatus);
            _logger.LogInformation("Booking with ID {BookingId} updated successfully", id);
            return NoContent();
        }

        [HttpPatch("{id}/status")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> UpdateBookingStatus([FromRoute] int id, [FromBody] CinemaVerse.Services.DTOs.AdminFlow.AdminBooking.Requests.UpdateBookingStatusRequestDto updateBookingDto)
        {
            if (updateBookingDto == null)
                return BadRequest(new { error = new CinemaVerse.Models.ErrorResponse { Message = "Request body is required.", Code = "VALIDATION_ERROR" } });

            _logger.LogInformation("Admin: Patching Booking Status for ID: {BookingId}", id);
            await _adminBookingService.UpdateBookingStatusAsync(id, updateBookingDto.Status);
            _logger.LogInformation("Booking status with ID {BookingId} updated successfully", id);
            return NoContent();
        }

        [HttpDelete("{id}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> DeleteBooking([FromRoute] int id)
        {
            _logger.LogInformation("Admin: Deleting Booking with ID: {BookingId}", id);
            await _adminBookingService.DeleteBookingAsync(id);
            _logger.LogInformation("Booking with ID {BookingId} deleted successfully", id);
            return NoContent();
        }

        [HttpGet("summary")]
        public async Task<ActionResult<AdminBookingSummaryDto>> GetSummary() =>
            Ok(await _adminBookingService.GetSummaryAsync());

        [HttpGet("export")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        public async Task<IActionResult> ExportBookings([FromQuery] AdminBookingFilterDto filter)
        {
            filter.PageSize = 100;
            var csv = await CsvExport.BuildAsync("ID,CustomerName,BookingTime,TotalAmount,Status,SeatCount",
                page =>
                {
                    filter.Page = page;
                    return _adminBookingService.GetAllBookingsAsync(filter);
                },
                booking => CsvExport.Row(
                    booking.BookingId.ToString(), booking.CustomerName, booking.CreatedAt.ToString("O"),
                    booking.TotalAmount.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    booking.Status.ToString(), booking.BookedSeats.Count.ToString()));

            return File(csv, "text/csv; charset=utf-8", $"bookings_export_{DateTime.UtcNow:yyyyMMdd_HHmmss}.csv");
        }
    }
}
