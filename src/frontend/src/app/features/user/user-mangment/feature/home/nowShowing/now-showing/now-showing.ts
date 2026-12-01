import { Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { apiError } from '../../../../../../../core/http/api-error';
import { MovieCardComponent } from '../movie-card/movie-card';
import { MovieQuery, MoviesService } from '../../../../../user-core/user-services/user-movie/user-movie';

@Component({
  selector: 'app-now-showing',
  imports: [MovieCardComponent],
  templateUrl: './now-showing.html',
  styleUrl: './now-showing.component.scss',
})
export class NowShowingComponent {
  private readonly moviesService = inject(MoviesService);
  readonly query = signal<MovieQuery>({ page: 1, pageSize: 12 });
  readonly results = toSignal(toObservable(this.query).pipe(
    debounceTime(250),
    switchMap(query => this.moviesService.getMoviesWithPagination(query).pipe(
      map(page => ({ page, loading: false, error: null })),
      startWith({ page: null, loading: true, error: null }),
      catchError(error => of({ page: null, loading: false, error: apiError(error, 'Unable to load movies.').message })),
    )),
  ));

  filter(field: 'searchTerm' | 'genre' | 'language', value: string): void {
    this.query.update(query => ({ ...query, [field]: value.trim(), page: 1 }));
  }

  setPage(page: number): void {
    this.query.update(query => ({ ...query, page }));
  }
}
