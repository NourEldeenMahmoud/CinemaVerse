using CinemaVerse.Data.Enums;
using CinemaVerse.Data.Models;
using CinemaVerse.Data.Repositories;
using CinemaVerse.Services.Constants;
using CinemaVerse.Services.DTOs.AdminFlow.AdminPayment.Requests;
using CinemaVerse.Services.DTOs.AdminFlow.AdminPayment.Responses;
using CinemaVerse.Services.DTOs.Common;
using CinemaVerse.Services.DTOs.Payment.Requests;
using CinemaVerse.Services.DTOs.Payment.Response;
using CinemaVerse.Services.DTOs.UserFlow.Payment.Requests;
using CinemaVerse.Services.Interfaces.User;
using CinemaVerse.Services.Mappers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Stripe;
using System.Data;

namespace CinemaVerse.Services.Implementations.User
{
    public class PaymentService : IPaymentService
    {
        private const string CheckoutCurrency = "egp";
        private readonly ILogger<PaymentService> _logger;
        private readonly IConfiguration _configuration;
        private readonly IUnitOfWork _unitOfWork;
        private readonly IServiceProvider _serviceProvider;

        public PaymentService(ILogger<PaymentService> logger, IConfiguration configuration, IUnitOfWork unitOfWork, IServiceProvider serviceProvider)
        {
            _logger = logger;
            _configuration = configuration;
            _unitOfWork = unitOfWork;
            _serviceProvider = serviceProvider;
        }

        public async Task<bool> ConfirmPaymentAsync(int userId, ConfirmPaymentRequestDto request)
        {
            var booking = await _unitOfWork.Bookings.GetCheckoutBookingAsync(request.BookingId);
            if (booking == null || booking.UserId != userId)
                throw new KeyNotFoundException("Booking not found.");

            var payment = booking.BookingPayments
                .Where(item => (item.Status is PaymentStatus.Pending or PaymentStatus.Completed) &&
                    !string.IsNullOrWhiteSpace(item.PaymentIntentId))
                .OrderByDescending(item => item.Id)
                .FirstOrDefault();
            if (payment == null)
                return false;

            var intent = await new PaymentIntentService(GetStripeClient()).GetAsync(payment.PaymentIntentId);
            return await ApplySucceededIntentAsync(intent);
        }

        public async Task<bool> ApplySucceededIntentAsync(PaymentIntent intent)
        {
            if (intent.Status != "succeeded" || intent.Metadata == null || !intent.Metadata.TryGetValue("BookingId", out var value) ||
                !int.TryParse(value, out var bookingId))
                return false;

            var booking = await _unitOfWork.Bookings.GetCheckoutBookingAsync(bookingId);
            var payment = booking?.BookingPayments.SingleOrDefault(item => item.PaymentIntentId == intent.Id);
            if (booking == null || payment == null || payment.Status == PaymentStatus.Cancelled)
                return false;

            if (intent.AmountReceived != ToMinorUnits(payment.Amount) ||
                !string.Equals(intent.Currency, payment.Currency, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Payment amount or currency does not match the booking.");

            var bookingService = _serviceProvider.GetRequiredService<IBookingService>();
            var confirmed = await bookingService.ConfirmBookingAsync(booking.UserId, bookingId, payment.Id);
            if (confirmed.Status == BookingStatus.Confirmed)
                return true;

            // A charge completed after the booking was released. Returning it is safe to retry.
            await RefundUnavailableBookingAsync(payment, intent);
            return false;
        }

        public async Task<CreatePaymentIntentResponseDto> CreatePaymentIntent(int userId, CreatePaymentIntentRequestDto request)
        {
            var publishableKey = _configuration["Stripe:PublishableKey"];
            if (string.IsNullOrWhiteSpace(publishableKey))
                throw new InvalidOperationException("Online payments are not configured.");

            var stripe = new PaymentIntentService(GetStripeClient());
            await _unitOfWork.BeginTransactionAsync(IsolationLevel.Serializable);
            try
            {
                var booking = await _unitOfWork.Bookings.GetCheckoutBookingAsync(request.BookingId);
                if (booking == null || booking.UserId != userId)
                    throw new KeyNotFoundException("Booking not found.");

                if (booking.Status != BookingStatus.Pending || booking.ExpiresAt <= DateTime.UtcNow)
                    throw new InvalidOperationException("This booking is no longer available for payment.");

                var existing = booking.BookingPayments
                    .Where(item => !string.IsNullOrWhiteSpace(item.PaymentIntentId))
                    .OrderByDescending(item => item.Id)
                    .FirstOrDefault();
                PaymentIntent intent;
                if (existing != null)
                {
                    intent = await stripe.GetAsync(existing.PaymentIntentId);
                }
                else
                {
                    intent = await stripe.CreateAsync(new PaymentIntentCreateOptions
                    {
                        Amount = ToMinorUnits(booking.TotalAmount),
                        Currency = CheckoutCurrency,
                        PaymentMethodTypes = ["card"],
                        Metadata = new Dictionary<string, string> { ["BookingId"] = booking.Id.ToString() }
                    }, new RequestOptions { IdempotencyKey = $"cinemaverse-booking-{booking.Id}-{booking.CreatedAt.Ticks}" });

                    await _unitOfWork.BookingPayments.AddAsync(new BookingPayment
                    {
                        BookingId = booking.Id,
                        Amount = booking.TotalAmount,
                        Currency = CheckoutCurrency,
                        PaymentIntentId = intent.Id,
                        TransactionDate = DateTime.UtcNow,
                        Status = PaymentStatus.Pending
                    });
                    await _unitOfWork.SaveChangesAsync();
                }

                await _unitOfWork.CommitTransactionAsync();
                return new CreatePaymentIntentResponseDto
                {
                    PaymentIntentId = intent.Id,
                    ClientSecret = intent.ClientSecret,
                    PublishableKey = publishableKey,
                    Amount = booking.TotalAmount,
                    Currency = intent.Currency,
                    Status = intent.Status
                };
            }
            catch
            {
                await _unitOfWork.RollbackTransactionAsync();
                throw;
            }
        }

        private async Task RefundUnavailableBookingAsync(BookingPayment payment, PaymentIntent intent)
        {
            var refund = await new RefundService(GetStripeClient()).CreateAsync(new RefundCreateOptions
            {
                PaymentIntent = intent.Id,
                Amount = ToMinorUnits(payment.Amount),
                Reason = RefundReasons.RequestedByCustomer
            }, new RequestOptions { IdempotencyKey = $"cinemaverse-refund-{intent.Id}" });

            if (refund.Status is not ("succeeded" or "pending"))
                throw new InvalidOperationException("The payment provider could not accept the refund.");

            payment.Status = PaymentStatus.Cancelled;
            await _unitOfWork.BookingPayments.UpdateAsync(payment);
            await _unitOfWork.SaveChangesAsync();
        }

        private StripeClient GetStripeClient()
        {
            var key = _configuration["Stripe:SecretKey"];
            if (string.IsNullOrWhiteSpace(key))
                throw new InvalidOperationException("Online payments are not configured.");
            return new StripeClient(key);
        }

        private static long ToMinorUnits(decimal amount) => decimal.ToInt64(decimal.Round(amount * 100, 0, MidpointRounding.AwayFromZero));

        public async Task<bool> RefundPaymentAsync(RefundPaymentRequestDto refundPaymentDto)
        {
            // Note: This method does NOT manage its own transaction
            // It should be called within an existing transaction context
            // The calling method (e.g., CancelUserBookingAsync) is responsible for transaction management
            
            try
            {
                _logger.LogInformation("Processing refund for BookingId: {BookingId}, PaymentIntentId: {PaymentIntentId}",
                    refundPaymentDto.BookingId, refundPaymentDto.PaymentIntentId);

                // 1. Validate input
                if (refundPaymentDto == null)
                    throw new ArgumentNullException(nameof(refundPaymentDto), "RefundPaymentRequestDto cannot be null.");

                if (refundPaymentDto.BookingId <= 0)
                    throw new ArgumentException("Booking ID must be a positive integer.", nameof(refundPaymentDto.BookingId));

                if (string.IsNullOrEmpty(refundPaymentDto.PaymentIntentId))
                    throw new ArgumentException("PaymentIntentId cannot be null or empty.", nameof(refundPaymentDto.PaymentIntentId));

                if (refundPaymentDto.RefundAmount <= 0)
                    throw new ArgumentException("Refund amount must be greater than zero.", nameof(refundPaymentDto.RefundAmount));

                // 2. Get booking payment from database
                var bookingPayment = await _unitOfWork.BookingPayments.FirstOrDefaultAsync(bp =>
                    bp.BookingId == refundPaymentDto.BookingId &&
                    bp.PaymentIntentId == refundPaymentDto.PaymentIntentId);

                if (bookingPayment == null)
                    throw new KeyNotFoundException("Payment record not found for the provided BookingId and PaymentIntentId.");

                // 3. Check if payment is already refunded
                if (bookingPayment.Status == PaymentStatus.Cancelled)
                {
                    _logger.LogInformation("Payment already refunded for BookingId: {BookingId}, PaymentIntentId: {PaymentIntentId}",
                        refundPaymentDto.BookingId, refundPaymentDto.PaymentIntentId);
                    return true; // Already refunded - idempotency
                }

                // 4. Check if payment is completed (can only refund completed payments)
                if (bookingPayment.Status != PaymentStatus.Completed)
                    throw new InvalidOperationException($"Cannot refund payment. Only completed payments can be refunded. Current status: {bookingPayment.Status}.");

                // 5. Validate refund amount matches payment amount
                if (bookingPayment.Amount != refundPaymentDto.RefundAmount)
                    throw new InvalidOperationException($"Refund amount does not match the payment amount. Expected: {bookingPayment.Amount}, Provided: {refundPaymentDto.RefundAmount}.");

                // 6. Get PaymentIntent from Stripe to verify it exists and is succeeded
                var paymentIntentService = new PaymentIntentService(GetStripeClient());
                PaymentIntent paymentIntent;
                try
                {
                    paymentIntent = await paymentIntentService.GetAsync(refundPaymentDto.PaymentIntentId);
                }
                catch (StripeException ex)
                {
                    _logger.LogError(ex, "Failed to retrieve PaymentIntent {PaymentIntentId} from Stripe for BookingId: {BookingId}",
                        refundPaymentDto.PaymentIntentId, refundPaymentDto.BookingId);
                    throw new InvalidOperationException($"Failed to retrieve payment information from payment processor. Please contact support.");
                }

                if (paymentIntent.Status != "succeeded")
                    throw new InvalidOperationException($"Cannot refund payment. Payment status is not succeeded. Current status: {paymentIntent.Status}.");

                // 7. Validate amount and currency match
                var paymentAmountInCents = ToMinorUnits(bookingPayment.Amount);
                if (paymentIntent.Amount != paymentAmountInCents)
                    throw new InvalidOperationException("Payment amount does not match the booking payment amount.");

                if (!string.Equals(paymentIntent.Currency, bookingPayment.Currency, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidOperationException("Payment currency does not match the booking payment currency.");

                // 8. Create refund in Stripe (CRITICAL: This happens BEFORE database update)
                // If Stripe refund succeeds but database update fails, the refund is already processed
                // This is acceptable because the refund is the desired outcome
                var refundService = new RefundService(GetStripeClient());
                var refundOptions = new RefundCreateOptions
                {
                    PaymentIntent = refundPaymentDto.PaymentIntentId,
                    Amount = paymentAmountInCents, // Convert to smallest currency unit (cents)
                    Reason = RefundReasons.RequestedByCustomer
                };

                Refund refund;
                try
                {
                    refund = await refundService.CreateAsync(refundOptions, new RequestOptions { IdempotencyKey = $"cinemaverse-refund-{refundPaymentDto.PaymentIntentId}" });
                    if (refund.Status is not ("succeeded" or "pending"))
                        throw new InvalidOperationException("The payment provider could not accept the refund.");

                    _logger.LogInformation("Refund created in Stripe. RefundId: {RefundId}, Amount: {Amount} {Currency} for BookingId: {BookingId}",
                        refund.Id, refundPaymentDto.RefundAmount, bookingPayment.Currency, refundPaymentDto.BookingId);
                }
                catch (StripeException ex)
                {
                    _logger.LogError(ex, "Failed to create refund in Stripe for BookingId: {BookingId}, PaymentIntentId: {PaymentIntentId}",
                        refundPaymentDto.BookingId, refundPaymentDto.PaymentIntentId);
                    throw new InvalidOperationException($"Failed to process refund. Please contact support. Error: {ex.Message}");
                }

                // 9. Update payment status in database (within existing transaction)
                bookingPayment.Status = PaymentStatus.Cancelled;
                await _unitOfWork.BookingPayments.UpdateAsync(bookingPayment);
                await _unitOfWork.SaveChangesAsync();

                _logger.LogInformation("Successfully processed refund for BookingId: {BookingId}, PaymentIntentId: {PaymentIntentId}, RefundId: {RefundId}",
                    refundPaymentDto.BookingId, refundPaymentDto.PaymentIntentId, refund.Id);

                return true;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error occurred while processing refund for BookingId: {BookingId}, PaymentIntentId: {PaymentIntentId}",
                    refundPaymentDto?.BookingId, refundPaymentDto?.PaymentIntentId);
                throw;
            }
        }

        public async Task<bool> RefundPaymentForUserAsync(int userId, RefundPaymentRequestDto request)
        {
            var booking = await _unitOfWork.Bookings.GetCheckoutBookingAsync(request.BookingId);
            var payment = booking?.BookingPayments.SingleOrDefault(item => item.PaymentIntentId == request.PaymentIntentId);
            if (booking == null || booking.UserId != userId || payment == null)
                throw new KeyNotFoundException("Booking payment not found.");
            if (payment.Amount != request.RefundAmount)
                throw new ArgumentException("Refund amount does not match the booking payment.");
            if (booking.Status == BookingStatus.Cancelled && payment.Status == PaymentStatus.Cancelled)
                return true;
            if (payment.Status != PaymentStatus.Completed)
                throw new InvalidOperationException("Only completed payments can be refunded.");

            var bookingService = _serviceProvider.GetRequiredService<IBookingService>();
            return await bookingService.CancelUserBookingAsync(userId, booking.Id);
        }

        public async Task<PagedResultDto<PaymentDetailsResponseDto>> GetUserPaymentsAsync(int userId, AdminPaymentFilterDto filter)
        {
            try
            {
                _logger.LogInformation("Getting payments for user {UserId} with filter: {@Filter}", userId, filter);

                if (userId <= 0)
                    throw new ArgumentException("User ID must be a positive integer.", nameof(userId));
                var user = await _unitOfWork.Users.GetByIdAsync(userId);
                if (user == null)
                    throw new KeyNotFoundException($"User with ID {userId} not found.");

                // Validate pagination
                if (filter.Page <= 0)
                    filter.Page = 1;

                if (filter.PageSize <= 0 || filter.PageSize > PaginationConstants.MaxPageSize)
                    filter.PageSize = PaginationConstants.DefaultPageSize;

                // Build query - get payments through bookings
                var query = _unitOfWork.BookingPayments.GetQueryable()
                    .Where(p => p.Booking.UserId == userId);

                // Apply filters
                if (filter.Status.HasValue)
                {
                    query = query.Where(p => p.Status == filter.Status.Value);
                }

                if (filter.BookingId.HasValue)
                {
                    query = query.Where(p => p.BookingId == filter.BookingId.Value);
                }

                if (filter.PaymentDateFrom.HasValue)
                {
                    query = query.Where(p => p.TransactionDate >= filter.PaymentDateFrom.Value);
                }

                if (filter.PaymentDateTo.HasValue)
                {
                    query = query.Where(p => p.TransactionDate <= filter.PaymentDateTo.Value);
                }

                if (filter.MinAmount.HasValue)
                {
                    query = query.Where(p => p.Amount >= filter.MinAmount.Value);
                }

                if (filter.MaxAmount.HasValue)
                {
                    query = query.Where(p => p.Amount <= filter.MaxAmount.Value);
                }

                // Get total count
                var totalCount = await _unitOfWork.BookingPayments.CountAsync(query);

                // Apply sorting
                string sortBy = filter.SortBy?.ToLower() ?? "paymentdate";
                string sortOrder = filter.SortOrder?.ToLower() ?? "desc";

                if (sortBy == "paymentdate")
                {
                    query = sortOrder == "asc"
                        ? query.OrderBy(p => p.TransactionDate)
                        : query.OrderByDescending(p => p.TransactionDate);
                }
                else if (sortBy == "amount")
                {
                    query = sortOrder == "asc"
                        ? query.OrderBy(p => p.Amount)
                        : query.OrderByDescending(p => p.Amount);
                }
                else if (sortBy == "status")
                {
                    query = sortOrder == "asc"
                        ? query.OrderBy(p => p.Status)
                        : query.OrderByDescending(p => p.Status);
                }
                else
                {
                    query = query.OrderByDescending(p => p.TransactionDate);
                }

                // Get paged results
                var payments = await _unitOfWork.BookingPayments.GetPagedAsync(
                    query: query,
                    orderBy: null,
                    skip: (filter.Page - 1) * filter.PageSize,
                    take: filter.PageSize,
                    includeProperties: "Booking"
                );

                // Map to DTOs
                var paymentDtos = payments.Select(PaymentMapper.ToPaymentDetailsResponseDto).ToList();

                _logger.LogInformation("Retrieved {Count} payments for user {UserId} out of {Total} total",
                    paymentDtos.Count, userId, totalCount);

                return new PagedResultDto<PaymentDetailsResponseDto>
                {
                    Items = paymentDtos,
                    Page = filter.Page,
                    PageSize = filter.PageSize,
                    TotalCount = totalCount
                };
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Error getting payments for user {UserId}", userId);
                throw;
            }
        }

    }
}
