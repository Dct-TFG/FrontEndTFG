import {
  Component,
  ElementRef,
  Injector,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  signal
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  ATTACHMENT_TYPES,
  ClinicalEntry,
  ENTRY_TYPES,
  EntryAttachment,
  EntryType,
  EntryVersion,
  MAX_ATTACHMENTS_PER_ENTRY,
  MAX_ATTACHMENT_BYTES,
  PetDetail,
  PetsService
} from '../../services/pets.service';
import { ChatService } from '../../services/chat.service';
import { formatDateTime, formatLongDate, localIsoDate, petAge, speciesIcon } from '../../shared/pet-utils';
import { PetAccessDialog } from '../pet-access/pet-access-dialog';
import { DeletePetDialog } from './delete-pet-dialog';
import { PetProfileCard } from './pet-profile';

type Feedback = { type: 'success' | 'error'; text: string; entryId?: string };

const FILTER_ORDER: EntryType[] = ['VACCINATION', ...ENTRY_TYPES.filter((t) => t !== 'VACCINATION')];

@Component({
  selector: 'app-pet-page',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, RouterLink, TranslatePipe, PetAccessDialog, PetProfileCard, DeletePetDialog],
  templateUrl: './pet-page.html',
  styleUrl: './pet-page.css'
})
export class PetPage implements OnInit, OnDestroy {
  private readonly petsService = inject(PetsService);
  private readonly translate = inject(TranslateService);
  private readonly chatService = inject(ChatService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly petId = input.required<string>();

  readonly pet = signal<PetDetail | null>(null);
  readonly photoUrl = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal(false);

  readonly entries = signal<ClinicalEntry[]>([]);
  readonly entriesLoading = signal(true);
  readonly entriesError = signal(false);

  readonly typeFilter = signal<EntryType | null>(null);
  readonly typeCounts = computed(() => {
    const counts = new Map<EntryType, number>();
    for (const e of this.entries()) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    return FILTER_ORDER.filter((t) => counts.has(t)).map((type) => ({ type, count: counts.get(type)! }));
  });
  readonly activeFilter = computed(() => {
    const type = this.typeFilter();
    return type && this.typeCounts().some((c) => c.type === type) ? type : null;
  });
  readonly historyMinHeight = signal<number | null>(null);
  readonly visibleEntries = computed(() => {
    const type = this.activeFilter();
    return type ? this.entries().filter((e) => e.type === type) : this.entries();
  });

  readonly isOwner = computed(() => this.pet()?.accessLevel === 'OWNER');
  readonly canWrite = computed(() => this.pet()?.accessLevel === 'EDIT');
  readonly accessOpen = signal(false);
  readonly deleteOpen = signal(false);
  readonly openingChat = signal(false);

  readonly entryTypes = ENTRY_TYPES;
  readonly acceptedFiles = ATTACHMENT_TYPES.join(',');
  readonly maxTotal = MAX_ATTACHMENTS_PER_ENTRY;
  readonly formOpen = signal(false);
  readonly editing = signal<ClinicalEntry | null>(null);
  readonly conflict = signal(false);
  readonly maxFiles = computed(() => MAX_ATTACHMENTS_PER_ENTRY - (this.editing()?.attachments.length ?? 0));
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly files = signal<File[]>([]);
  readonly feedback = signal<Feedback | null>(null);
  readonly openingAttachment = signal<string | null>(null);
  readonly versionsOf = signal<string | null>(null);
  readonly versions = signal<EntryVersion[] | null>(null);
  readonly versionsError = signal(false);
  form = { type: 'VISIT' as EntryType, date: '', title: '', description: '' };
  maxDate = '';

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    const url = this.photoUrl();
    if (url) URL.revokeObjectURL(url);
  }

  get lang(): string {
    return this.translate.getCurrentLang() || 'es';
  }

  async writeToOwner(pet: PetDetail): Promise<void> {
    this.openingChat.set(true);
    this.feedback.set(null);
    try {
      const chat = await this.chatService.open(pet.ownerId);
      await this.router.navigate(['/messages'], { queryParams: { chat } });
    } catch {
      this.feedback.set({ type: 'error', text: this.translate.instant('dashboard.messages.openError') });
    } finally {
      this.openingChat.set(false);
    }
  }

  setFilter(type: EntryType | null): void {
    if (type === this.activeFilter()) return;
    const list = this.host.nativeElement.querySelector<HTMLElement>('.pp-timeline-wrap');
    if (type === null || !list) {
      this.historyMinHeight.set(null);
    } else {
      this.historyMinHeight.set(Math.max(this.historyMinHeight() ?? 0, list.offsetHeight));
    }
    this.typeFilter.set(type);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      const pet = await this.petsService.get(this.petId());
      this.pet.set(pet);
      void this.loadEntries();
      if (pet.hasPhoto) void this.loadPhoto();
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async loadEntries(silent = false): Promise<void> {
    this.entriesLoading.set(!silent);
    this.entriesError.set(false);
    try {
      this.entries.set(await this.petsService.entries(this.petId()));
    } catch {
      this.entriesError.set(true);
    } finally {
      this.entriesLoading.set(false);
    }
  }

  private async loadPhoto(): Promise<void> {
    try {
      const blob = await this.petsService.photo(this.petId());
      this.photoUrl.set(URL.createObjectURL(blob));
    } catch {
      this.photoUrl.set(null);
    }
  }

  age(pet: PetDetail) {
    return petAge(pet.birthDate);
  }

  icon(pet: PetDetail): string {
    return speciesIcon(pet.species);
  }

  date(iso: string): string {
    return formatLongDate(iso, this.lang);
  }

  dateTime(iso: string): string {
    return formatDateTime(iso, this.lang);
  }

  fileSize(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  isPdf(attachment: EntryAttachment): boolean {
    return attachment.mimeType === 'application/pdf';
  }

  openForm(): void {
    this.resetForm();
    this.form = { type: 'VISIT', date: this.maxDate, title: '', description: '' };
    this.formOpen.set(true);
  }

  openEdit(entry: ClinicalEntry): void {
    this.resetForm();
    this.form = {
      type: entry.type,
      date: entry.date.slice(0, 10),
      title: entry.title,
      description: entry.description
    };
    this.closeVersions();
    this.editing.set(entry);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>('#entryTitle')?.focus(),
      { injector: this.injector }
    );
  }

  private resetForm(): void {
    this.maxDate = localIsoDate(new Date());
    this.files.set([]);
    this.formError.set(null);
    this.feedback.set(null);
    this.conflict.set(false);
  }

  async toggleVersions(entry: ClinicalEntry): Promise<void> {
    if (this.versionsOf() === entry.id) {
      this.closeVersions();
      return;
    }
    this.versionsOf.set(entry.id);
    this.versions.set(null);
    this.versionsError.set(false);
    try {
      const versions = await this.petsService.entryVersions(entry.id);
      if (this.versionsOf() === entry.id) this.versions.set(versions);
    } catch {
      if (this.versionsOf() === entry.id) this.versionsError.set(true);
    }
  }

  private closeVersions(): void {
    this.versionsOf.set(null);
    this.versions.set(null);
  }

  cancelForm(): void {
    if (this.saving()) return;
    this.formOpen.set(false);
    this.editing.set(null);
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const chosen = Array.from(input.files ?? []);
    input.value = '';
    this.formError.set(null);

    for (const file of chosen) {
      if (!ATTACHMENT_TYPES.includes(file.type)) {
        this.formError.set(this.translate.instant('dashboard.petPage.errorFileType', { name: file.name }));
        return;
      }
      if (file.size > MAX_ATTACHMENT_BYTES) {
        this.formError.set(this.translate.instant('dashboard.petPage.errorFileSize', { name: file.name }));
        return;
      }
    }

    const next = [...this.files(), ...chosen];
    if (next.length > this.maxFiles()) {
      this.formError.set(
        this.translate.instant('dashboard.petPage.errorTooManyFiles', { max: MAX_ATTACHMENTS_PER_ENTRY })
      );
      return;
    }
    this.files.set(next);
  }

  removeFile(index: number): void {
    this.files.update((list) => list.filter((_, i) => i !== index));
  }

  async submit(event?: Event): Promise<void> {
    if (event) event.preventDefault();
    this.formError.set(null);

    const { type, date, title, description } = this.form;
    if (!date || !title.trim() || !description.trim()) {
      this.formError.set(this.translate.instant('dashboard.petPage.errorRequired'));
      return;
    }

    const payload = { type, date, title: title.trim(), description: description.trim() };
    const editing = this.editing();

    this.saving.set(true);
    try {
      const entry = editing
        ? await this.petsService.updateEntry(editing.id, { ...payload, updatedAt: editing.updatedAt })
        : await this.petsService.createEntry(this.petId(), payload);

      let failed = 0;
      for (const file of this.files()) {
        try {
          await this.petsService.uploadAttachment(entry.id, file);
        } catch {
          failed++;
        }
      }

      const untouched = editing && entry.revisionCount === editing.revisionCount && this.files().length === 0;
      this.formOpen.set(false);
      this.editing.set(null);
      if (untouched) return;

      const filter = this.activeFilter();
      if (filter && entry.type !== filter) this.setFilter(null);

      await this.loadEntries(editing !== null);
      const key = failed > 0 ? 'savedPartially' : editing ? 'updated' : 'saved';
      this.feedback.set({
        type: failed > 0 ? 'error' : 'success',
        text: this.translate.instant(`dashboard.petPage.${key}`, { count: failed }),
        entryId: editing?.id
      });
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      if (editing && status === 409) await this.refreshEditing(editing.id);
      this.formError.set(this.translate.instant(this.saveErrorKey(status, editing !== null)));
    } finally {
      this.saving.set(false);
    }
  }

  private async refreshEditing(entryId: string): Promise<void> {
    await this.loadEntries(true);
    const current = this.entries().find((e) => e.id === entryId);
    if (!current) return;
    this.editing.set(current);
    this.conflict.set(true);
  }

  private saveErrorKey(status: number, editing: boolean): string {
    if (status === 0) return 'dashboard.state.offline';
    if (status === 409) return 'dashboard.petPage.errorConflict';
    if (status === 403) {
      return editing ? 'dashboard.petPage.errorForbiddenEdit' : 'dashboard.petPage.errorForbidden';
    }
    return 'dashboard.petPage.errorSave';
  }

  async openAttachment(entry: ClinicalEntry, attachment: EntryAttachment): Promise<void> {
    const tab = window.open('', '_blank');
    this.openingAttachment.set(attachment.id);
    try {
      const blob = await this.petsService.attachment(entry.id, attachment.id);
      const url = URL.createObjectURL(blob);
      if (tab) {
        tab.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = attachment.fileName;
        link.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      tab?.close();
      this.feedback.set({
        type: 'error',
        text: this.translate.instant('dashboard.petPage.errorAttachment')
      });
    } finally {
      this.openingAttachment.set(null);
    }
  }

  onPetDeleted(name: string): void {
    this.deleteOpen.set(false);
    this.petsService.deletedPetName.set(name);
    void this.router.navigate(['/home']);
  }
}
