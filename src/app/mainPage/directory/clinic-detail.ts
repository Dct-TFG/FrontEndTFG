import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import { CenterDetail, CentersService, CenterUpdate, MyReview, SPECIALTIES, Specialty } from '../../services/centers.service';
import { ClinicsService } from '../../services/clinics.service';
import { PermissionLevel, PermissionsService } from '../../services/permissions.service';
import { Pet, PetsService } from '../../services/pets.service';
import { localeFor } from '../../shared/pet-utils';
import { RatingStars } from './rating-stars';

type Feedback = { type: 'success' | 'error'; key: string };

const MAX_COMMENT = 1000;

@Component({
  selector: 'app-clinic-detail',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslatePipe, RatingStars],
  templateUrl: './clinic-detail.html',
  styleUrls: ['../sections/sections.css', './directory.css', './clinic-detail.css']
})
export class ClinicDetail {
  private readonly centersService = inject(CentersService);
  private readonly clinicsService = inject(ClinicsService);
  private readonly permissionsService = inject(PermissionsService);
  private readonly petsService = inject(PetsService);
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);

  readonly centerId = input.required<string>();

  readonly specialties = SPECIALTIES;
  readonly stars = [1, 2, 3, 4, 5] as const;
  readonly maxComment = MAX_COMMENT;

  readonly center = signal<CenterDetail | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<'notFound' | 'offline' | 'generic' | null>(null);

  readonly isOwner = computed(() => this.authService.profile()?.role === 'OWNER');
  readonly isClinicAdmin = computed(() =>
    this.clinicsService
      .activeMemberships()
      .some((m) => m.role === 'ADMIN' && m.center.id === this.centerId())
  );

  readonly canReview = signal(false);
  readonly myReview = signal<MyReview | null>(null);
  readonly reviewOpen = signal(false);
  readonly savingReview = signal(false);
  readonly reviewFeedback = signal<Feedback | null>(null);
  reviewForm = { rating: 0, comment: '' };

  readonly pets = signal<Pet[]>([]);
  readonly granting = signal(false);
  readonly accessFeedback = signal<Feedback | null>(null);
  accessForm = { petId: '', level: 'VIEW' as PermissionLevel };

  readonly editing = signal(false);
  readonly savingEdit = signal(false);
  readonly editFeedback = signal<Feedback | null>(null);
  editForm = { specialties: new Set<Specialty>(), phone: '', website: '', email: '' };

  constructor() {
    effect(() => {
      this.centerId();
      untracked(() => void this.load());
    });
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.editing.set(false);
    this.reviewOpen.set(false);
    try {
      this.center.set(await this.centersService.detail(this.centerId()));
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.loadError.set(status === 404 || status === 400 ? 'notFound' : status === 0 ? 'offline' : 'generic');
      return;
    } finally {
      this.loading.set(false);
    }

    if (this.isOwner()) {
      void this.loadOwnerData();
    } else if (this.clinicsService.mine() === null) {
      this.clinicsService.refreshMine().catch(() => undefined);
    }
  }

  private async loadOwnerData(): Promise<void> {
    const [mine, pets] = await Promise.allSettled([
      this.centersService.myReview(this.centerId()),
      this.petsService.list()
    ]);
    if (mine.status === 'fulfilled') {
      this.canReview.set(mine.value.canReview);
      this.myReview.set(mine.value.review);
    }
    if (pets.status === 'fulfilled') {
      this.pets.set(pets.value);
      if (!this.accessForm.petId && pets.value.length > 0) {
        this.accessForm.petId = pets.value[0].id;
      }
    }
  }

  websiteLabel(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }

  mapUrl(c: CenterDetail): string {
    return `https://www.openstreetmap.org/?mlat=${c.latitude}&mlon=${c.longitude}#map=18/${c.latitude}/${c.longitude}`;
  }

  formatDate(iso: string): string {
    return new Intl.DateTimeFormat(localeFor(this.translate.getCurrentLang() || 'es'), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(iso));
  }

  openReview(): void {
    const mine = this.myReview();
    this.reviewForm = { rating: mine?.rating ?? 0, comment: mine?.comment ?? '' };
    this.reviewFeedback.set(null);
    this.reviewOpen.set(true);
  }

  async saveReview(event: Event): Promise<void> {
    event.preventDefault();
    if (this.reviewForm.rating < 1) {
      this.reviewFeedback.set({ type: 'error', key: 'dashboard.clinicDetail.reviewPickRating' });
      return;
    }
    this.savingReview.set(true);
    this.reviewFeedback.set(null);
    try {
      const review = await this.centersService.saveReview(
        this.centerId(),
        this.reviewForm.rating,
        this.reviewForm.comment.trim()
      );
      this.myReview.set(review);
      this.reviewOpen.set(false);
      this.reviewFeedback.set({ type: 'success', key: 'dashboard.clinicDetail.reviewSaved' });
      await this.refreshCenter();
    } catch (e) {
      this.reviewFeedback.set({ type: 'error', key: this.errorKey(e, 'dashboard.clinicDetail.reviewError') });
    } finally {
      this.savingReview.set(false);
    }
  }

  async deleteReview(): Promise<void> {
    this.savingReview.set(true);
    this.reviewFeedback.set(null);
    try {
      await this.centersService.deleteReview(this.centerId());
      this.myReview.set(null);
      this.reviewOpen.set(false);
      this.reviewFeedback.set({ type: 'success', key: 'dashboard.clinicDetail.reviewDeleted' });
      await this.refreshCenter();
    } catch (e) {
      this.reviewFeedback.set({ type: 'error', key: this.errorKey(e, 'dashboard.clinicDetail.reviewError') });
    } finally {
      this.savingReview.set(false);
    }
  }

  async grantAccess(event: Event): Promise<void> {
    event.preventDefault();
    const center = this.center();
    if (!center || !this.accessForm.petId) return;
    this.granting.set(true);
    this.accessFeedback.set(null);
    try {
      await this.permissionsService.grant(this.accessForm.petId, center.entityId, this.accessForm.level);
      this.accessFeedback.set({ type: 'success', key: 'dashboard.clinicDetail.accessGranted' });
      this.canReview.set(true);
    } catch (e) {
      this.accessFeedback.set({ type: 'error', key: this.errorKey(e, 'dashboard.clinicDetail.accessError') });
    } finally {
      this.granting.set(false);
    }
  }

  startEditing(): void {
    const c = this.center();
    if (!c) return;
    this.editForm = {
      specialties: new Set(c.specialties),
      phone: c.phone ?? '',
      website: c.website ?? '',
      email: c.email ?? ''
    };
    this.editFeedback.set(null);
    this.editing.set(true);
  }

  toggleSpecialty(s: Specialty): void {
    if (this.editForm.specialties.has(s)) {
      this.editForm.specialties.delete(s);
    } else {
      this.editForm.specialties.add(s);
    }
  }

  async saveEdit(event: Event): Promise<void> {
    event.preventDefault();
    const c = this.center();
    if (!c) return;

    const body: CenterUpdate = {};
    const specialties = SPECIALTIES.filter((s) => this.editForm.specialties.has(s));
    if (specialties.join() !== [...c.specialties].sort(this.bySpecialtyOrder).join()) {
      body.specialties = specialties;
    }
    for (const field of ['phone', 'website', 'email'] as const) {
      const value = this.editForm[field].trim();
      if (value !== (c[field] ?? '')) body[field] = value || null;
    }

    if (Object.keys(body).length === 0) {
      this.editing.set(false);
      return;
    }

    this.savingEdit.set(true);
    this.editFeedback.set(null);
    try {
      this.center.set(await this.centersService.update(c.id, body));
      this.editing.set(false);
      this.editFeedback.set({ type: 'success', key: 'dashboard.clinicDetail.editSaved' });
    } catch (e) {
      const invalid = e instanceof HttpErrorResponse && e.status === 400;
      this.editFeedback.set({
        type: 'error',
        key: invalid ? 'dashboard.clinicDetail.editInvalid' : this.errorKey(e, 'dashboard.clinicDetail.editError')
      });
    } finally {
      this.savingEdit.set(false);
    }
  }

  private readonly bySpecialtyOrder = (a: Specialty, b: Specialty) =>
    SPECIALTIES.indexOf(a) - SPECIALTIES.indexOf(b);

  private async refreshCenter(): Promise<void> {
    try {
      this.center.set(await this.centersService.detail(this.centerId()));
    } catch {
      return;
    }
  }

  private errorKey(e: unknown, fallback: string): string {
    if (e instanceof HttpErrorResponse && e.status === 0) return 'dashboard.state.offline';
    if (e instanceof HttpErrorResponse && e.status === 403) return 'dashboard.clinicDetail.forbidden';
    return fallback;
  }
}
