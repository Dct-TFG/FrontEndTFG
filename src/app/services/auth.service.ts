import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  deleteUser,
  reauthenticateWithCredential,
  EmailAuthProvider,
  User,
  UserCredential
} from 'firebase/auth';
import { auth } from '../firebase.config';
import { API_URL } from '../api.config';

export type UserRole = 'owner' | 'professional';

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  role: 'OWNER' | 'VETERINARIAN';
  centers: { id: string; name: string }[];
  isPlatformAdmin: boolean;
}

export interface ProfessionalData {
  licenseNumber: string;
  specialty: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly auth = auth;
  private readonly http = inject(HttpClient);

  readonly currentUser = signal<User | null>(null);
  readonly profile = signal<Profile | null>(null);
  readonly selectedRole = signal<UserRole>('owner');

  constructor() {
    onAuthStateChanged(this.auth, (user) => {
      this.currentUser.set(user);
      if (user) {
        void this.loadProfile();
      } else {
        this.profile.set(null);
      }
    });

    if (typeof localStorage !== 'undefined') {
      const savedRole = localStorage.getItem('user_role') as UserRole;
      if (savedRole === 'owner' || savedRole === 'professional') {
        this.selectedRole.set(savedRole);
      }
    }
  }

  setRole(role: UserRole): void {
    this.selectedRole.set(role);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('user_role', role);
    }
  }

  async login(email: string, password: string): Promise<UserCredential> {
    const cred = await signInWithEmailAndPassword(this.auth, email.trim(), password);
    try {
      const profile = await firstValueFrom(this.http.get<Profile>(`${API_URL}/auth/me`));
      this.applyProfile(profile);
    } catch (e) {
      await signOut(this.auth);
      throw this.toError(e, 'No se ha podido cargar tu perfil.');
    }
    return cred;
  }

  async register(
    email: string,
    password: string,
    displayName: string,
    role: UserRole = 'owner',
    professional?: ProfessionalData
  ): Promise<UserCredential> {
    const cred = await createUserWithEmailAndPassword(this.auth, email.trim(), password);
    try {
      if (displayName && cred.user) {
        await updateProfile(cred.user, { displayName });
      }
      const profile = await firstValueFrom(
        this.http.post<Profile>(`${API_URL}/auth/register`, {
          fullName: displayName.trim(),
          role: role === 'owner' ? 'OWNER' : 'VETERINARIAN',
          ...(role === 'professional' ? professional : {})
        })
      );
      this.applyProfile(profile);
    } catch (e) {
      try {
        await deleteUser(cred.user);
      } catch {}
      throw this.toError(e, 'No se ha podido completar el registro.');
    }
    return cred;
  }

  async setWorkplace(centerId: string | null): Promise<Profile> {
    const profile = await firstValueFrom(
      this.http.put<Profile>(`${API_URL}/auth/me/workplace`, { centerId })
    );
    this.applyProfile(profile);
    return profile;
  }

  async deleteAccount(password: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user?.email) throw Object.assign(new Error('Sin sesión'), { code: 'auth/generic-error' });
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    await user.getIdToken(true);
    await firstValueFrom(this.http.delete<void>(`${API_URL}/auth/me`));
    this.profile.set(null);
    await signOut(this.auth);
  }

  async resetPassword(email: string): Promise<void> {
    return await sendPasswordResetEmail(this.auth, email.trim());
  }

  async logout(): Promise<void> {
    return await signOut(this.auth);
  }

  private applyProfile(profile: Profile): void {
    this.profile.set(profile);
    this.setRole(profile.role === 'OWNER' ? 'owner' : 'professional');
  }

  async refreshProfile(): Promise<Profile> {
    const profile = await firstValueFrom(this.http.get<Profile>(`${API_URL}/auth/me`));
    this.applyProfile(profile);
    return profile;
  }

  private async loadProfile(): Promise<void> {
    try {
      const profile = await firstValueFrom(this.http.get<Profile>(`${API_URL}/auth/me`));
      this.applyProfile(profile);
    } catch {
      // Durante el registro todavía no existe: se ignora
    }
  }

  private toError(e: unknown, fallback: string): Error {
    let code = 'auth/generic-error';
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) code = 'auth/network-request-failed';
      else if (e.status === 404) code = 'auth/profile-not-found';
      else if (e.status === 409) code = 'auth/license-in-use';
    }
    return Object.assign(new Error(fallback), { code });
  }

  getFriendlyErrorMessage(err: any): string {
    const code = err?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/invalid-login-credentials':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'auth/invalid-credential';
      case 'auth/user-disabled':
      case 'auth/profile-not-found':
      case 'auth/license-in-use':
        return code;
      case 'auth/email-already-in-use':
        return 'auth/email-already-in-use';
      case 'auth/weak-password':
        return 'auth/weak-password';
      case 'auth/invalid-email':
        return 'auth/invalid-email';
      case 'auth/missing-password':
        return 'auth/missing-password';
      case 'auth/too-many-requests':
        return 'auth/too-many-requests';
      case 'auth/network-request-failed':
        return 'auth/network-request-failed';
      default:
        return 'auth/generic-error';
    }
  }
}