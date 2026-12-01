using System.ComponentModel.DataAnnotations;

namespace CinemaVerse.Services.DTOs.AdminFlow.AdminMovie.Requests;

public sealed class MovieAssetUrlAttribute : ValidationAttribute
{
    public MovieAssetUrlAttribute() : base("Use an HTTP(S) image URL or a path returned by the upload API.") { }

    public override bool IsValid(object? value)
    {
        if (value is null) return true;
        if (value is not string url || url.Length > 500) return false;
        if (url.Length == 0) return true;

        if (Uri.TryCreate(url, UriKind.Absolute, out var absolute) && absolute.Scheme is "http" or "https")
            return true;

        var api = new Uri("https://cinemaverse.invalid");
        return url.StartsWith("/uploads/", StringComparison.Ordinal) &&
            Uri.TryCreate(api, url, out var resolved) && resolved.Host == api.Host &&
            resolved.AbsolutePath.StartsWith("/uploads/", StringComparison.Ordinal);
    }
}
