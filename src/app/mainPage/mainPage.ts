import { Component, inject, OnInit, OnDestroy, HostListener, Output, EventEmitter, ElementRef, computed, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AuthService, UserRole } from '../services/auth.service';
import { ChatService } from '../services/chat.service';
import { DeleteAccountDialog } from './account/delete-account-dialog';
import { LegalDialog } from '../legal/legal-dialog';

type NavIcon = 'home' | 'patients' | 'clinic' | 'directory' | 'messages' | 'admin';

interface NavItem {
  path: string;
  label: string;
  icon: NavIcon;
  badge?: number;
}

@Component({
  selector: 'app-main-page',
  standalone: true,
  imports: [TranslatePipe, NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, DeleteAccountDialog, LegalDialog],
  templateUrl: './mainPage.html',
  styleUrl: './mainPage.css'
})
export class MainPage implements OnInit, OnDestroy {
  readonly authService = inject(AuthService);
  readonly translate = inject(TranslateService);
  private readonly elementRef = inject(ElementRef);
  private readonly router = inject(Router);
  private readonly chatService = inject(ChatService);

  @Output() logout = new EventEmitter<void>();
  @Output() accountDeleted = new EventEmitter<void>();

  currentLang = 'es';
  isLangPopupOpen = false;
  isUserMenuOpen = false;
  readonly isDeletingAccount = signal(false);
  readonly isLegalOpen = signal(false);

  readonly isOwner = computed(() => this.authService.selectedRole() === 'owner');
  readonly workplace = computed(() => this.authService.profile()?.centers?.[0] ?? null);
  readonly isPlatformAdmin = computed(() => this.authService.profile()?.isPlatformAdmin === true);

  readonly navItems = computed<NavItem[]>(() => {
    const items: NavItem[] = this.isOwner()
      ? [{ path: '/home', label: 'dashboard.nav.myPets', icon: 'home' }]
      : [
          { path: '/home', label: 'dashboard.nav.patients', icon: 'patients' },
          { path: '/clinic', label: 'dashboard.nav.myClinic', icon: 'clinic' }
        ];
    items.push(
      { path: '/directory', label: 'dashboard.nav.directory', icon: 'directory' },
      { path: '/messages', label: 'dashboard.nav.messages', icon: 'messages', badge: this.chatService.unreadCount() }
    );
    return items;
  });

  readonly adminItem: NavItem = { path: '/admin', label: 'dashboard.nav.clinicClaims', icon: 'admin' };

  private readonly langSub = this.translate.onLangChange.subscribe((event) => {
    this.currentLang = event.lang;
  });

  ngOnInit(): void {
    this.currentLang = this.translate.getCurrentLang() || this.translate.currentLang() || 'es';
  }

  ngOnDestroy(): void {
    this.langSub.unsubscribe();
  }

  get selectedRole(): UserRole {
    return this.authService.selectedRole();
  }

  get userName(): string {
    const fullName = this.authService.profile()?.fullName;
    if (fullName) return fullName;
    const user = this.authService.currentUser();
    if (user?.displayName) return user.displayName;
    if (user?.email) return user.email.split('@')[0];
    return '';
  }

  get userEmail(): string {
    return this.authService.profile()?.email || this.authService.currentUser()?.email || '';
  }

  get userInitials(): string {
    const name = this.userName.trim();
    if (!name) return '?';
    const parts = name.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  getLangDisplayName(lang: string): string {
    return this.translate.instant(`dashboard.lang.${lang}`);
  }

  toggleLangPopup(event?: Event): void {
    if (event) event.stopPropagation();
    this.isLangPopupOpen = !this.isLangPopupOpen;
    if (this.isLangPopupOpen) {
      this.isUserMenuOpen = false;
    }
  }

  toggleUserMenu(event?: Event): void {
    if (event) event.stopPropagation();
    this.isUserMenuOpen = !this.isUserMenuOpen;
    if (this.isUserMenuOpen) {
      this.isLangPopupOpen = false;
    }
  }

  selectLanguage(lang: string): void {
    this.currentLang = lang;
    this.translate.use(lang);
    this.isLangPopupOpen = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!this.elementRef.nativeElement.contains(target)) {
      this.isLangPopupOpen = false;
      this.isUserMenuOpen = false;
      return;
    }
    if (!target.closest('.lang-switcher-wrapper')) {
      this.isLangPopupOpen = false;
    }
    if (!target.closest('.user-menu-wrapper')) {
      this.isUserMenuOpen = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.isLangPopupOpen = false;
    this.isUserMenuOpen = false;
  }

  openDeleteAccount(): void {
    this.isUserMenuOpen = false;
    this.isDeletingAccount.set(true);
  }

  onAccountDeleted(): void {
    this.isDeletingAccount.set(false);
    void this.router.navigateByUrl('/welcome');
    this.accountDeleted.emit();
  }

  async onLogout(): Promise<void> {
    this.isUserMenuOpen = false;
    try {
      await this.authService.logout();
    } finally {
      void this.router.navigateByUrl('/welcome');
      this.logout.emit();
    }
  }
}
