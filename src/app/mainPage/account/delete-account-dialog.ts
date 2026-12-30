import { Component, HostListener, computed, inject, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';

const WRONG_PASSWORD = new Set([
  'auth/invalid-credential',
  'auth/invalid-login-credentials',
  'auth/wrong-password',
  'auth/missing-password',
]);

@Component({
  selector: 'app-delete-account-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe],
  templateUrl: './delete-account-dialog.html',
  styleUrls: ['../clinics/clinics.css', './delete-account-dialog.css'],
})
export class DeleteAccountDialog {
  private readonly authService = inject(AuthService);

  readonly closed = output<void>();
  readonly deleted = output<void>();

  readonly isOwner = computed(() => this.authService.profile()?.role !== 'VETERINARIAN');
  readonly consequences = computed(() =>
    this.isOwner()
      ? ['ownerPets', 'ownerAccess', 'ownerReviews']
      : ['vetEntries', 'vetClinics', 'vetChats', 'vetAdmin'],
  );

  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  password = '';

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }

  async confirm(): Promise<void> {
    if (!this.password || this.busy()) return;
    this.busy.set(true);
    this.errorKey.set(null);
    try {
      await this.authService.deleteAccount(this.password);
      this.deleted.emit();
    } catch (e) {
      this.errorKey.set(this.errorFor(e));
      this.busy.set(false);
    }
  }

  private errorFor(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) return 'dashboard.state.offline';
      if (e.status === 409) return 'dashboard.account.errorLastAdmin';
      if (e.status === 403) return 'dashboard.account.errorRecentLogin';
      return 'dashboard.account.errorGeneric';
    }
    const code = (e as { code?: string })?.code ?? '';
    if (WRONG_PASSWORD.has(code)) return 'dashboard.account.errorPassword';
    if (code === 'auth/too-many-requests') return 'dashboard.account.errorTooMany';
    if (code === 'auth/network-request-failed') return 'dashboard.state.offline';
    return 'dashboard.account.errorGeneric';
  }
}
