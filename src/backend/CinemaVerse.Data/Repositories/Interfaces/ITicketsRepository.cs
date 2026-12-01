using CinemaVerse.Data.Models;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace CinemaVerse.Data.Repositories.Interfaces
{
    public interface ITicketsRepository : IRepository<Ticket>
    {
        Task<IEnumerable<Ticket>> GetUserTicketsAsync(int userId);
        Task<Ticket?> GetTicketByQrTokenAsync(string qrToken);
        Task<bool> TryCheckInAsync(int ticketId, DateTime now);
        Task<Ticket?> GetTicketWithDetailsAsync(int TicketId);
        Task<List<int>> GetIssuedSeatIdsAsync(int bookingId);
    }
}
