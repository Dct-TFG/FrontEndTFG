import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api.config';

export type Species = 'DOG' | 'CAT' | 'BIRD' | 'SMALL_MAMMAL' | 'OTHER';
export const SPECIES: Species[] = ['DOG', 'CAT', 'BIRD', 'SMALL_MAMMAL', 'OTHER'];

export type EntryType =
  'DIAGNOSIS' | 'TREATMENT' | 'VACCINATION' | 'VISIT' | 'LAB_RESULT' | 'IMAGING';
export const ENTRY_TYPES: EntryType[] = [
  'VISIT',
  'DIAGNOSIS',
  'TREATMENT',
  'VACCINATION',
  'LAB_RESULT',
  'IMAGING',
];

export type AccessLevel = 'OWNER' | 'EDIT' | 'VIEW';

export type Sex = 'MALE' | 'FEMALE';
export const SEXES: Sex[] = ['MALE', 'FEMALE'];

export type TestResult = 'NOT_TESTED' | 'NEGATIVE' | 'POSITIVE';
export const TEST_RESULTS: TestResult[] = ['NOT_TESTED', 'NEGATIVE', 'POSITIVE'];

export type DogSize = 'TOY' | 'SMALL' | 'MEDIUM' | 'LARGE' | 'GIANT';
export const DOG_SIZES: DogSize[] = ['TOY', 'SMALL', 'MEDIUM', 'LARGE', 'GIANT'];

export type CatLifestyle = 'INDOOR' | 'OUTDOOR' | 'MIXED';
export const CAT_LIFESTYLES: CatLifestyle[] = ['INDOOR', 'OUTDOOR', 'MIXED'];

export interface DogProfile {
  species: 'DOG';
  size: DogSize | null;
  potentiallyDangerous: boolean;
  leishmaniaStatus: TestResult;
  leishmaniaTestDate: string | null;
}

export interface CatProfile {
  species: 'CAT';
  lifestyle: CatLifestyle | null;
  felvStatus: TestResult;
  felvTestDate: string | null;
  fivStatus: TestResult;
  fivTestDate: string | null;
}

export type SpeciesProfile = DogProfile | CatProfile;

export interface Pet {
  id: string;
  ownerId: string;
  name: string;
  species: Species;
  breed: string;
  birthDate: string;
  sex: Sex | null;
  neutered: boolean | null;
  microchip: string | null;
  lastEntryDate: string | null;
  hasPhoto: boolean;
}

export interface SharedPet extends Pet {
  accessLevel: 'EDIT' | 'VIEW';
  ownerName: string;
  mine: boolean;
  assignedVets: string[] | null;
}

export interface PetDetail extends Omit<Pet, 'lastEntryDate'> {
  accessLevel: AccessLevel;
  ownerName: string | null;
  speciesProfile: SpeciesProfile | null;
}

export interface PetBasicsPayload {
  sex?: Sex | null;
  neutered?: boolean | null;
  microchip?: string | null;
}

export type DogProfilePayload = Partial<Omit<DogProfile, 'species'>>;
export type CatProfilePayload = Partial<Omit<CatProfile, 'species'>>;

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export const ATTACHMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_ENTRY = 5;

export interface RecentEntry {
  id: string;
  type: EntryType;
  date: string;
  title: string;
  description: string;
  petId: string;
  petName: string;
  veterinarianName: string | null;
  centerName: string | null;
}

export interface EntryAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  addedByName?: string | null;
}

export interface ClinicalEntry {
  id: string;
  type: EntryType;
  date: string;
  title: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  veterinarianName: string | null;
  centerName: string | null;
  modifiedByName: string | null;
  modifiedAt: string | null;
  revisionCount: number;
  canEdit: boolean;
  attachments: EntryAttachment[];
}

export interface EntryVersion {
  id: string;
  type: EntryType;
  date: string;
  title: string;
  description: string;
  writtenByName: string | null;
  writtenAt: string;
}

export interface CreateEntryPayload {
  type: EntryType;
  date: string;
  title: string;
  description: string;
}

export interface UpdateEntryPayload extends CreateEntryPayload {
  updatedAt: string;
}

export interface CreatePetPayload {
  name: string;
  species: Species;
  breed: string;
  birthDate: string;
}

@Injectable({
  providedIn: 'root',
})
export class PetsService {
  private readonly http = inject(HttpClient);

  readonly deletedPetName = signal<string | null>(null);

  list(): Promise<Pet[]> {
    return firstValueFrom(this.http.get<Pet[]>(`${API_URL}/pets`));
  }

  sharedWithMe(): Promise<SharedPet[]> {
    return firstValueFrom(this.http.get<SharedPet[]>(`${API_URL}/pets/shared-with-me`));
  }

  get(petId: string): Promise<PetDetail> {
    return firstValueFrom(this.http.get<PetDetail>(`${API_URL}/pets/${petId}`));
  }

  updateBasics(petId: string, payload: PetBasicsPayload): Promise<PetDetail> {
    return firstValueFrom(this.http.patch<PetDetail>(`${API_URL}/pets/${petId}`, payload));
  }

  updateDogProfile(petId: string, payload: DogProfilePayload): Promise<PetDetail> {
    return firstValueFrom(
      this.http.patch<PetDetail>(`${API_URL}/pets/${petId}/dog-profile`, payload),
    );
  }

  updateCatProfile(petId: string, payload: CatProfilePayload): Promise<PetDetail> {
    return firstValueFrom(
      this.http.patch<PetDetail>(`${API_URL}/pets/${petId}/cat-profile`, payload),
    );
  }

  recentEntries(): Promise<RecentEntry[]> {
    return firstValueFrom(this.http.get<RecentEntry[]>(`${API_URL}/pets/recent-entries`));
  }

  remove(petId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${API_URL}/pets/${petId}`));
  }

  create(payload: CreatePetPayload): Promise<Pet> {
    return firstValueFrom(this.http.post<Pet>(`${API_URL}/pets`, payload));
  }

  uploadPhoto(petId: string, file: File): Promise<{ hasPhoto: boolean }> {
    const body = new FormData();
    body.append('photo', file);
    return firstValueFrom(
      this.http.put<{ hasPhoto: boolean }>(`${API_URL}/pets/${petId}/photo`, body),
    );
  }

  photo(petId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${API_URL}/pets/${petId}/photo`, { responseType: 'blob' }),
    );
  }

  entries(petId: string): Promise<ClinicalEntry[]> {
    return firstValueFrom(this.http.get<ClinicalEntry[]>(`${API_URL}/pets/${petId}/entries`));
  }

  createEntry(petId: string, payload: CreateEntryPayload): Promise<ClinicalEntry> {
    return firstValueFrom(
      this.http.post<ClinicalEntry>(`${API_URL}/pets/${petId}/entries`, payload),
    );
  }

  updateEntry(entryId: string, payload: UpdateEntryPayload): Promise<ClinicalEntry> {
    return firstValueFrom(this.http.patch<ClinicalEntry>(`${API_URL}/entries/${entryId}`, payload));
  }

  entryVersions(entryId: string): Promise<EntryVersion[]> {
    return firstValueFrom(this.http.get<EntryVersion[]>(`${API_URL}/entries/${entryId}/revisions`));
  }

  uploadAttachment(entryId: string, file: File): Promise<EntryAttachment> {
    const body = new FormData();
    body.append('file', file);
    return firstValueFrom(
      this.http.post<EntryAttachment>(`${API_URL}/entries/${entryId}/attachments`, body),
    );
  }

  attachment(entryId: string, attachmentId: string): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${API_URL}/entries/${entryId}/attachments/${attachmentId}`, {
        responseType: 'blob',
      }),
    );
  }
}
