import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import {
  MAX_PHOTO_BYTES,
  PHOTO_TYPES,
  Pet,
  PetsService,
  RecentEntry,
  SPECIES,
  SharedPet,
  Species
} from '../../services/pets.service';
import { formatLongDate, localIsoDate, localeFor, petAge, speciesIcon } from '../../shared/pet-utils';
import { AssignVetsDialog } from '../clinics/assign-vets-dialog';
import { PetAccessDialog } from '../pet-access/pet-access-dialog';

type PatientFilter = 'all' | 'unassigned' | 'mine';

@Component({
  selector: 'app-home-section',
  standalone: true,
  imports: [FormsModule, TranslatePipe, PetAccessDialog, AssignVetsDialog],
  templateUrl: './home.html',
  styleUrl: './sections.css'
})
export class HomeSection implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly petsService = inject(PetsService);
  private readonly router = inject(Router);

  currentLang = 'es';
  currentDateFormatted = '';
  currentDateIso = '';

  readonly pets = signal<Pet[]>([]);
  readonly recentEntries = signal<RecentEntry[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly recentError = signal(false);
  readonly isOwner = computed(() => this.authService.selectedRole() === 'owner');

  readonly speciesOptions = SPECIES;
  readonly isPetModalOpen = signal(false);
  readonly savingPet = signal(false);
  readonly petFormError = signal<string | null>(null);
  petForm = { name: '', species: 'DOG' as Species, breed: '', birthDate: '' };
  maxBirthDate = '';

  readonly photoUrls = signal<Record<string, string>>({});
  readonly uploadingPhotoFor = signal<string | null>(null);
  readonly photoNotice = signal<string | null>(null);
  readonly deletedPet = signal<string | null>(null);
  readonly acceptedPhotoTypes = PHOTO_TYPES.join(',');
  newPetPhoto: File | null = null;
  readonly newPetPhotoPreview = signal<string | null>(null);

  readonly accessPet = signal<Pet | null>(null);
  readonly sharedPets = signal<SharedPet[]>([]);
  readonly assigningPet = signal<SharedPet | null>(null);
  readonly patientFilter = signal<PatientFilter>('all');
  readonly managesClinic = computed(() => this.sharedPets().some((p) => p.assignedVets !== null));
  readonly patientGroups = computed<Record<PatientFilter, SharedPet[]>>(() => ({
    all: this.sharedPets(),
    unassigned: this.sharedPets().filter((p) => p.assignedVets?.length === 0),
    mine: this.sharedPets().filter((p) => p.mine)
  }));
  readonly patientFilters: PatientFilter[] = ['all', 'unassigned', 'mine'];
  readonly visiblePatients = computed(() =>
    this.managesClinic() ? this.patientGroups()[this.patientFilter()] : this.sharedPets()
  );

  private readonly langSub = this.translate.onLangChange.subscribe((event) => {
    this.currentLang = event.lang;
    this.updateFormattedDate();
  });

  ngOnInit(): void {
    this.currentLang = this.translate.getCurrentLang() || 'es';
    this.updateFormattedDate();
    this.deletedPet.set(this.petsService.deletedPetName());
    this.petsService.deletedPetName.set(null);

    if (this.isOwner()) {
      void this.loadData();
    } else {
      void this.loadSharedPets();
    }
  }

  ngOnDestroy(): void {
    this.langSub.unsubscribe();
    this.revokeAll();
    this.clearNewPetPhoto();
  }

  get userName(): string {
    const fullName = this.authService.profile()?.fullName;
    if (fullName) return fullName;
    const user = this.authService.currentUser();
    if (user?.displayName) return user.displayName;
    if (user?.email) return user.email.split('@')[0];
    return '';
  }

  async loadData(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    this.recentError.set(false);

    const [pets, recent] = await Promise.allSettled([
      this.petsService.list(),
      this.petsService.recentEntries()
    ]);

    if (pets.status === 'fulfilled') {
      this.pets.set(pets.value);
      void this.loadPhotos(pets.value);
    } else {
      this.loadError.set(true);
    }

    if (recent.status === 'fulfilled') {
      this.recentEntries.set(recent.value);
    } else {
      this.recentError.set(true);
    }

    this.loading.set(false);
  }

  async loadSharedPets(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const pets = await this.petsService.sharedWithMe();
      this.sharedPets.set(pets);
      void this.loadPhotos(pets);
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async refreshAssignments(): Promise<void> {
    try {
      this.sharedPets.set(await this.petsService.sharedWithMe());
    } catch {
      this.loadError.set(true);
    }
  }

  private async loadPhotos(pets: Pet[]): Promise<void> {
    const entries = await Promise.all(
      pets
        .filter((p) => p.hasPhoto)
        .map(async (p) => {
          try {
            return [p.id, URL.createObjectURL(await this.petsService.photo(p.id))] as const;
          } catch {
            return null;
          }
        })
    );
    this.revokeAll();
    this.photoUrls.set(Object.fromEntries(entries.filter((e) => e !== null)));
  }

  private revokeAll(): void {
    Object.values(this.photoUrls()).forEach((url) => URL.revokeObjectURL(url));
  }

  private photoError(file: File): string | null {
    if (!PHOTO_TYPES.includes(file.type)) return 'dashboard.photo.errorType';
    if (file.size > MAX_PHOTO_BYTES) return 'dashboard.photo.errorSize';
    return null;
  }

  onNewPetPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    const error = this.photoError(file);
    if (error) {
      this.petFormError.set(this.translate.instant(error));
      return;
    }
    this.petFormError.set(null);
    this.clearNewPetPhoto();
    this.newPetPhoto = file;
    this.newPetPhotoPreview.set(URL.createObjectURL(file));
  }

  clearNewPetPhoto(): void {
    const preview = this.newPetPhotoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.newPetPhotoPreview.set(null);
    this.newPetPhoto = null;
  }

  async onCardPhotoSelected(pet: Pet, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.photoNotice.set(null);
    const error = this.photoError(file);
    if (error) {
      this.photoNotice.set(this.translate.instant(error));
      return;
    }

    this.uploadingPhotoFor.set(pet.id);
    try {
      await this.petsService.uploadPhoto(pet.id, file);
      this.pets.update((list) => list.map((p) => (p.id === pet.id ? { ...p, hasPhoto: true } : p)));
      const old = this.photoUrls()[pet.id];
      if (old) URL.revokeObjectURL(old);
      this.photoUrls.update((urls) => ({ ...urls, [pet.id]: URL.createObjectURL(file) }));
    } catch {
      this.photoNotice.set(this.translate.instant('dashboard.photo.errorUpload'));
    } finally {
      this.uploadingPhotoFor.set(null);
    }
  }

  petNames(): string {
    const names = this.pets().map((p) => p.name);
    try {
      return new Intl.ListFormat(this.locale(), { style: 'long', type: 'conjunction' }).format(names);
    } catch {
      return names.join(', ');
    }
  }

  ageOf(pet: Pet): { key: string; count: number } {
    return petAge(pet.birthDate);
  }

  formatDate(iso: string): string {
    return formatLongDate(iso, this.currentLang);
  }

  formatDay(iso: string): string {
    return new Intl.DateTimeFormat(this.locale(), {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC'
    })
      .format(new Date(iso))
      .replace('.', '')
      .toUpperCase();
  }

  openPetModal(): void {
    this.petForm = { name: '', species: 'DOG', breed: '', birthDate: '' };
    this.clearNewPetPhoto();
    this.petFormError.set(null);
    this.maxBirthDate = localIsoDate(new Date());
    this.isPetModalOpen.set(true);
  }

  @HostListener('document:keydown.escape')
  closePetModal(): void {
    if (this.savingPet()) return;
    this.isPetModalOpen.set(false);
    this.clearNewPetPhoto();
  }

  async submitPet(event?: Event): Promise<void> {
    if (event) event.preventDefault();
    this.petFormError.set(null);

    const { name, species, breed, birthDate } = this.petForm;
    if (!name.trim() || !breed.trim() || !birthDate) {
      this.petFormError.set(this.translate.instant('dashboard.petForm.errorRequired'));
      return;
    }

    this.savingPet.set(true);
    this.photoNotice.set(null);
    try {
      const pet = await this.petsService.create({
        name: name.trim(),
        species,
        breed: breed.trim(),
        birthDate
      });

      if (this.newPetPhoto) {
        try {
          await this.petsService.uploadPhoto(pet.id, this.newPetPhoto);
        } catch {
          this.photoNotice.set(this.translate.instant('dashboard.photo.errorAfterCreate'));
        }
      }

      this.isPetModalOpen.set(false);
      this.clearNewPetPhoto();
      await this.loadData();
    } catch (e) {
      const offline = e instanceof HttpErrorResponse && e.status === 0;
      this.petFormError.set(
        this.translate.instant(offline ? 'dashboard.state.offline' : 'dashboard.petForm.errorSave')
      );
    } finally {
      this.savingPet.set(false);
    }
  }

  viewHistory(pet: Pet): void {
    void this.router.navigate(['/pets', pet.id]);
  }

  openFromCard(pet: Pet, event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, label, input, select, textarea')) return;
    if (window.getSelection()?.toString()) return;
    this.viewHistory(pet);
  }

  getPetImage(pet: Pet): string {
    return speciesIcon(pet.species);
  }

  private locale(): string {
    return localeFor(this.currentLang);
  }

  private updateFormattedDate(): void {
    const date = new Date();
    this.currentDateIso = localIsoDate(date);
    try {
      const formatted = new Intl.DateTimeFormat(this.locale(), {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      }).format(date);
      this.currentDateFormatted = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    } catch {
      this.currentDateFormatted = this.currentDateIso;
    }
  }
}
