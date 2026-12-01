import { Injectable, inject } from '@angular/core';
import { forkJoin, map, Observable, of } from 'rxjs';
import { ApiClientService } from '../../../../../core/http/api-client.service';

@Injectable({ providedIn: 'root' })
export class MovieMediaService {
  private readonly api = inject(ApiClientService);

  upload(file: File): Observable<string> {
    const data = new FormData();
    data.append('file', file);
    return this.api.upload<{ url: string }>('/api/admin/media/upload', data).pipe(
      map(response => response.url),
    );
  }

  uploadMany(files: File[]): Observable<string[]> {
    return files.length ? forkJoin(files.map(file => this.upload(file))) : of([]);
  }
}
