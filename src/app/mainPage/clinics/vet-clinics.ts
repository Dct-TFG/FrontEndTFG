import { Component, OnInit, computed, inject, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { CentersService } from '../../services/centers.service';
import { ClinicsService, MyMembership, PENDING_INVITE_KEY } from '../../services/clinics.service';
import { ClinicMembersDialog } from './clinic-members-dialog';
import { FindClinicDialog } from './find-clinic-dialog';

type Feedback = { type: 'success' | 'error'; key: string };

@Component({
  selector: 'app-vet-clinics',
  standalone: true,
  imports: [TranslatePipe, FindClinicDialog, ClinicMembersDialog],
  templateUrl: './vet-clinics.html',
  styleUrl: './clinics.css'
})
export class VetClinics implements OnInit {
  readonly clinicsService = inject(ClinicsService);
  private readonly centersService = inject(CentersService);

  readonly changed = output<void>();

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly confirmingLeave = signal<string | null>(null);
  readonly feedback = signal<Feedback | null>(null);
  readonly findOpen = signal(false);
  readonly managing = signal<MyMembership | null>(null);

  private readonly memberships = computed(() => this.clinicsService.mine()?.memberships ?? []);
  readonly invitations = computed(() =>
    this.memberships().filter((m) => m.status === 'PENDING' && m.origin === 'INVITATION')
  );
  readonly active = computed(() => this.memberships().filter((m) => m.status === 'ACTIVE'));
  readonly requests = computed(() =>
    this.memberships().filter((m) => m.status === 'PENDING' && m.origin === 'REQUEST')
  );
  readonly claims = computed(() =>
    (this.clinicsService.mine()?.claims ?? []).filter((c) => c.status !== 'APPROVED')
  );
  readonly isEmpty = computed(
    () =>
      this.invitations().length + this.active().length + this.requests().length + this.claims().length === 0
  );

  async ngOnInit(): Promise<void> {
    await this.load();
    await this.acceptPendingInviteLink();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      await this.clinicsService.refreshMine();
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private async acceptPendingInviteLink(): Promise<void> {
    let token: string | null = null;
    try {
      token = sessionStorage.getItem(PENDING_INVITE_KEY);
      sessionStorage.removeItem(PENDING_INVITE_KEY);
    } catch {
      token = null;
    }
    if (!token) return;

    try {
      await this.clinicsService.acceptByToken(token);
      this.feedback.set({ type: 'success', key: 'dashboard.clinics.inviteLinkAccepted' });
      await this.afterChange();
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.feedback.set({
        type: 'error',
        key:
          status === 403
            ? 'dashboard.clinics.inviteLinkWrongEmail'
            : status === 404 || status === 400
              ? 'dashboard.clinics.inviteLinkInvalid'
              : status === 409
                ? 'dashboard.clinics.inviteLinkAlreadyMember'
                : 'dashboard.clinics.errorGeneric'
      });
    }
  }

  accept(m: MyMembership): Promise<void> {
    return this.run(m.id, () => this.clinicsService.accept(m.id), 'dashboard.clinics.invitationAccepted');
  }

  reject(m: MyMembership): Promise<void> {
    return this.run(m.id, () => this.clinicsService.reject(m.id), 'dashboard.clinics.invitationDeclined');
  }

  leave(m: MyMembership): Promise<void> {
    const key = m.status === 'ACTIVE' ? 'dashboard.clinics.leftClinic' : 'dashboard.clinics.requestCancelled';
    return this.run(m.id, () => this.clinicsService.remove(m.id), key);
  }

  onFound(messageKey: string): void {
    this.findOpen.set(false);
    this.feedback.set({ type: 'success', key: messageKey });
    void this.afterChange();
  }

  onMembersChanged(): void {
    void this.afterChange();
  }

  private async run(id: string, action: () => Promise<unknown>, successKey: string): Promise<void> {
    this.busyId.set(id);
    this.feedback.set(null);
    try {
      await action();
      this.confirmingLeave.set(null);
      this.feedback.set({ type: 'success', key: successKey });
      await this.afterChange();
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.feedback.set({
        type: 'error',
        key:
          status === 0
            ? 'dashboard.state.offline'
            : status === 400
              ? 'dashboard.clinics.errorLastAdmin'
              : 'dashboard.clinics.errorGeneric'
      });
    } finally {
      this.busyId.set(null);
    }
  }

  private async afterChange(): Promise<void> {
    this.centersService.invalidate();
    try {
      await this.clinicsService.refreshMine();
    } catch {
      this.loadError.set(true);
    }
    this.changed.emit();
  }
}
