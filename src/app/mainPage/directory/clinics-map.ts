import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  ViewEncapsulation,
  effect,
  inject,
  input,
  signal,
  viewChild
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import * as L from 'leaflet';
import { DirectoryCenter, Origin } from '../../services/centers.service';
import { formatDistance } from './format-distance';
import { RatingStars } from './rating-stars';

const BARCELONA: L.LatLngTuple = [41.3925, 2.165];
const DEFAULT_ZOOM = 12;
const MAX_FIT_ZOOM = 16;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>';
const LEAFLET_ATTRIBUTION =
  '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>';
const PIN_SVG =
  '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">' +
  '<path class="cm-pin-shape" d="M15 1.5C7.5 1.5 1.5 7.5 1.5 15c0 9.8 13.5 23 13.5 23s13.5-13.2 13.5-23c0-7.5-6-13.5-13.5-13.5z"/>' +
  '<path class="cm-pin-cross" d="M15 9.5v11M9.5 15h11"/></svg>';

@Component({
  selector: 'app-clinics-map',
  standalone: true,
  imports: [RouterLink, TranslatePipe, RatingStars],
  templateUrl: './clinics-map.html',
  styleUrl: './clinics-map.css',
  encapsulation: ViewEncapsulation.None
})
export class ClinicsMap implements AfterViewInit, OnDestroy {
  private readonly translate = inject(TranslateService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  readonly centers = input.required<DirectoryCenter[]>();
  readonly origin = input<Origin | null>(null);
  readonly radiusKm = input(0);

  readonly selected = signal<DirectoryCenter | null>(null);

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private readonly popupContent = viewChild.required<ElementRef<HTMLElement>>('popupContent');
  private readonly map = signal<L.Map | null>(null);
  private readonly markers = L.layerGroup();
  private readonly area = L.layerGroup();
  private popup: L.Popup | null = null;

  constructor() {
    effect(() => {
      const map = this.map();
      const centers = this.centers();
      const origin = this.origin();
      const radiusKm = this.radiusKm();
      if (map) this.draw(map, centers, origin, radiusKm);
    });
  }

  ngAfterViewInit(): void {
    const map = L.map(this.canvas().nativeElement, { zoomControl: false }).setView(BARCELONA, DEFAULT_ZOOM);
    map.attributionControl.setPrefix(LEAFLET_ATTRIBUTION);
    L.control
      .zoom({
        zoomInTitle: this.translate.instant('dashboard.directory.map.zoomIn'),
        zoomOutTitle: this.translate.instant('dashboard.directory.map.zoomOut')
      })
      .addTo(map);
    L.tileLayer(TILE_URL, { maxZoom: 19, attribution: TILE_ATTRIBUTION }).addTo(map);
    this.area.addTo(map);
    this.markers.addTo(map);
    this.popup = L.popup({ offset: [0, -32], minWidth: 220, maxWidth: 260, className: 'cm-popup' }).setContent(
      this.popupContent().nativeElement
    );
    this.map.set(map);
  }

  ngOnDestroy(): void {
    this.map()?.remove();
  }

  closePopup(): void {
    this.map()?.closePopup();
  }

  distance(km: number): string {
    return formatDistance(km, this.translate.getCurrentLang() || 'es');
  }

  private draw(map: L.Map, centers: DirectoryCenter[], origin: Origin | null, radiusKm: number): void {
    map.closePopup();
    this.markers.clearLayers();
    this.area.clearLayers();

    for (const center of centers) {
      L.marker([center.latitude, center.longitude], {
        title: center.name,
        riseOnHover: true,
        icon: L.divIcon({
          className: center.claimed ? 'cm-pin cm-pin-member' : 'cm-pin',
          html: PIN_SVG,
          iconSize: [30, 40],
          iconAnchor: [15, 39]
        })
      })
        .on('click', () => this.open(map, center))
        .on('keypress', (event: L.LeafletKeyboardEvent) => {
          if (event.originalEvent.key !== 'Enter' && event.originalEvent.key !== ' ') return;
          event.originalEvent.preventDefault();
          this.open(map, center);
        })
        .addTo(this.markers);
    }

    const points = centers.map((c) => L.latLng(c.latitude, c.longitude));
    let bounds = L.latLngBounds(points);
    if (origin) {
      const here = L.latLng(origin.lat, origin.lng);
      L.circle(here, { radius: radiusKm * 1000, className: 'cm-radius', interactive: false }).addTo(this.area);
      L.circleMarker(here, { radius: 8, className: 'cm-here', interactive: false }).addTo(this.area);
      bounds = here.toBounds(radiusKm * 2000);
    }
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: MAX_FIT_ZOOM });
    }
  }

  private open(map: L.Map, center: DirectoryCenter): void {
    this.selected.set(center);
    this.changeDetector.detectChanges();
    this.popup!.setLatLng([center.latitude, center.longitude]).openOn(map);
    this.popup!.getElement()
      ?.querySelector('.leaflet-popup-close-button')
      ?.setAttribute('aria-label', this.translate.instant('dashboard.directory.map.close'));
  }
}
