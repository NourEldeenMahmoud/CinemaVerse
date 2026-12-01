import { AsyncPipe, NgStyle } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { apiAssetUrl } from '../../../../../../core/config/api.config';
import { IMovie } from '../../../../user-core/user-services/user-movie/movie-interface';
import { MoviesService } from '../../../../user-core/user-services/user-movie/user-movie';

@Component({
  selector: 'app-hero-banner',
  standalone: true,
  imports: [AsyncPipe, NgStyle],
  templateUrl: './hero.html',
  styleUrl: './hero.css'
})
export class HeroBannerComponent {

  private readonly moviesService = inject(MoviesService);
  private readonly router = inject(Router);

  readonly movie$ = this.moviesService.getMovies().pipe(
    map(([movie]) => movie ? { ...movie, moviePosterImageUrl: apiAssetUrl(movie.moviePosterImageUrl) } satisfies IMovie : null),
    catchError((error) => {
      console.error('Hero movie load failed:', error);
      return of(null);
    })
  );

  getHeroStyle(posterUrl: string): Record<string, string> {
    return {
      'background-image': `url("${posterUrl}")`
    };
  }

  navigateToBooking(movieId: number): void {
    this.router.navigate(['/movies', movieId]);
  }
}
