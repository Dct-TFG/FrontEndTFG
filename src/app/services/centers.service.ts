import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api.config';

export const SPECIALTIES = [
  'GENERAL_MEDICINE',
  'VACCINATION',
  'SURGERY',
  'EMERGENCY',
  'DERMATOLOGY',
  'CARDIOLOGY',
  'OPHTHALMOLOGY',
  'TRAUMATOLOGY',
  'DENTISTRY',
  'DIAGNOSTIC_IMAGING',
  'FELINE_MEDICINE',
  'EXOTICS'
] as const;
export type Specialty = (typeof SPECIALTIES)[number];

export const RADIUS_OPTIONS_KM = [1, 2, 5, 10, 25] as const;

export type CenterSort = 'name' | 'distance' | 'rating';

export type DirectoryView = 'list' | 'map';

export interface CenterSummary {
  id: string;
  name: string;
  address: string;
  claimed: boolean;
}

export interface RatingSummary {
  average: number | null;
  count: number;
}

export interface DirectoryCenter extends CenterSummary {
  latitude: number;
  longitude: number;
  specialties: Specialty[];
  phone: string | null;
  website: string | null;
  rating: RatingSummary;
  distanceKm: number | null;
}

export interface CenterReview {
  author: string;
  rating: number;
  comment: string;
  date: string;
}

export interface CenterDetail extends Omit<DirectoryCenter, 'distanceKm'> {
  email: string | null;
  entityId: string;
  veterinarians: { fullName: string; specialty: string; isAdmin: boolean }[];
  reviews: CenterReview[];
}

export interface MyReview {
  rating: number;
  comment: string;
  date: string;
}

export interface CenterUpdate {
  specialties?: Specialty[];
  phone?: string | null;
  website?: string | null;
  email?: string | null;
}

export interface Origin {
  lat: number;
  lng: number;
}

export interface DirectoryFilters {
  q: string;
  specialty: Specialty | '';
  origin: Origin | null;
  radiusKm: number;
  onlyMembers: boolean;
  minRating: number;
  sort: CenterSort;
}

export const DEFAULT_FILTERS: DirectoryFilters = {
  q: '',
  specialty: '',
  origin: null,
  radiusKm: 5,
  onlyMembers: false,
  minRating: 0,
  sort: 'name'
};

@Injectable({
  providedIn: 'root'
})
export class CentersService {
  private readonly http = inject(HttpClient);
  private cache: Promise<CenterSummary[]> | null = null;

  readonly directoryFilters = signal<DirectoryFilters>(DEFAULT_FILTERS);
  readonly directoryView = signal<DirectoryView>('list');

  invalidate(): void {
    this.cache = null;
  }

  list(): Promise<CenterSummary[]> {
    if (!this.cache) {
      this.cache = firstValueFrom(this.http.get<CenterSummary[]>(`${API_URL}/centers`)).catch((e) => {
        this.cache = null;
        throw e;
      });
    }
    return this.cache;
  }

  search(filters: DirectoryFilters): Promise<DirectoryCenter[]> {
    let params = new HttpParams().set('sort', filters.sort);
    if (filters.q.trim()) params = params.set('q', filters.q.trim());
    if (filters.specialty) params = params.set('specialty', filters.specialty);
    if (filters.onlyMembers) params = params.set('onlyMembers', 'true');
    if (filters.minRating > 0) params = params.set('minRating', filters.minRating);
    if (filters.origin) {
      params = params
        .set('lat', filters.origin.lat)
        .set('lng', filters.origin.lng)
        .set('radiusKm', filters.radiusKm);
    }
    return firstValueFrom(this.http.get<DirectoryCenter[]>(`${API_URL}/centers`, { params }));
  }

  detail(centerId: string): Promise<CenterDetail> {
    return firstValueFrom(this.http.get<CenterDetail>(`${API_URL}/centers/${centerId}`));
  }

  update(centerId: string, body: CenterUpdate): Promise<CenterDetail> {
    return firstValueFrom(this.http.patch<CenterDetail>(`${API_URL}/centers/${centerId}`, body));
  }

  myReview(centerId: string): Promise<{ canReview: boolean; review: MyReview | null }> {
    return firstValueFrom(
      this.http.get<{ canReview: boolean; review: MyReview | null }>(`${API_URL}/centers/${centerId}/reviews/mine`)
    );
  }

  saveReview(centerId: string, rating: number, comment: string): Promise<MyReview> {
    return firstValueFrom(
      this.http.put<MyReview>(`${API_URL}/centers/${centerId}/reviews/mine`, { rating, comment })
    );
  }

  deleteReview(centerId: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${API_URL}/centers/${centerId}/reviews/mine`));
  }
}
