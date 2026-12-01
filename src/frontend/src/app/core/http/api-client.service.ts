import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { EMPTY, expand, map, Observable, reduce } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

type QueryParams = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  constructor(private readonly http: HttpClient) {}

  get<T>(path: string, params?: QueryParams): Observable<T> {
    return this.http.get<T>(`${API_BASE_URL}${path}`, {
      params: this.toHttpParams(params)
    });
  }

  getAllPages<T>(path: string, params: QueryParams = {}): Observable<T[]> {
    const load = (page: number) => this.get<{ items: T[]; totalPages: number }>(
      path, { ...params, page, pageSize: 100 },
    ).pipe(map(response => ({ response, page })));
    return load(1).pipe(
      expand(({ response, page }) => page < response.totalPages ? load(page + 1) : EMPTY),
      reduce((items, { response }) => items.concat(response.items), [] as T[]),
    );
  }

  post<TResponse, TBody>(path: string, body: TBody): Observable<TResponse> {
    return this.http.post<TResponse>(`${API_BASE_URL}${path}`, body);
  }

  put<TResponse, TBody>(path: string, body: TBody): Observable<TResponse> {
    return this.http.put<TResponse>(`${API_BASE_URL}${path}`, body);
  }

  patch<TResponse, TBody>(path: string, body: TBody): Observable<TResponse> {
    return this.http.patch<TResponse>(`${API_BASE_URL}${path}`, body);
  }

  download(path: string, params?: QueryParams): Observable<Blob> {
    return this.http.get(`${API_BASE_URL}${path}`, { params: this.toHttpParams(params), responseType: 'blob' });
  }

  delete<T>(path: string): Observable<T> {
    return this.http.delete<T>(`${API_BASE_URL}${path}`);
  }

  upload<T>(path: string, formData: FormData): Observable<T> {
    return this.http.post<T>(`${API_BASE_URL}${path}`, formData);
  }

  private toHttpParams(params: QueryParams = {}): HttpParams {
    const values = Object.entries(params).filter(([, value]) => value !== null && value !== undefined && value !== '');
    return new HttpParams({ fromObject: Object.fromEntries(values.map(([key, value]) => [key, String(value)])) });
  }
}
