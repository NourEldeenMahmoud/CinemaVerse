using CinemaVerse.Extensions;
using CinemaVerse.Services.DTOs.UserFlow.Payment.Requests;
using CinemaVerse.Services.DTOs.Payment.Requests;
using CinemaVerse.Services.DTOs.Payment.Response;
using CinemaVerse.Services.Interfaces.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Stripe;

namespace CinemaVerse.API.Controllers.User
{
    [Authorize]
    [Route("api/payments")]
    [ApiController]
    public class PaymentController : ControllerBase
    {
        private readonly ILogger<PaymentController> _logger;
        private readonly IPaymentService _paymentService;

        public PaymentController(ILogger<PaymentController> logger, IPaymentService paymentService)
        {
            _logger = logger;
            _paymentService = paymentService;
        }

        [HttpPost("intent")]
        [HttpPost("user/{userId:int}/intent")]
        [ProducesResponseType(typeof(CreatePaymentIntentResponseDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> CreatePaymentIntent([FromRoute] int? userId, [FromBody] CreatePaymentIntentRequestDto createPaymentDto)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            if (userId.HasValue && userId != currentUserId)
                return Forbid();

            _logger.LogInformation("User: Creating payment intent for UserId {UserId}, BookingId {BookingId}", userId, createPaymentDto.BookingId);
            var result = await _paymentService.CreatePaymentIntent(currentUserId.Value, createPaymentDto);
            _logger.LogInformation("User: Successfully created payment intent for UserId: {UserId}", userId);
            return Ok(result);
        }

        [HttpPost("confirm")]
        [HttpPost("user/{userId:int}/confirm")]
        [ProducesResponseType(typeof(bool), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> ConfirmPayment([FromRoute] int? userId, [FromBody] ConfirmPaymentRequestDto confirmPaymentDto)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            if (userId.HasValue && userId != currentUserId)
                return Forbid();

            _logger.LogInformation("User: Confirming payment for UserId {UserId}", userId);
            var result = await _paymentService.ConfirmPaymentAsync(currentUserId.Value, confirmPaymentDto);
            _logger.LogInformation("User: Successfully confirmed payment for UserId: {UserId}", userId);
            return Ok(result);
        }

        [HttpPost("refund")]
        [HttpPost("user/{userId:int}/refund")]
        [ProducesResponseType(typeof(bool), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status403Forbidden)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        [ProducesResponseType(StatusCodes.Status500InternalServerError)]
        public async Task<IActionResult> RefundPayment([FromRoute] int? userId, [FromBody] RefundPaymentRequestDto refundPaymentDto)
        {
            var currentUserId = this.GetCurrentUserId();
            if (currentUserId == null)
                return Unauthorized(new { error = "Invalid or missing user identity." });
            if (userId.HasValue && userId != currentUserId)
                return Forbid();

            _logger.LogInformation("User: Processing refund for UserId {UserId}", userId);
            var result = await _paymentService.RefundPaymentForUserAsync(currentUserId.Value, refundPaymentDto);
            _logger.LogInformation("User: Successfully processed refund for UserId: {UserId}", userId);
            return Ok(result);
        }

        [AllowAnonymous]
        [HttpPost("stripe/webhook")]
        [RequestSizeLimit(256 * 1024)]
        public async Task<IActionResult> StripeWebhook([FromServices] IConfiguration configuration, CancellationToken cancellationToken)
        {
            var secret = configuration["Stripe:WebhookSecret"];
            if (string.IsNullOrWhiteSpace(secret))
                return StatusCode(StatusCodes.Status503ServiceUnavailable);

            var signature = Request.Headers["Stripe-Signature"].ToString();
            if (string.IsNullOrWhiteSpace(signature))
                return BadRequest(new { error = "A Stripe signature is required." });

            using var reader = new StreamReader(Request.Body);
            var body = await reader.ReadToEndAsync(cancellationToken);
            Event stripeEvent;
            try
            {
                stripeEvent = EventUtility.ConstructEvent(body, signature, secret);
            }
            catch (StripeException)
            {
                return BadRequest(new { error = "Invalid Stripe webhook." });
            }
            catch (Newtonsoft.Json.JsonException)
            {
                return BadRequest(new { error = "Invalid Stripe webhook payload." });
            }

            if (stripeEvent.Type == EventTypes.PaymentIntentSucceeded && stripeEvent.Data.Object is PaymentIntent intent)
                await _paymentService.ApplySucceededIntentAsync(intent);

            return Ok();
        }
    }
}
