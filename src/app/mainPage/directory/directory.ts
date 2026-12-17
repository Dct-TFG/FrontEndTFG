import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  CenterSort,
  CentersService,
  DEFAULT_FILTERS,
  DirectoryCenter,
  DirectoryFilters,
  RADIUS_OPTIONS_KM,
  SPECIALTIES
} from '../../services/centers.service';
import { ClinicsMap } from './clinics-map';
import { formatDistance } from './format-distance';
import { RatingStars } from './rating-stars';

type GeoError = 'denied' | 'unavailable' | 'unsupported';

const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-directory-section',
  standalone: true,
  imports: [RouterLink, TranslatePipe, RatingStars, ClinicsMap],
  templateUrl: './directory.html',
  styleUrls: ['../sections/sections.css', './directory.css']
})
export class DirectorySection implements OnInit, OnDestroy {
  private readonly centersService = inject(CentersService);
  private readonly translate = inject(TranslateService);

  readonly specialties = SPECIALTIES;
  readonly radiusOptions = RADIUS_OPTIONS_KM;
  readonly ratingOptions = [3, 4] as const;

  readonly filters = this.centersService.directoryFilters;
  readonly view = this.centersService.directoryView;
  readonly results = signal<DirectoryCenter[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<'offline' | 'generic' | null>(null);
  readonly locating = signal(false);
  readonly geoError = signal<GeoError | null>(null);

  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private requestId = 0;

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
  }

  get hasActiveFilters(): boolean {
    const f = this.filters();
    return f.q.trim() !== '' || f.specialty !== '' || f.onlyMembers || f.minRating > 0 || f.origin !== null;
  }

  async load(): Promise<void> {
    clearTimeout(this.searchTimer);
    const id = ++this.requestId;
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const results = await this.centersService.search(this.filters());
      if (id !== this.requestId) return;
      this.results.set(results);
    } catch (e) {
      if (id !== this.requestId) return;
      this.loadError.set(e instanceof HttpErrorResponse && e.status === 0 ? 'offline' : 'generic');
    } finally {
      if (id === this.requestId) this.loading.set(false);
    }
  }

  private apply(patch: Partial<DirectoryFilters>): void {
    this.filters.update((f) => ({ ...f, ...patch }));
    void this.load();
  }

  onQueryInput(event: Event): void {
    const q = (event.target as HTMLInputElement).value;
    this.filters.update((f) => ({ ...f, q }));
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(), SEARCH_DEBOUNCE_MS);
  }

  onSpecialty(event: Event): void {
    this.apply({ specialty: (event.target as HTMLSelectElement).value as DirectoryFilters['specialty'] });
  }

  onMinRating(event: Event): void {
    this.apply({ minRating: Number((event.target as HTMLSelectElement).value) });
  }

  onSort(event: Event): void {
    this.apply({ sort: (event.target as HTMLSelectElement).value as CenterSort });
  }

  onRadius(event: Event): void {
    this.apply({ radiusKm: Number((event.target as HTMLSelectElement).value) });
  }

  onOnlyMembers(event: Event): void {
    this.apply({ onlyMembers: (event.target as HTMLInputElement).checked });
  }

  useMyLocation(): void {
    this.geoError.set(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.geoError.set('unsupported');
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.locating.set(false);
        this.apply({
          origin: { lat: position.coords.latitude, lng: position.coords.longitude },
          sort: 'distance'
        });
      },
      (error) => {
        this.locating.set(false);
        this.geoError.set(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  clearLocation(): void {
    this.geoError.set(null);
    const sort = this.filters().sort === 'distance' ? 'name' : this.filters().sort;
    this.apply({ origin: null, sort });
  }

  resetFilters(): void {
    this.geoError.set(null);
    this.apply({ ...DEFAULT_FILTERS });
  }

  formatDistance(km: number): string {
    return formatDistance(km, this.translate.getCurrentLang() || 'es');
  }
}
