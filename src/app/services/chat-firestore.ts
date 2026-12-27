import {
  QueryDocumentSnapshot,
  Timestamp,
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { app } from '../firebase.config';
import { environment } from '../../environments/environment';
import type { Chat, ChatMessage } from './chat.service';

const db = getFirestore(app);

if (environment.firebaseEmulators) {
  const { host, port } = environment.firebaseEmulators.firestore;
  connectFirestoreEmulator(db, host, port);
}

const millis = (value: unknown): number | null => (value instanceof Timestamp ? value.toMillis() : null);

function toChat(snapshot: QueryDocumentSnapshot, uid: string): Chat {
  const data = snapshot.data({ serverTimestamps: 'estimate' });
  const lastMessageAt = millis(data['lastMessageAt']);
  const lastReadAt = millis(data['lastRead']?.[uid]) ?? 0;
  return {
    id: snapshot.id,
    name: data['ownerUid'] === uid ? data['vetName'] : data['ownerName'],
    lastMessage: data['lastMessage'],
    lastMessageId: data['lastMessageId'],
    lastMessageAt,
    lastMessageMine: data['lastSenderUid'] === uid,
    unread: lastMessageAt !== null && data['lastSenderUid'] !== uid && lastMessageAt > lastReadAt
  };
}

const byMostRecent = (a: Chat, b: Chat): number =>
  (b.lastMessageAt ?? Number.MAX_SAFE_INTEGER) - (a.lastMessageAt ?? Number.MAX_SAFE_INTEGER) ||
  a.name.localeCompare(b.name);

export function watchChats(uid: string, next: (chats: Chat[]) => void, error: (e: unknown) => void): () => void {
  return onSnapshot(
    query(collection(db, 'chats'), where('participants', 'array-contains', uid)),
    (snapshot) => next(snapshot.docs.map((d) => toChat(d, uid)).sort(byMostRecent)),
    error
  );
}

export function watchMessages(
  chatId: string,
  uid: string,
  max: number,
  next: (messages: ChatMessage[]) => void,
  error: (e: unknown) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'chats', chatId, 'messages'), orderBy('createdAt'), limitToLast(max)),
    { includeMetadataChanges: true },
    (snapshot) =>
      next(
        snapshot.docs.map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' });
          return {
            id: d.id,
            text: data['text'],
            mine: data['senderUid'] === uid,
            createdAt: millis(data['createdAt']) ?? Date.now(),
            pending: d.metadata.hasPendingWrites
          };
        })
      ),
    error
  );
}

export function sendMessage(chatId: string, uid: string, text: string): Promise<void> {
  const message = doc(collection(db, 'chats', chatId, 'messages'));
  const now = serverTimestamp();
  return writeBatch(db)
    .set(message, { senderUid: uid, text, createdAt: now })
    .update(doc(db, 'chats', chatId), {
      lastMessage: text,
      lastMessageId: message.id,
      lastMessageAt: now,
      lastSenderUid: uid,
      [`lastRead.${uid}`]: now
    })
    .commit();
}

export function markRead(chatId: string, uid: string): Promise<void> {
  return updateDoc(doc(db, 'chats', chatId), { [`lastRead.${uid}`]: serverTimestamp() });
}
