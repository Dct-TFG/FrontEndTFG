import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { CentersService } from '../../services/centers.service';
import { ClinicsService, PendingClaim } from '../../services/clinics.service';

type Feedback = { type: 'success' | 'error'; key: string; params?: Record<string, string> };

@Component({
  selector: 'app-admin-claims',
  standalone: true,
  imports: [TranslatePipe, DatePipe],
  templateUrl: './admin-claims.html',
  styleUrl: './clinics.css'
})
export class AdminClaims implements OnInit {
  private readonly clinicsService = inject(ClinicsService);
  private readonly centersService = inject(CentersService);

  readonly claims = signal<PendingClaim[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly feedback = signal<Feedback | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    try {
      this.claims.set(await this.clinicsService.pendingClaims());
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  approve(claim: PendingClaim): Promise<void> {
    return this.run(claim, () => this.clinicsService.approveClaim(claim.id), 'dashboard.adminClaims.approved');
  }

  reject(claim: PendingClaim): Promise<void> {
    return this.run(claim, () => this.clinicsService.rejectClaim(claim.id), 'dashboard.adminClaims.rejected');
  }

  private async run(claim: PendingClaim, action: () => Promise<unknown>, successKey: string): Promise<void> {
    this.busyId.set(claim.id);
    this.feedback.set(null);
    try {
      await action();
      this.centersService.invalidate();
      this.feedback.set({ type: 'success', key: successKey, params: { name: claim.center.name } });
      await this.load();
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.feedback.set({
        type: 'error',
        key: status === 409 ? 'dashboard.adminClaims.alreadyClaimed' : 'dashboard.clinics.errorGeneric'
      });
      await this.load();
    } finally {
      this.busyId.set(null);
    }
  }
}
