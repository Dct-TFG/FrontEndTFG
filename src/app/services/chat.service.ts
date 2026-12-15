import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api.config';
import { AuthService } from './auth.service';

export const MAX_MESSAGE_LENGTH = 2000;

export interface Chat {
  id: string;
  name: string;
  lastMessage: string;
  lastMessageId: string | null;
  lastMessageAt: number | null;
  lastMessageMine: boolean;
  unread: boolean;
}

export interface ChatMessage {
  id: string;
  text: string;
  mine: boolean;
  createdAt: number;
  pending: boolean;
}

export interface ChatContact {
  id: string;
  name: string;
  detail: string;
  pets: string[];
  chatId: string;
}

export type ChatStatus = 'loading' | 'ready' | 'error';

const loadFirestore = () => import('./chat-firestore');

type ChatFirestore = Awaited<ReturnType<typeof loadFirestore>>;

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);

  private readonly uid = computed(() =>
    this.authService.profile() ? (this.authService.currentUser()?.uid ?? null) : null
  );
  private readonly attempt = signal(0);

  readonly chats = signal<Chat[]>([]);
  readonly status = signal<ChatStatus>('loading');
  readonly unreadCount = computed(() => this.chats().filter((c) => c.unread).length);

  constructor() {
    effect((onCleanup) => {
      const uid = this.uid();
      this.attempt();
      untracked(() => {
        this.chats.set([]);
        this.status.set('loading');
      });
      if (!uid) return;
      onCleanup(
        this.subscribe(
          (firestore, fail) =>
            firestore.watchChats(
              uid,
              (chats) => {
                this.chats.set(chats);
                this.status.set('ready');
              },
              fail
            ),
          () => this.status.set('error')
        )
      );
    });
  }

  retry(): void {
    this.attempt.update((n) => n + 1);
  }

  contacts(): Promise<ChatContact[]> {
    return firstValueFrom(this.http.get<ChatContact[]>(`${API_URL}/chats/contacts`));
  }

  async open(contactId: string): Promise<string> {
    const { chatId } = await firstValueFrom(
      this.http.post<{ chatId: string }>(`${API_URL}/chats`, { contactId })
    );
    return chatId;
  }

  watchMessages(
    chatId: string,
    max: number,
    next: (messages: ChatMessage[]) => void,
    error: () => void
  ): () => void {
    const uid = this.requireUid();
    return this.subscribe(
      (firestore, fail) => firestore.watchMessages(chatId, uid, max, next, fail),
      error
    );
  }

  async send(chatId: string, text: string): Promise<void> {
    const uid = this.requireUid();
    const firestore = await loadFirestore();
    await firestore.sendMessage(chatId, uid, text);
  }

  async markRead(chatId: string): Promise<void> {
    const uid = this.requireUid();
    const firestore = await loadFirestore();
    await firestore.markRead(chatId, uid);
  }

  private requireUid(): string {
    const uid = this.uid();
    if (!uid) throw new Error('No session');
    return uid;
  }

  private subscribe(
    start: (firestore: ChatFirestore, fail: (e: unknown) => void) => () => void,
    error: () => void
  ): () => void {
    let stopped = false;
    let stop: (() => void) | undefined;
    const fail = (e: unknown) => {
      if (stopped) return;
      console.error('Chat:', e);
      error();
    };
    loadFirestore().then((firestore) => {
      if (!stopped) stop = start(firestore, fail);
    }, fail);
    return () => {
      stopped = true;
      stop?.();
    };
  }
}
