import { Injectable, inject, signal } from '@angular/core';
import { map, Observable, tap, throwError } from 'rxjs';
import { ApiClientService } from '../../../../../../../core/http/api-client.service';
import {
  AdminMovieDto,
  AdminMovieSummaryDto,
} from '../../../../../admin-api.models';
import { apiError } from '../../../../../../../core/http/api-error';
import { MoviePayloadMapper } from '../../../services/movie-payload-mapper.service';
import { MovieRow } from '../movies-table/movies-table.component';

@Injectable({
  providedIn: 'root',
})
export class MoviesService {
  private readonly api = inject(ApiClientService);
  private readonly movies = signal<MovieRow[]>([]);
  private readonly payloadMapper = inject(MoviePayloadMapper);
  readonly loadError = signal<string | null>(null);

  constructor() {
    this.loadFromApi();
  }

  private loadFromApi(): void {
    this.api.getAllPages<AdminMovieDto>('/api/admin/movies').subscribe({
      next: items => this.movies.set(items.map(item => this.mapMovie(item))),
      error: error => this.loadError.set(apiError(error, 'Unable to load movies.').message),
    });
  }

  getSummary() {
    return this.api.get<AdminMovieSummaryDto>('/api/admin/movies/summary');
  }

  getAllMovies() {
    return this.movies.asReadonly();
  }

  addMovie(movie: MovieRow): Observable<MovieRow> {
    return this.api.post<AdminMovieDto, ReturnType<MoviePayloadMapper['toApiPayload']>>(
      '/api/admin/movies', this.payloadMapper.toApiPayload(movie),
    ).pipe(
      map(response => this.mapMovie(response)),
      tap(created => this.movies.update(movies => [created, ...movies])),
    );
  }

  updateMovie(movie: MovieRow): Observable<void> {
    const id = this.extractNumericId(movie.id);
    if (id === null) return throwError(() => new Error('Invalid movie ID.'));
    return this.api.put<void, ReturnType<MoviePayloadMapper['toApiPayload']>>(
      `/api/admin/movies/${id}`, this.payloadMapper.toApiPayload(movie),
    ).pipe(tap(() => this.movies.update(movies => movies.map(item => item.id === movie.id ? movie : item))));
  }

  deleteMovie(key: string): Observable<void> {
    const id = this.extractNumericId(key);
    if (id === null) return throwError(() => new Error('Invalid movie ID.'));
    return this.api.delete<void>(`/api/admin/movies/${id}`).pipe(
      tap(() => this.movies.update(movies => movies.filter(movie => movie.id !== key))),
    );
  }

  getMovieByIdFromApi(key: string): Observable<MovieRow> {
    const id = this.extractNumericId(key);
    if (id === null) return throwError(() => new Error('Invalid movie ID.'));
    return this.api.get<AdminMovieDto>(`/api/admin/movies/${id}`).pipe(map(dto => this.mapMovie(dto)));
  }

  private mapMovie(dto: AdminMovieDto): MovieRow {
    const duration = this.toDurationMinutes(dto.movieDuration);

    return {
      id: dto.movieId
        ? `MOV-${dto.movieId}`
        : `MOV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      title: dto.movieName ?? 'Untitled',
      genres: (dto.genres ?? [])
        .map((genre) => genre.name ?? '')
        .filter((name): name is string => Boolean(name)),
      genreIds: (dto.genres ?? [])
        .map((genre) => genre.genreId)
        .filter((genreId): genreId is number => typeof genreId === 'number'),
      ageRating: dto.movieAgeRating ?? 'PG',
      duration,
      language: dto.language ?? 'English',
      status: this.mapStatus(dto.status),
      releaseDate: dto.releaseDate ?? new Date().toISOString().slice(0, 10),
      internalRating: dto.movieRating ?? 0,
      trailerUrl: dto.trailerUrl ?? '',
      posterUrl: dto.moviePoster ?? '',
      description: dto.movieDescription ?? '',
      cast: (dto.castMembers ?? []).map((member) => member.personName ?? '').filter(Boolean),
      imageUrls: (dto.images ?? []).map((img) => img.imageUrl ?? '').filter(Boolean),
      castMembers: (dto.castMembers ?? []).map((member) => ({
        personName: member.personName ?? '',
        imageUrl: member.imageUrl ?? '',
        roleType: member.roleType ?? 'Actor',
        characterName: member.characterName ?? '',
        displayOrder: member.displayOrder ?? 0,
        isLead: member.isLead ?? false,
      })),
    };
  }

  private mapStatus(status?: string): MovieRow['status'] {
    const normalized = (status ?? '').toLowerCase();
    if (normalized.includes('coming')) {
      return 'COMING_SOON';
    }
    if (
      normalized.includes('draft') ||
      normalized.includes('archived') ||
      normalized.includes('inactive')
    ) {
      return 'INACTIVE';
    }
    return 'ACTIVE';
  }

  private toDurationMinutes(duration: AdminMovieDto['movieDuration']): number {
    if (!duration) {
      return 0;
    }

    if (typeof duration === 'string') {
      const parts = duration.split(':').map((item) => Number(item));
      if (parts.length >= 2 && parts.every((item) => Number.isFinite(item))) {
        return parts[0] * 60 + parts[1];
      }
      return 0;
    }

    if (typeof duration.totalMinutes === 'number' && Number.isFinite(duration.totalMinutes)) {
      return Math.max(0, Math.round(duration.totalMinutes));
    }

    if (typeof duration.ticks === 'number' && Number.isFinite(duration.ticks)) {
      const minutesFromTicks = duration.ticks / (60 * 10_000_000);
      return Math.max(0, Math.round(minutesFromTicks));
    }

    const hours = Number(duration.hours ?? 0);
    const minutes = Number(duration.minutes ?? 0);
    if (Number.isFinite(hours) || Number.isFinite(minutes)) {
      return Math.max(0, hours * 60 + minutes);
    }

    return 0;
  }

  private extractNumericId(value: string): number | null {
    const match = value.match(/\d+/);
    if (!match) {
      return null;
    }

    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
