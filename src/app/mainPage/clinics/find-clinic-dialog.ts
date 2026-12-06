import { Component, HostListener, OnInit, computed, inject, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { CenterSummary, CentersService } from '../../services/centers.service';
import { ClinicsService } from '../../services/clinics.service';

type Feedback = { type: 'success' | 'error'; key: string };

const MAX_RESULTS = 30;

@Component({
  selector: 'app-find-clinic-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './find-clinic-dialog.html',
  styleUrl: './clinics.css'
})
export class FindClinicDialog implements OnInit {
  private readonly centersService = inject(CentersService);
  private readonly clinicsService = inject(ClinicsService);

  readonly closed = output<void>();
  readonly changed = output<string>();

  readonly centers = signal<CenterSummary[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly query = signal('');
  readonly busy = signal(false);
  readonly feedback = signal<Feedback | null>(null);
  readonly claimingCenter = signal<CenterSummary | null>(null);
  claimForm = { taxId: '', phone: '', message: '' };

  readonly openCenterIds = computed(() => {
    const mine = this.clinicsService.mine();
    const ids = new Set<string>();
    mine?.memberships.forEach((m) => ids.add(m.center.id));
    mine?.claims.filter((c) => c.status === 'PENDING').forEach((c) => ids.add(c.center.id));
    return ids;
  });

  readonly filtered = computed(() => {
    const q = this.normalize(this.query());
    const list = q
      ? this.centers().filter((c) => this.normalize(`${c.name} ${c.address}`).includes(q))
      : this.centers();
    return list.slice(0, MAX_RESULTS);
  });

  ngOnInit(): void {
    void this.load();
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      this.centers.set(await this.centersService.list());
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async requestToJoin(center: CenterSummary): Promise<void> {
    this.busy.set(true);
    this.feedback.set(null);
    try {
      await this.clinicsService.requestToJoin(center.id);
      this.changed.emit('dashboard.clinics.requestSent');
    } catch (e) {
      this.feedback.set({ type: 'error', key: this.errorKey(e, 'dashboard.clinics.errorJoinConflict') });
    } finally {
      this.busy.set(false);
    }
  }

  startClaim(center: CenterSummary): void {
    this.feedback.set(null);
    this.claimForm = { taxId: '', phone: '', message: '' };
    this.claimingCenter.set(center);
  }

  async submitClaim(): Promise<void> {
    const center = this.claimingCenter();
    if (!center) return;
    const { taxId, phone, message } = this.claimForm;
    if (!taxId.trim() || !phone.trim() || !message.trim()) {
      this.feedback.set({ type: 'error', key: 'dashboard.clinics.errorClaimFields' });
      return;
    }

    this.busy.set(true);
    this.feedback.set(null);
    try {
      await this.clinicsService.claim(center.id, {
        taxId: taxId.trim(),
        phone: phone.trim(),
        message: message.trim()
      });
      this.changed.emit('dashboard.clinics.claimSent');
    } catch (e) {
      this.feedback.set({ type: 'error', key: this.errorKey(e, 'dashboard.clinics.errorClaimConflict') });
    } finally {
      this.busy.set(false);
    }
  }

  private errorKey(e: unknown, conflictKey: string): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) return 'dashboard.state.offline';
      if (e.status === 409) return conflictKey;
      if (e.status === 400) return 'dashboard.clinics.errorInvalid';
    }
    return 'dashboard.clinics.errorGeneric';
  }

  private normalize(value: string): string {
    return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }
}
