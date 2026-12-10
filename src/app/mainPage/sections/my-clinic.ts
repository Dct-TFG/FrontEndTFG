import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../services/auth.service';
import { ClinicsService } from '../../services/clinics.service';
import { VetClinics } from '../clinics/vet-clinics';

@Component({
  selector: 'app-my-clinic-section',
  standalone: true,
  imports: [FormsModule, TranslatePipe, VetClinics],
  templateUrl: './my-clinic.html',
  styleUrl: './sections.css'
})
export class MyClinicSection {
  private readonly authService = inject(AuthService);
  readonly clinicsService = inject(ClinicsService);

  readonly workplace = computed(() => this.authService.profile()?.centers?.[0] ?? null);
  readonly editingWorkplace = signal(false);
  readonly savingWorkplace = signal(false);
  readonly workplaceMessage = signal<{ type: 'success' | 'error'; key: string } | null>(null);
  workplaceSelection = '';

  startEditingWorkplace(): void {
    this.workplaceMessage.set(null);
    this.workplaceSelection = this.workplace()?.id ?? '';
    this.editingWorkplace.set(true);
  }

  cancelEditingWorkplace(): void {
    this.editingWorkplace.set(false);
  }

  onClinicsChanged(): void {
    this.authService.refreshProfile().catch(() => undefined);
  }

  async saveWorkplace(): Promise<void> {
    const centerId = this.workplaceSelection || null;
    if (centerId === (this.workplace()?.id ?? null)) {
      this.editingWorkplace.set(false);
      return;
    }

    this.savingWorkplace.set(true);
    this.workplaceMessage.set(null);
    try {
      await this.authService.setWorkplace(centerId);
      this.editingWorkplace.set(false);
      this.workplaceMessage.set({ type: 'success', key: 'dashboard.workplace.saved' });
    } catch (e) {
      const offline = e instanceof HttpErrorResponse && e.status === 0;
      this.workplaceMessage.set({
        type: 'error',
        key: offline ? 'dashboard.state.offline' : 'dashboard.workplace.errorSave'
      });
    } finally {
      this.savingWorkplace.set(false);
    }
  }
}
