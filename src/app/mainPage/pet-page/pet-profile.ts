import { Component, computed, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  CAT_LIFESTYLES,
  CatLifestyle,
  DOG_SIZES,
  DogSize,
  PetBasicsPayload,
  PetDetail,
  PetsService,
  SEXES,
  Sex,
  SpeciesProfile,
  TEST_RESULTS,
  TestResult,
} from '../../services/pets.service';
import { formatLongDate, localIsoDate } from '../../shared/pet-utils';

type TestKey = 'leishmania' | 'felv' | 'fiv';

interface TestRecord {
  key: TestKey;
  status: TestResult;
  date: string | null;
}

interface ProfileForm {
  sex: Sex | '';
  neutered: 'yes' | 'no' | '';
  microchip: string;
  size: DogSize | '';
  potentiallyDangerous: boolean;
  lifestyle: CatLifestyle | '';
  tests: { key: TestKey; status: TestResult; date: string }[];
}

function testsOf(profile: SpeciesProfile | null): TestRecord[] {
  if (profile?.species === 'DOG') {
    return [
      { key: 'leishmania', status: profile.leishmaniaStatus, date: profile.leishmaniaTestDate },
    ];
  }
  if (profile?.species === 'CAT') {
    return [
      { key: 'felv', status: profile.felvStatus, date: profile.felvTestDate },
      { key: 'fiv', status: profile.fivStatus, date: profile.fivTestDate },
    ];
  }
  return [];
}

function dayOf(date: string | null): string | null {
  return date ? date.slice(0, 10) : null;
}

@Component({
  selector: 'app-pet-profile',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './pet-profile.html',
  styleUrls: ['./pet-page.css', './pet-profile.css'],
})
export class PetProfileCard {
  private readonly petsService = inject(PetsService);
  private readonly translate = inject(TranslateService);

  readonly pet = input.required<PetDetail>();
  readonly updated = output<PetDetail>();

  readonly canEdit = computed(() => this.pet().accessLevel !== 'VIEW');
  readonly canRecordTests = computed(() => this.pet().accessLevel === 'EDIT');
  readonly tests = computed(() => testsOf(this.pet().speciesProfile));

  readonly editing = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly saved = signal(false);

  readonly sexes = SEXES;
  readonly sizes = DOG_SIZES;
  readonly lifestyles = CAT_LIFESTYLES;
  readonly results = TEST_RESULTS;

  form: ProfileForm = this.formFrom(null);
  maxDate = '';

  get lang(): string {
    return this.translate.getCurrentLang() || 'es';
  }

  date(iso: string): string {
    return formatLongDate(iso, this.lang);
  }

  neutered(value: boolean | null): string {
    if (value === null) return 'dashboard.profile.unknown';
    return value ? 'dashboard.profile.yes' : 'dashboard.profile.no';
  }

  open(): void {
    this.form = this.formFrom(this.pet());
    this.maxDate = localIsoDate(new Date());
    this.error.set(null);
    this.saved.set(false);
    this.editing.set(true);
  }

  cancel(): void {
    if (!this.saving()) this.editing.set(false);
  }

  private formFrom(pet: PetDetail | null): ProfileForm {
    const profile = pet?.speciesProfile ?? null;
    return {
      sex: pet?.sex ?? '',
      neutered: pet?.neutered == null ? '' : pet.neutered ? 'yes' : 'no',
      microchip: pet?.microchip ?? '',
      size: profile?.species === 'DOG' ? (profile.size ?? '') : '',
      potentiallyDangerous: profile?.species === 'DOG' && profile.potentiallyDangerous,
      lifestyle: profile?.species === 'CAT' ? (profile.lifestyle ?? '') : '',
      tests: testsOf(profile).map((t) => ({
        key: t.key,
        status: t.status,
        date: dayOf(t.date) ?? '',
      })),
    };
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.error.set(null);
    const pet = this.pet();

    const microchip = this.form.microchip.replace(/\s+/g, '');
    if (microchip && !/^\d{15}$/.test(microchip)) {
      this.error.set(this.translate.instant('dashboard.profile.errorMicrochip'));
      return;
    }
    const birth = pet.birthDate.slice(0, 10);
    const dated = this.canRecordTests()
      ? this.form.tests.filter((t) => t.status !== 'NOT_TESTED' && t.date)
      : [];
    if (dated.some((t) => t.date > this.maxDate)) {
      this.error.set(this.translate.instant('dashboard.profile.errorTestFuture'));
      return;
    }
    if (dated.some((t) => t.date < birth)) {
      this.error.set(this.translate.instant('dashboard.profile.errorTestBeforeBirth'));
      return;
    }

    const basics = this.basicsChanges(pet, microchip || null);
    const profile = this.profileChanges(pet);

    let latest: PetDetail | null = null;
    this.saving.set(true);
    try {
      if (Object.keys(basics).length > 0) {
        latest = await this.petsService.updateBasics(pet.id, basics);
      }
      if (profile && Object.keys(profile.payload).length > 0) {
        latest =
          profile.species === 'DOG'
            ? await this.petsService.updateDogProfile(pet.id, profile.payload)
            : await this.petsService.updateCatProfile(pet.id, profile.payload);
      }
      this.editing.set(false);
      if (latest) {
        this.updated.emit(latest);
        this.saved.set(true);
      }
    } catch (e) {
      if (latest) this.updated.emit(latest);
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.error.set(this.translate.instant(this.errorKey(status)));
    } finally {
      this.saving.set(false);
    }
  }

  private basicsChanges(pet: PetDetail, microchip: string | null): PetBasicsPayload {
    const changes: PetBasicsPayload = {};
    const sex = this.form.sex || null;
    const neutered = this.form.neutered === '' ? null : this.form.neutered === 'yes';
    if (sex !== pet.sex) changes.sex = sex;
    if (neutered !== pet.neutered) changes.neutered = neutered;
    if (microchip !== pet.microchip) changes.microchip = microchip;
    return changes;
  }

  private profileChanges(pet: PetDetail) {
    const profile = pet.speciesProfile;
    if (!profile) return null;

    const tests: Record<string, string | null> = {};
    if (this.canRecordTests()) {
      const current = testsOf(profile);
      for (const t of this.form.tests) {
        const before = current.find((c) => c.key === t.key);
        const date = t.status === 'NOT_TESTED' ? null : t.date || null;
        if (t.status !== before?.status) tests[`${t.key}Status`] = t.status;
        if (date !== dayOf(before?.date ?? null)) tests[`${t.key}TestDate`] = date;
      }
    }

    if (profile.species === 'DOG') {
      const size = this.form.size || null;
      return {
        species: 'DOG' as const,
        payload: {
          ...(size !== profile.size ? { size: size as DogSize | null } : {}),
          ...(this.form.potentiallyDangerous !== profile.potentiallyDangerous
            ? { potentiallyDangerous: this.form.potentiallyDangerous }
            : {}),
          ...tests,
        },
      };
    }
    const lifestyle = this.form.lifestyle || null;
    return {
      species: 'CAT' as const,
      payload: {
        ...(lifestyle !== profile.lifestyle ? { lifestyle: lifestyle as CatLifestyle | null } : {}),
        ...tests,
      },
    };
  }

  private errorKey(status: number): string {
    if (status === 0) return 'dashboard.state.offline';
    if (status === 409) return 'dashboard.profile.errorMicrochipTaken';
    if (status === 403) return 'dashboard.profile.errorForbidden';
    return 'dashboard.profile.errorSave';
  }
}
