import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { ApiClientService } from '../../../../../core/http/api-client.service';
import { IMovie } from './movie-interface';
import { IMoviesResponse } from './movie-response';

export interface MovieQuery {
  searchTerm?: string;
  genre?: string;
  language?: string;
  page?: number;
  pageSize?: number;
}

@Injectable({ providedIn: 'root' })
export class MoviesService {
  private readonly api = inject(ApiClientService);

  getMovies(): Observable<IMovie[]> {
    return this.getMoviesWithPagination({ pageSize: 1 }).pipe(map(response => response.movies));
  }

  getMoviesWithPagination(query: MovieQuery = {}): Observable<IMoviesResponse> {
    return this.api.get<IMoviesResponse>('/api/movies', { ...query, status: 'Active' });
  }
}
