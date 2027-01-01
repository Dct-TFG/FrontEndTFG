import { Component, HostListener, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { PetsService } from '../../services/pets.service';

@Component({
  selector: 'app-delete-pet-dialog',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './delete-pet-dialog.html',
  styleUrls: ['../clinics/clinics.css', '../account/delete-account-dialog.css'],
})
export class DeletePetDialog {
  private readonly petsService = inject(PetsService);

  readonly petId = input.required<string>();
  readonly petName = input.required<string>();
  readonly closed = output<void>();
  readonly deleted = output<void>();

  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);

  @HostListener('document:keydown.escape')
  close(): void {
    if (this.busy()) return;
    this.closed.emit();
  }

  async confirm(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.errorKey.set(null);
    try {
      await this.petsService.remove(this.petId());
      this.deleted.emit();
    } catch (e) {
      const offline = e instanceof HttpErrorResponse && e.status === 0;
      this.errorKey.set(offline ? 'dashboard.state.offline' : 'dashboard.deletePet.error');
      this.busy.set(false);
    }
  }
}
