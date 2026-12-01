using CinemaVerse.Data.Repositories;
using CinemaVerse.Services.Interfaces.Background;
using Microsoft.Extensions.Logging;

namespace CinemaVerse.Services.Implementations.Background
{
    public class ExpirePendingBookingsService(IUnitOfWork unitOfWork, ILogger<ExpirePendingBookingsService> logger)
        : IExpirePendingBookingsService
    {
        public async Task<int> ExpirePendingBookingsAsync(CancellationToken cancellationToken = default)
        {
            var count = await unitOfWork.Bookings.ExpirePendingBookingsAsync(DateTime.UtcNow, cancellationToken);
            logger.LogInformation("Expired {Count} pending booking(s)", count);
            return count;
        }
    }
}
