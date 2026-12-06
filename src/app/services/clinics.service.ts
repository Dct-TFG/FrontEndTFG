import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_URL } from '../api.config';

export type MembershipRole = 'ADMIN' | 'MEMBER';
export type MembershipStatus = 'PENDING' | 'ACTIVE';
export type MembershipOrigin = 'CLAIM' | 'INVITATION' | 'REQUEST';
export type ClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ClinicRef {
  id: string;
  name: string;
  address: string;
}

export interface MyMembership {
  id: string;
  center: ClinicRef;
  role: MembershipRole;
  status: MembershipStatus;
  origin: MembershipOrigin;
  createdAt: string;
  expiresAt: string | null;
}

export interface MyClaim {
  id: string;
  center: ClinicRef;
  status: ClaimStatus;
  createdAt: string;
  reviewedAt: string | null;
}

export interface MyClinics {
  memberships: MyMembership[];
  claims: MyClaim[];
}

export interface ClinicMember {
  id: string;
  role: MembershipRole;
  status: MembershipStatus;
  origin: MembershipOrigin;
  createdAt: string;
  expiresAt: string | null;
  invitedEmail: string | null;
  veterinarian: {
    id: string;
    fullName: string;
    email: string;
    licenseNumber: string;
    specialty: string;
  } | null;
}

export interface InvitationResult {
  id: string;
  invitedEmail: string;
  registered: boolean;
  expiresAt: string;
  token: string;
}

export interface ClaimRequest {
  taxId: string;
  phone: string;
  message: string;
}

export interface PendingClaim extends ClaimRequest {
  id: string;
  createdAt: string;
  center: ClinicRef & { phone: string | null; website: string | null };
  veterinarian: { fullName: string; email: string; licenseNumber: string; specialty: string };
}

export const PENDING_INVITE_KEY = 'pk_pending_invite';

@Injectable({
  providedIn: 'root'
})
export class ClinicsService {
  private readonly http = inject(HttpClient);

  readonly mine = signal<MyClinics | null>(null);
  readonly activeMemberships = computed(() =>
    (this.mine()?.memberships ?? []).filter((m) => m.status === 'ACTIVE')
  );

  async refreshMine(): Promise<MyClinics> {
    const mine = await firstValueFrom(this.http.get<MyClinics>(`${API_URL}/me/memberships`));
    this.mine.set(mine);
    return mine;
  }

  claim(centerId: string, body: ClaimRequest): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>(`${API_URL}/centers/${centerId}/claims`, body));
  }

  requestToJoin(centerId: string): Promise<{ id: string }> {
    return firstValueFrom(this.http.post<{ id: string }>(`${API_URL}/centers/${centerId}/join-requests`, {}));
  }

  members(centerId: string): Promise<ClinicMember[]> {
    return firstValueFrom(this.http.get<ClinicMember[]>(`${API_URL}/centers/${centerId}/members`));
  }

  invite(centerId: string, email: string): Promise<InvitationResult> {
    return firstValueFrom(
      this.http.post<InvitationResult>(`${API_URL}/centers/${centerId}/invitations`, { email })
    );
  }

  accept(membershipId: string): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API_URL}/memberships/${membershipId}/accept`, {}));
  }

  acceptByToken(token: string): Promise<{ centerId: string }> {
    return firstValueFrom(this.http.post<{ centerId: string }>(`${API_URL}/invitations/accept`, { token }));
  }

  reject(membershipId: string): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API_URL}/memberships/${membershipId}/reject`, {}));
  }

  remove(membershipId: string): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${API_URL}/memberships/${membershipId}`));
  }

  setRole(membershipId: string, role: MembershipRole): Promise<unknown> {
    return firstValueFrom(this.http.patch(`${API_URL}/memberships/${membershipId}`, { role }));
  }

  pendingClaims(): Promise<PendingClaim[]> {
    return firstValueFrom(this.http.get<PendingClaim[]>(`${API_URL}/admin/claims`));
  }

  approveClaim(claimId: string): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API_URL}/admin/claims/${claimId}/approve`, {}));
  }

  rejectClaim(claimId: string): Promise<unknown> {
    return firstValueFrom(this.http.post(`${API_URL}/admin/claims/${claimId}/reject`, {}));
  }

  inviteLink(token: string): string {
    const url = new URL(document.baseURI);
    url.search = '';
    url.hash = '';
    url.searchParams.set('invite', token);
    return url.toString();
  }
}
