import { Component, HostListener, OnInit, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { PermissionsService, TeamVet } from '../../services/permissions.service';

@Component({
  selector: 'app-assign-vets-dialog',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './assign-vets-dialog.html',
  styleUrl: './clinics.css'
})
export class AssignVetsDialog implements OnInit {
  private readonly permissionsService = inject(PermissionsService);

  readonly petId = input.required<string>();
  readonly petName = input.required<string>();
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly team = signal<TeamVet[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly busyId = signal<string | null>(null);
  readonly errorKey = signal<string | null>(null);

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
      this.team.set(await this.permissionsService.team(this.petId()));
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async toggle(vet: TeamVet): Promise<void> {
    const assigned = !vet.assigned;
    this.busyId.set(vet.id);
    this.errorKey.set(null);
    try {
      if (assigned) await this.permissionsService.assign(this.petId(), vet.id);
      else await this.permissionsService.unassign(this.petId(), vet.id);
      this.team.update((team) => team.map((v) => (v.id === vet.id ? { ...v, assigned } : v)));
      this.changed.emit();
    } catch (e) {
      const offline = e instanceof HttpErrorResponse && e.status === 0;
      this.errorKey.set(offline ? 'dashboard.state.offline' : 'dashboard.clinics.errorGeneric');
    } finally {
      this.busyId.set(null);
    }
  }
}
