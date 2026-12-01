import { Injectable, inject } from '@angular/core';
import { map, Observable } from 'rxjs';
import { apiAssetUrl } from '../../../../../../core/config/api.config';

import { ApiClientService } from '../../../../../../core/http/api-client.service';
import { MovieDetail } from '../interfaces/movie-detail.interface';

@Injectable({ providedIn: 'root' })
export class MovieDetailService {
  private readonly apiClient = inject(ApiClientService);

  getMovieDetail(movieId: number): Observable<MovieDetail> {
    return this.apiClient.get<MovieDetail>(`/api/movies/${movieId}`).pipe(
      map(movie => ({
        ...movie,
        moviePoster: apiAssetUrl(movie.moviePoster),
        castMembers: movie.castMembers.map(member => ({ ...member, imageUrl: apiAssetUrl(member.imageUrl) })),
        images: movie.images.map(image => ({ ...image, imageUrl: apiAssetUrl(image.imageUrl) })),
      })),
    );
  }
}
