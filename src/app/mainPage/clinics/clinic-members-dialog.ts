import { Component, HostListener, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import {
  ClinicMember,
  ClinicsService,
  InvitationResult,
  MembershipRole
} from '../../services/clinics.service';

type Feedback = { type: 'success' | 'error'; key: string; params?: Record<string, string> };

@Component({
  selector: 'app-clinic-members-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './clinic-members-dialog.html',
  styleUrl: './clinics.css'
})
export class ClinicMembersDialog implements OnInit {
  private readonly clinicsService = inject(ClinicsService);
  private readonly authService = inject(AuthService);

  readonly centerId = input.required<string>();
  readonly centerName = input.required<string>();
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly members = signal<ClinicMember[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly confirmingRemove = signal<string | null>(null);
  readonly feedback = signal<Feedback | null>(null);
  readonly lastInvitation = signal<InvitationResult | null>(null);
  readonly copied = signal(false);
  inviteEmail = '';

  readonly active = computed(() => this.members().filter((m) => m.status === 'ACTIVE'));
  readonly requests = computed(() =>
    this.members().filter((m) => m.status === 'PENDING' && m.origin === 'REQUEST')
  );
  readonly invitations = computed(() =>
    this.members().filter((m) => m.status === 'PENDING' && m.origin === 'INVITATION')
  );
  readonly myEmail = computed(() => this.authService.profile()?.email?.toLowerCase() ?? '');

  ngOnInit(): void {
    void this.load();
  }

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.busyId()) return;
    this.closed.emit();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      this.members.set(await this.clinicsService.members(this.centerId()));
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  isMe(member: ClinicMember): boolean {
    return member.veterinarian?.email.toLowerCase() === this.myEmail();
  }

  inviteLink(invitation: InvitationResult): string {
    return this.clinicsService.inviteLink(invitation.token);
  }

  async invite(): Promise<void> {
    const email = this.inviteEmail.trim();
    if (!email) return;
    await this.run('invite', async () => {
      const result = await this.clinicsService.invite(this.centerId(), email);
      this.lastInvitation.set(result);
      this.copied.set(false);
      this.inviteEmail = '';
      this.feedback.set({
        type: 'success',
        key: result.registered ? 'dashboard.clinics.invitedRegistered' : 'dashboard.clinics.invitedNew',
        params: { email: result.invitedEmail }
      });
    }, 'dashboard.clinics.errorInviteConflict');
  }

  async copyLink(): Promise<void> {
    const invitation = this.lastInvitation();
    if (!invitation) return;
    try {
      await navigator.clipboard.writeText(this.inviteLink(invitation));
      this.copied.set(true);
    } catch {
      this.copied.set(false);
    }
  }

  accept(member: ClinicMember): Promise<void> {
    return this.run(member.id, async () => {
      await this.clinicsService.accept(member.id);
      this.feedback.set({ type: 'success', key: 'dashboard.clinics.requestAccepted' });
    });
  }

  reject(member: ClinicMember): Promise<void> {
    return this.run(member.id, async () => {
      await this.clinicsService.reject(member.id);
      this.feedback.set({ type: 'success', key: 'dashboard.clinics.requestRejected' });
    });
  }

  remove(member: ClinicMember): Promise<void> {
    return this.run(member.id, async () => {
      await this.clinicsService.remove(member.id);
      this.confirmingRemove.set(null);
      this.feedback.set({
        type: 'success',
        key: member.status === 'ACTIVE' ? 'dashboard.clinics.memberRemoved' : 'dashboard.clinics.invitationCancelled'
      });
    }, 'dashboard.clinics.errorLastAdmin');
  }

  setRole(member: ClinicMember, role: MembershipRole): Promise<void> {
    return this.run(member.id, async () => {
      await this.clinicsService.setRole(member.id, role);
      this.feedback.set({ type: 'success', key: 'dashboard.clinics.roleUpdated' });
    }, 'dashboard.clinics.errorLastAdmin');
  }

  private async run(busyId: string, action: () => Promise<void>, badRequestKey?: string): Promise<void> {
    this.busyId.set(busyId);
    this.feedback.set(null);
    try {
      await action();
      this.changed.emit();
      await this.load();
    } catch (e) {
      this.feedback.set({ type: 'error', key: this.errorKey(e, badRequestKey) });
    } finally {
      this.busyId.set(null);
    }
  }

  private errorKey(e: unknown, specificKey?: string): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) return 'dashboard.state.offline';
      if ((e.status === 400 || e.status === 409) && specificKey) return specificKey;
      if (e.status === 400) return 'dashboard.clinics.errorInvalid';
    }
    return 'dashboard.clinics.errorGeneric';
  }
}
