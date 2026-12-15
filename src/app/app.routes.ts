import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { AuthService, Profile } from './services/auth.service';

function profileGuard(allowed: (profile: Profile) => boolean): CanActivateFn {
  return () => {
    const router = inject(Router);
    return toObservable(inject(AuthService).profile).pipe(
      filter((profile): profile is Profile => profile !== null),
      take(1),
      map((profile) => (allowed(profile) ? true : router.createUrlTree(['/home'])))
    );
  };
}

const vetOnly = profileGuard((profile) => profile.role === 'VETERINARIAN');
const platformAdminOnly = profileGuard((profile) => profile.isPlatformAdmin);

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  { path: 'welcome', children: [] },
  {
    path: 'home',
    loadComponent: () => import('./mainPage/sections/home').then((m) => m.HomeSection)
  },
  {
    path: 'pets/:petId',
    loadComponent: () => import('./mainPage/pet-page/pet-page').then((m) => m.PetPage)
  },
  {
    path: 'clinic',
    canActivate: [vetOnly],
    loadComponent: () => import('./mainPage/sections/my-clinic').then((m) => m.MyClinicSection)
  },
  {
    path: 'directory',
    loadComponent: () => import('./mainPage/directory/directory').then((m) => m.DirectorySection)
  },
  {
    path: 'directory/:centerId',
    loadComponent: () => import('./mainPage/directory/clinic-detail').then((m) => m.ClinicDetail)
  },
  {
    path: 'messages',
    loadComponent: () => import('./mainPage/messages/messages').then((m) => m.MessagesSection)
  },
  {
    path: 'admin',
    canActivate: [platformAdminOnly],
    loadComponent: () => import('./mainPage/clinics/admin-claims').then((m) => m.AdminClaims)
  },
  { path: '**', redirectTo: 'home' }
];
