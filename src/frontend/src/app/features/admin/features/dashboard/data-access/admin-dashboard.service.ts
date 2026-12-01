import { Injectable, inject } from '@angular/core';
import { map, shareReplay } from 'rxjs';
import { ApiClientService } from '../../../../../core/http/api-client.service';

export interface KpiData {
  title: string;
  value: string;
  icon: string;
  subtitle?: string;
  trend?: string;
  trendType?: 'up' | 'down' | 'neutral';
}

export interface ChartSeriesData {
  labels: string[];
  data: number[];
}

interface DashboardSummary {
  totalRevenue: number;
  totalBookings: number;
  activeUsers: number;
  occupancyRate: number;
  totalRevenueChangePercent: number | null;
  totalBookingsChangePercent: number | null;
  activeUsersChangePercent: number | null;
  occupancyRateChangePercent: number | null;
  monthlyRevenue: Record<string, number>;
  weeklyBookings: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class AdminDashboardService {
  private readonly api = inject(ApiClientService);
  private readonly summary = this.api.get<DashboardSummary>('/api/admin/dashboard').pipe(
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  private readonly currency = new Intl.NumberFormat('en-EG', { style: 'currency', currency: 'EGP' });

  getDashboardKpis() {
    return this.summary.pipe(map(summary => [
      this.kpi('Total Revenue', this.currency.format(summary.totalRevenue), 'payments', summary.totalRevenueChangePercent),
      this.kpi('Total Bookings', summary.totalBookings.toLocaleString(), 'confirmation_number', summary.totalBookingsChangePercent),
      this.kpi('Active Users', summary.activeUsers.toLocaleString(), 'group', summary.activeUsersChangePercent),
      this.kpi('Occupancy Rate', `${summary.occupancyRate.toFixed(1)}%`, 'chair', summary.occupancyRateChangePercent),
    ]));
  }

  getMonthlyRevenue() {
    return this.summary.pipe(map(summary => this.chartSeries(summary.monthlyRevenue)));
  }

  getWeeklyBookings() {
    return this.summary.pipe(map(summary => this.chartSeries(summary.weeklyBookings)));
  }

  private kpi(title: string, value: string, icon: string, change: number | null): KpiData {
    const trendType = change === null || change === 0 ? 'neutral' : change > 0 ? 'up' : 'down';
    return { title, value, icon, trendType, trend: change === null ? undefined : `${change}%` };
  }

  private chartSeries(values: Record<string, number>): ChartSeriesData {
    return { labels: Object.keys(values), data: Object.values(values) };
  }
}
