import {
  Component,
  ElementRef,
  HostListener,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { Chat, ChatContact, ChatMessage, ChatService, MAX_MESSAGE_LENGTH } from '../../services/chat.service';
import { localIsoDate, localeFor } from '../../shared/pet-utils';

const PAGE_SIZE = 50;

interface MessageDay {
  key: string;
  label: string;
  messages: ChatMessage[];
}

@Component({
  selector: 'app-messages-section',
  standalone: true,
  imports: [RouterLink, TranslatePipe],
  templateUrl: './messages.html',
  styleUrl: './messages.css'
})
export class MessagesSection implements OnInit {
  private readonly chatService = inject(ChatService);
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  readonly chat = input<string>();

  readonly maxLength = MAX_MESSAGE_LENGTH;
  readonly status = this.chatService.status;
  readonly isOwner = computed(() => this.authService.selectedRole() === 'owner');
  private readonly lang = toSignal(this.translate.onLangChange.pipe(map((e) => e.lang)), {
    initialValue: this.translate.getCurrentLang() || 'es'
  });

  readonly contacts = signal<ChatContact[]>([]);
  readonly contactsLoaded = signal(false);
  readonly contactsError = signal(false);
  readonly opening = signal<string | null>(null);
  readonly openError = signal<string | null>(null);

  readonly active = computed(() => this.chatService.chats().find((c) => c.id === this.chat()) ?? null);
  private readonly activeId = computed(() => this.active()?.id ?? null);
  readonly activeContact = computed(() => this.contacts().find((c) => c.chatId === this.chat()) ?? null);
  readonly conversations = computed(() =>
    this.chatService.chats().filter((c) => c.lastMessageAt !== null || c.id === this.chat())
  );
  readonly newContacts = computed(() => {
    const listed = new Set(this.conversations().map((c) => c.id));
    return this.contacts().filter((c) => !listed.has(c.chatId));
  });

  private readonly limit = signal(PAGE_SIZE);
  private readonly messagesAttempt = signal(0);
  readonly messages = signal<ChatMessage[]>([]);
  readonly messagesLoading = signal(false);
  readonly messagesError = signal(false);
  readonly hasOlder = computed(() => this.messages().length >= this.limit());
  readonly days = computed(() => this.groupByDay(this.messages()));

  readonly draft = signal('');
  readonly canSend = computed(() => this.draft().trim().length > 0);
  readonly sendError = signal(false);

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private lastMarked: string | null = null;

  constructor() {
    effect(() => {
      this.activeId();
      untracked(() => {
        this.limit.set(PAGE_SIZE);
        this.messages.set([]);
        this.draft.set('');
        this.sendError.set(false);
      });
    });

    effect((onCleanup) => {
      const chatId = this.activeId();
      const limit = this.limit();
      this.messagesAttempt();
      if (!chatId) return;
      untracked(() => {
        this.messagesLoading.set(true);
        this.messagesError.set(false);
        onCleanup(
          this.chatService.watchMessages(
            chatId,
            limit,
            (messages) => this.showMessages(messages),
            () => {
              this.messagesLoading.set(false);
              this.messagesError.set(true);
            }
          )
        );
      });
    });

    effect(() => {
      const chat = this.active();
      if (chat) untracked(() => this.markRead(chat));
    });
  }

  ngOnInit(): void {
    void this.loadContacts();
  }

  async loadContacts(): Promise<void> {
    this.contactsError.set(false);
    try {
      this.contacts.set(await this.chatService.contacts());
    } catch {
      this.contactsError.set(true);
    } finally {
      this.contactsLoaded.set(true);
    }
  }

  retryChats(): void {
    this.chatService.retry();
  }

  retryMessages(): void {
    this.messagesAttempt.update((n) => n + 1);
  }

  async openContact(contact: ChatContact): Promise<void> {
    if (this.opening()) return;
    this.opening.set(contact.id);
    this.openError.set(null);
    try {
      const chat = await this.chatService.open(contact.id);
      await this.router.navigate(['/messages'], { queryParams: { chat } });
    } catch (e) {
      const status = e instanceof HttpErrorResponse ? e.status : -1;
      this.openError.set(
        status === 0
          ? 'dashboard.state.offline'
          : status === 403
            ? 'dashboard.messages.openForbidden'
            : 'dashboard.messages.openError'
      );
    } finally {
      this.opening.set(null);
    }
  }

  loadOlder(): void {
    this.limit.update((n) => n + PAGE_SIZE);
  }

  onDraft(event: Event): void {
    this.draft.set((event.target as HTMLTextAreaElement).value);
  }

  onKeydown(event: Event): void {
    const key = event as KeyboardEvent;
    if (key.shiftKey || key.isComposing) return;
    event.preventDefault();
    void this.send();
  }

  async send(event?: Event): Promise<void> {
    event?.preventDefault();
    const chatId = this.activeId();
    const text = this.draft().trim();
    if (!chatId || !text) return;

    this.draft.set('');
    this.sendError.set(false);
    try {
      await this.chatService.send(chatId, text);
    } catch (e) {
      console.error('Chat:', e);
      if (this.activeId() !== chatId) return;
      this.sendError.set(true);
      if (!this.draft()) this.draft.set(text);
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    const chat = this.active();
    if (chat) this.markRead(chat);
  }

  initials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
  }

  listTime(chat: Chat): string {
    if (chat.lastMessageAt === null) return '';
    const date = new Date(chat.lastMessageAt);
    return localIsoDate(date) === localIsoDate(new Date())
      ? this.time(chat.lastMessageAt)
      : new Intl.DateTimeFormat(localeFor(this.lang()), { day: 'numeric', month: 'short' }).format(date);
  }

  time(millis: number): string {
    return new Intl.DateTimeFormat(localeFor(this.lang()), { hour: '2-digit', minute: '2-digit' }).format(
      new Date(millis)
    );
  }

  private markRead(chat: Chat): void {
    if (!chat.unread || chat.lastMessageId === this.lastMarked || document.visibilityState !== 'visible') return;
    this.lastMarked = chat.lastMessageId;
    this.chatService.markRead(chat.id).catch(() => (this.lastMarked = null));
  }

  private showMessages(messages: ChatMessage[]): void {
    const el = this.scroller()?.nativeElement;
    const previous = this.messages();
    const heightBefore = el?.scrollHeight ?? 0;
    const topBefore = el?.scrollTop ?? 0;
    const newest = messages.at(-1)?.id !== previous.at(-1)?.id;
    const older = !newest && messages.length > previous.length;

    this.messages.set(messages);
    this.messagesLoading.set(false);

    if (!newest && !older) return;
    afterNextRender(
      () => {
        const target = this.scroller()?.nativeElement;
        if (!target) return;
        target.scrollTop = newest ? target.scrollHeight : target.scrollHeight - heightBefore + topBefore;
      },
      { injector: this.injector }
    );
  }

  private groupByDay(messages: ChatMessage[]): MessageDay[] {
    const format = new Intl.DateTimeFormat(localeFor(this.lang()), {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    const days: MessageDay[] = [];
    for (const message of messages) {
      const date = new Date(message.createdAt);
      const key = localIsoDate(date);
      const last = days.at(-1);
      if (last?.key === key) {
        last.messages.push(message);
      } else {
        days.push({ key, label: format.format(date), messages: [message] });
      }
    }
    return days;
  }
}
