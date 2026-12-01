using System.Text;
using CinemaVerse.Services.DTOs.Common;

namespace CinemaVerse.Extensions;

internal static class CsvExport
{
    public static async Task<byte[]> BuildAsync<T>(
        string header, Func<int, Task<PagedResultDto<T>>> load, Func<T, string> format)
    {
        var csv = new StringBuilder().AppendLine(header);
        const int maxPages = 100;
        for (var page = 1; page <= maxPages; page++)
        {
            var result = await load(page);
            foreach (var item in result.Items)
                csv.AppendLine(format(item));
            if (!result.HasNextPage)
                break;
        }

        return Encoding.UTF8.GetBytes(csv.ToString());
    }

    public static string Row(params string?[] fields) => string.Join(",", fields.Select(field =>
    {
        var value = field ?? string.Empty;
        if (value.TrimStart().FirstOrDefault() is '=' or '+' or '-' or '@')
            value = "'" + value;
        return $"\"{value.Replace("\"", "\"\"")}\"";
    }));
}
