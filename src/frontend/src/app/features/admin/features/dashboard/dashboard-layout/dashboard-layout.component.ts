import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { apiError } from '../../../../../core/http/api-error';
import { KpiCardComponent } from '../components/kpi-card/kpi-card.component';
import { AdminDashboardService } from '../data-access/admin-dashboard.service';
import { MonthlyRevenueChartComponent } from '../components/weekly-bookings-chart/monthly-revenue-chart/monthly-revenue-chart.component';
import { WeeklyBookingsChartComponent } from '../components/weekly-bookings-chart/weekly-bookings-chart.component';

@Component({
  selector: 'app-dashboard-layout',
  imports: [KpiCardComponent, MonthlyRevenueChartComponent, WeeklyBookingsChartComponent],
  providers: [AdminDashboardService],
  templateUrl: './dashboard-layout.component.html',
  styleUrl: './dashboard-layout.component.scss',
})
export class DashboardLayoutComponent {
  private readonly dashboard = inject(AdminDashboardService);
  readonly error = signal<string | null>(null);
  readonly kpis = toSignal(this.dashboard.getDashboardKpis().pipe(
    catchError(error => {
      this.error.set(apiError(error, 'Unable to load the dashboard.').message);
      return of([]);
    }),
  ), { initialValue: [] });
}
