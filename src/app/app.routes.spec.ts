import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { CanActivateFn } from '@angular/router';
import { firstValueFrom, isObservable, Observable } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from './app.routes';
import { AuthService, Profile } from './services/auth.service';

function guardOf(path: string): CanActivateFn {
  const route = routes.find((r) => r.path === path);
  return route!.canActivate![0] as CanActivateFn;
}

function profile(role: Profile['role'], isPlatformAdmin = false): Profile {
  return {
    id: 'u1',
    fullName: 'Persona',
    email: 'persona@petkeepers.test',
    role,
    centers: [],
    isPlatformAdmin,
  } as Profile;
}

describe('Guards de rutas', () => {
  const current = signal<Profile | null>(null);

  beforeEach(() => {
    current.set(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { profile: current } }],
    });
  });

  async function run(path: string): Promise<boolean | string> {
    const result = TestBed.runInInjectionContext(() =>
      guardOf(path)({} as never, {} as never),
    ) as Observable<boolean | UrlTree>;
    expect(isObservable(result)).toBe(true);
    const pending = firstValueFrom(result);
    TestBed.tick();
    const value = await pending;
    return value instanceof UrlTree ? TestBed.inject(Router).serializeUrl(value) : value;
  }

  it('la página de clínica solo es para veterinarios', async () => {
    current.set(profile('VETERINARIAN'));
    expect(await run('clinic')).toBe(true);

    current.set(profile('OWNER'));
    expect(await run('clinic')).toBe('/home');
  });

  it('la administración solo es para administradores de la plataforma', async () => {
    current.set(profile('VETERINARIAN'));
    expect(await run('admin')).toBe('/home');

    current.set(profile('OWNER', true));
    expect(await run('admin')).toBe(true);
  });

  it('espera a que se cargue el perfil antes de decidir', async () => {
    const result = TestBed.runInInjectionContext(() =>
      guardOf('clinic')({} as never, {} as never),
    ) as Observable<boolean | UrlTree>;
    let decided: boolean | UrlTree | undefined;
    result.subscribe((v) => (decided = v));

    TestBed.tick();
    expect(decided).toBeUndefined();

    current.set(profile('VETERINARIAN'));
    TestBed.tick();
    expect(decided).toBe(true);
  });
});
