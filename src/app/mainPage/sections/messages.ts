import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-messages-section',
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <section aria-labelledby="messages-title">
      <div class="section-header">
        <h1 id="messages-title" class="section-title">{{ 'dashboard.messages.title' | translate }}</h1>
      </div>
      <div class="empty-pets-card">
        <div class="empty-pets-icon" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
          </svg>
        </div>
        <h2 class="empty-pets-title">{{ 'dashboard.messages.soonTitle' | translate }}</h2>
        <p class="empty-pets-desc">{{ 'dashboard.messages.soonText' | translate }}</p>
      </div>
    </section>
  `,
  styleUrl: './sections.css'
})
export class MessagesSection {}
