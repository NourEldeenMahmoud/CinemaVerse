# CinemaVerse

[![Angular](https://img.shields.io/badge/Angular-21-DD0031?style=flat&logo=angular)](https://angular.dev/)
[![.NET](https://img.shields.io/badge/.NET-9.0-512BD4?style=flat&logo=dotnet)](https://dotnet.microsoft.com/)
[![SQL Server](https://img.shields.io/badge/SQL_Server-2019-CC2927?style=flat&logo=microsoftsqlserver)](https://www.microsoft.com/en-us/sql-server)
[![Stripe](https://img.shields.io/badge/Stripe-Payments-635BFF?style=flat&logo=stripe)](https://stripe.com/)

> A cinema ticket booking platform built with **Angular 21** (frontend) and **ASP.NET Core 9.0** (backend), featuring user authentication, movie browsing, seat selection, Stripe payments, QR code tickets, and a full admin panel.

---

## Table of Contents

- [Features](#features)
  - [User Features](#user-features)
  - [Admin Features](#admin-features)
- [Run locally](#run-locally)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Authentication](#authentication)
- [API Documentation](#api-documentation)

---

## Features

### User Features

#### Movie Browsing

Browse movies with search, genre, and language filters. View movie info, cast, images, and available showtimes.

| Home Page |
|:---------:|
| <img src="docs/Images/user%20home.png" width="100%"> |

| Movie Listing | Movie Detail |
|:-------------:|:------------:|
| <img src="docs/Images/user%20movies.png" width="400"> | <img src="docs/Images/user%20movie%20details.png" width="400"> |

---

#### Seat Selection & Booking

Interactive seat grid with real-time availability, Stripe payment integration, and QR code ticket generation.

| Booking | Payment |
|---------|---------|
| ![Booking](docs/Images/User%20movie%20booking.png) | ![Payment](docs/Images/user%20payment.png) |

---

### Admin Features

#### Dashboard

KPI cards, revenue charts, booking trends, and occupancy rate at a glance.

| Dashboard |
|-----------|
| ![Dashboard](docs/Images/Dashboard.png) |

---

#### Movies Management

Full CRUD with media upload, genre assignment, and detailed movie views.

| Movies List | View Movie |
|-------------|------------|
| ![Movies List](docs/Images/admin%20movies.png) | ![View Movie](docs/Images/admin%20view%20movies.png) |

---

#### Branches & Halls

Manage cinema branches, hall configurations, seat layouts, and hall types (2D, 3D, IMAX, VIP).

| Branches | View Branch | Edit Hall |
|----------|-------------|-----------|
| ![Branches](docs/Images/Admin%20branch.png) | ![View Branch](docs/Images/admin%20view%20branch.png) | ![Edit Hall](docs/Images/admin%20edit%20hall.png) |

---

#### Showtimes

Schedule showtimes with conflict detection across halls and movies.

| Showtimes |
|-----------|
| ![Showtimes](docs/Images/admin%20showtimes.png) |

---

#### Users Management

View, create, edit, activate/deactivate user accounts with role-based access control.

| Users | View User |
|-------|-----------|
| ![Users](docs/Images/Admin%20User.png) | ![View User](docs/Images/Admin%20View%20user.png) |

---

#### Bookings Management

View all bookings, update status, and export to CSV.

| Bookings |
|----------|
| ![Bookings](docs/Images/admn%20bookings.png) |

---

#### Tickets Management

QR code lookup and check-in management for ticket validation.

| Tickets | View Ticket |
|---------|-------------|
| ![Tickets](docs/Images/admin%20tickets.png) | ![View Ticket](docs/Images/admin%20view%20ticket.png) |

---

## Run locally

Install the .NET 9 SDK and ASP.NET Core 9 runtime, Node.js 22 or a compatible Angular 21 version, and SQL Server. The Development profile points to SQL Server LocalDB on Windows. Set `ConnectionStrings:DefaultConnection` with user secrets when using another server.

From the repository root in PowerShell:

```powershell
$apiProject = 'src/backend/CinemaVerse/CinemaVerse.API.csproj'
$jwtSigningKey = [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
dotnet user-secrets set 'Jwt:Secret' $jwtSigningKey --project $apiProject
dotnet run --project $apiProject --launch-profile http
```

In a second terminal:

```powershell
cd src/frontend
npm ci
npm start
```

Angular serves the UI at `http://localhost:4200` and proxies `/api` and `/uploads` to `http://localhost:5073`. Set `CINEMAVERSE_DEV_API` before starting Angular if your API uses a different origin. Swagger for the local API is at `http://localhost:5073/swagger`.

To try booking against a new database, set `SeedData:Enabled=true`, `SeedData:AdminPassword`, and `SeedData:UserPassword` in Development user secrets before starting the API. The default seed emails are `admin@cinemaverse.local` and `user@cinemaverse.local`. The seeder supplies future showtimes after the previous schedule has ended. [Seed configuration](docs/ASPMonster-AutoSeed-Guide.AR-EN.md)

### Deployment configuration

| Setting | Purpose |
| --- | --- |
| `ConnectionStrings__DefaultConnection` | SQL Server connection string for EF Core and Hangfire. |
| `Jwt__Secret` | Separate signing secret per environment, at least 32 bytes. |
| `Frontend__BaseUrl` | Published UI URL, including the path prefix if hosted on GitHub Pages. The API uses its origin for CORS and the full URL for account links. |
| `Stripe__SecretKey`, `Stripe__PublishableKey`, `Stripe__WebhookSecret` | Matching Stripe keys and webhook signing secret. Register `POST /api/payments/stripe/webhook` for `payment_intent.succeeded`. |
| `EmailSettings__SmtpServer`, `EmailSettings__SmtpPort`, `EmailSettings__SenderEmail`, `EmailSettings__Username`, `EmailSettings__Password` | SMTP transport for account recovery and booking emails. Set `EmailSettings__EnableSsl` to match the provider. |

The production Angular build uses `src/frontend/src/app/core/config/api.origin.production.ts`. Set its URL to the deployed API before the frontend build if your backend uses a different host. Deploy both sides of the integration together. The backend applies SQL migrations at startup. The frontend workflow builds from the package lock and runs the HTTP contract tests before deploying to GitHub Pages.

Enable test-mode payments with matching Stripe test keys and a webhook from the same Stripe account. For live deployment rotate any credentials previously committed to Git, configure the replacement values on the host, and populate real upcoming showtimes.

## Tech Stack

| Frontend | Backend |
|----------|---------|
| Angular 21.2 | ASP.NET Core 9.0 |
| TypeScript 5.9 | Entity Framework Core 9.0 |
| SCSS + Bootstrap 5.3 | SQL Server |
| Chart.js 4.5 | JWT Bearer 8.15 |
| RxJS 7.8 | Stripe.net 50.2 |
| Angular Signals | Hangfire 1.8 |
| Vitest 4.0 | MailKit 4.16 / RazorLight 2.2 |
| | BCrypt.Net 4.0 / Serilog 8.0 |

---

## Architecture

```mermaid
graph LR
    subgraph Frontend["Frontend — Angular 21"]
        Core[Core Module] --> Auth & Guards & Intercept & HTTP
        Layout[Layout Module] --> Header & Footer
        subgraph User["User Features"]
            Home & MovieDetail & Booking & Bookings & Profile
        end
        subgraph Admin["Admin Features"]
            Dashboard & Movies & Users & Branches & Showtimes & Genres & AdminBookings & Payments & Tickets
        end
        User --> Core
        Admin --> Core
    end
    subgraph Backend["Backend — ASP.NET Core 9"]
        API[Controllers] --> SVC[Services / Business Logic]
        SVC --> DTOs & Mappers & Interfaces
        SVC --> Repository[Repositories] --> DB[(SQL Server)]
    end
    subgraph External["External Services"]
        Stripe[Stripe Payments]
        Hangfire[Hangfire Jobs]
        Email[MailKit / SMTP]
    end
    Frontend -->|REST + JWT| API
    SVC --> Stripe & Hangfire & Email
```

> **Layers:** Presentation (Controllers) → Business (Services + DTOs) → Data (EF Core + Repositories) | **External:** Stripe for payments, Hangfire for background jobs, MailKit for emails

---

## API Documentation

### Swagger UI

Access the interactive API documentation at:

```
https://cinemaverse.tryasp.net/swagger/index.html
```

### Integration contracts

| Operation | Request | Response |
| --- | --- | --- |
| List my bookings | `GET /api/bookings` with optional filters | Paginated bookings |
| Create my booking | `POST /api/bookings` with `movieShowTimeId` and `seatIds` | `201` with persisted booking and total |
| View or cancel my booking | `GET` or `DELETE /api/bookings/{bookingId}` | Booking DTO or boolean |
| List or view my tickets | `GET /api/tickets` or `GET /api/tickets/{ticketId}` | Paginated tickets or ticket DTO |
| Start checkout | `POST /api/payments/intent` with `bookingId` | Stripe client secret, publishable key, amount, currency, and processor status |
| Verify checkout | `POST /api/payments/confirm` with `bookingId` | Boolean. `true` indicates the booking was confirmed. |
| Change admin booking status | `PATCH /api/admin/bookings/{id}/status` with `status` | `204` |
| Look up or check in a ticket | `POST /api/admin/tickets/lookup` or `POST /api/admin/tickets/check-in` with `qrToken` | Server ticket or check-in result |

Successful routes return their DTO, a boolean, a file, or `204` as specified by Swagger. Paginated routes generally send `items`; the public movie catalog sends `movies`. Controller and validation errors may include `error.message`, `error.code`, and validation fields. The frontend resolves the message based on the received shape.

## Authentication

### JWT Configuration

| Setting | Value |
|---------|-------|
| Issuer | `CinemaVerseApi` |
| Audience | `CinemaVerseApiUsers` |
| Access Token Expiry | 60 minutes |
| Refresh Token Expiry | 7 days |
| Signing Algorithm | HMAC-SHA256 |
| Password Hashing | BCrypt (work factor 10+) |

### Auth Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend
    participant DB as Database

    U->>F: Enter credentials
    F->>B: POST /api/auth/login
    B->>DB: Validate user
    DB-->>B: User record
    B-->>F: { accessToken, refreshToken, userId, email, role }
    F->>F: Store tokens in localStorage

    loop Every Authenticated Request
        F->>B: GET /api/... + Bearer token
        B->>B: Validate JWT
        B-->>F: Protected resource
    end

    U->>F: Click "My Profile"
    F->>B: GET /api/me + Bearer token
    B-->>F: { userProfile }
```

> **Note:** Access tokens expire after 60 minutes. Refresh tokens are valid for 7 days and enable silent token renewal without requiring the user to log in again.

### Token Storage

| Key | Purpose |
|-----|---------|
| `cinemaverse_token` | JWT access token |
| `cv_refresh_token` | Refresh token for silent renewal |
| `cv_role` | Cached user role |

### Rate Limiting

Login, refresh, and logout each allow up to **5 requests per minute per IP**.
- `POST /api/auth/login`
- `POST /api/auth/refresh-token`
- `POST /api/auth/logout`

---

## Background Jobs

Powered by **Hangfire** with SQL Server storage.

| Job | Schedule | Purpose |
|-----|----------|---------|
| `ExpirePendingBookings` | Every minute | Cancel unpaid bookings after timeout |
| `SendShowReminders` | Every 15 minutes | Email reminders for upcoming shows |

### Hangfire Dashboard

Access at `https://cinemaverse.tryasp.net/hangfire` (Admin-only).

---

## Authors

| Name | Role | GitHub |
|------|------|--------|
| **Nour Eldeen Mahmoud** | Backend | [@NourEldeenMahmoud](https://github.com/NourEldeenMahmoud) |
| **Omar Aboelkheir** | Backend | [@OmarAbouelkheirr](https://github.com/OmarAbouelkheirr) |
| **Ahmed Kamal** | Frontend | [@butalib](https://github.com/butalib) |

---

## Acknowledgments

- [Angular](https://angular.dev/) — Frontend framework
- [ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/) — Backend framework
- [Stripe](https://stripe.com/docs) — Payment processing
- [Hangfire](https://hangfire.io/) — Background job processing
- [MailKit](https://github.com/jstedfast/MailKit) — Email sending
- [Chart.js](https://www.chartjs.org/) — Dashboard charts
