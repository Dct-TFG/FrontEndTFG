import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccessLevel, PetDetail, PetsService } from '../../services/pets.service';
import { localIsoDate } from '../../shared/pet-utils';
import { PetProfileCard } from './pet-profile';

function dog(accessLevel: AccessLevel): PetDetail {
  return {
    id: 'pet-1',
    ownerId: 'owner-1',
    name: 'Toby',
    species: 'DOG',
    breed: 'Mestizo',
    birthDate: '2019-04-10T00:00:00.000Z',
    sex: null,
    neutered: null,
    microchip: null,
    hasPhoto: false,
    accessLevel,
    ownerName: 'Laia Ferrer',
    speciesProfile: {
      species: 'DOG',
      size: null,
      potentiallyDangerous: false,
      leishmaniaStatus: 'NOT_TESTED',
      leishmaniaTestDate: null,
    },
  };
}

function daysFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localIsoDate(date);
}

describe('PetProfileCard', () => {
  const service = {
    updateBasics: vi.fn(),
    updateDogProfile: vi.fn(),
    updateCatProfile: vi.fn(),
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    await TestBed.configureTestingModule({
      imports: [PetProfileCard],
      providers: [
        provideTranslateService({ lang: 'es' }),
        { provide: PetsService, useValue: service },
      ],
    }).compileComponents();
  });

  function setup(pet: PetDetail) {
    const fixture = TestBed.createComponent(PetProfileCard);
    fixture.componentRef.setInput('pet', pet);
    fixture.detectChanges();
    const card = fixture.componentInstance;
    const emitted: PetDetail[] = [];
    card.updated.subscribe((p) => emitted.push(p));
    card.open();
    return { card, emitted };
  }

  const submit = (card: PetProfileCard) => card.save(new Event('submit'));

  it('solo envía los datos comunes que han cambiado', async () => {
    const pet = dog('OWNER');
    const saved = { ...pet, sex: 'MALE' as const };
    service.updateBasics.mockResolvedValue(saved);
    const { card, emitted } = setup(pet);

    card.form.sex = 'MALE';
    await submit(card);

    expect(service.updateBasics).toHaveBeenCalledWith('pet-1', { sex: 'MALE' });
    expect(service.updateDogProfile).not.toHaveBeenCalled();
    expect(emitted).toEqual([saved]);
    expect(card.editing()).toBe(false);
    expect(card.saved()).toBe(true);
  });

  it('no llama a la API si no hay cambios', async () => {
    const { card, emitted } = setup(dog('OWNER'));
    await submit(card);

    expect(service.updateBasics).not.toHaveBeenCalled();
    expect(service.updateDogProfile).not.toHaveBeenCalled();
    expect(emitted).toEqual([]);
    expect(card.editing()).toBe(false);
  });

  it('quita los espacios del microchip y rechaza los que no tienen 15 cifras', async () => {
    service.updateBasics.mockResolvedValue(dog('OWNER'));
    const { card } = setup(dog('OWNER'));

    card.form.microchip = '941 000 01234';
    await submit(card);
    expect(card.error()).toBe('dashboard.profile.errorMicrochip');
    expect(service.updateBasics).not.toHaveBeenCalled();

    card.form.microchip = '941 000 012 345 678';
    await submit(card);
    expect(service.updateBasics).toHaveBeenCalledWith('pet-1', { microchip: '941000012345678' });
  });

  it('el propietario no envía resultados de pruebas aunque cambien en el formulario', async () => {
    service.updateDogProfile.mockResolvedValue(dog('OWNER'));
    const { card } = setup(dog('OWNER'));

    expect(card.canRecordTests()).toBe(false);
    card.form.size = 'LARGE';
    card.form.tests[0] = { key: 'leishmania', status: 'POSITIVE', date: daysFromToday(-5) };
    await submit(card);

    expect(service.updateDogProfile).toHaveBeenCalledWith('pet-1', { size: 'LARGE' });
  });

  it('el veterinario con edición registra la prueba con su fecha', async () => {
    service.updateDogProfile.mockResolvedValue(dog('EDIT'));
    const { card } = setup(dog('EDIT'));
    const date = daysFromToday(-5);

    card.form.tests[0] = { key: 'leishmania', status: 'NEGATIVE', date };
    await submit(card);

    expect(service.updateBasics).not.toHaveBeenCalled();
    expect(service.updateDogProfile).toHaveBeenCalledWith('pet-1', {
      leishmaniaStatus: 'NEGATIVE',
      leishmaniaTestDate: date,
    });
  });

  it('distingue una fecha de prueba futura de una anterior al nacimiento', async () => {
    const { card } = setup(dog('EDIT'));

    card.form.tests[0] = { key: 'leishmania', status: 'POSITIVE', date: daysFromToday(2) };
    await submit(card);
    expect(card.error()).toBe('dashboard.profile.errorTestFuture');

    card.form.tests[0] = { key: 'leishmania', status: 'POSITIVE', date: '2019-04-09' };
    await submit(card);
    expect(card.error()).toBe('dashboard.profile.errorTestBeforeBirth');

    card.form.tests[0] = { key: 'leishmania', status: 'POSITIVE', date: '2019-04-10' };
    service.updateDogProfile.mockResolvedValue(dog('EDIT'));
    await submit(card);
    expect(card.error()).toBeNull();
    expect(service.updateDogProfile).toHaveBeenCalledTimes(1);
  });

  it('al marcar la prueba como no realizada borra la fecha', async () => {
    const pet = dog('EDIT');
    pet.speciesProfile = {
      species: 'DOG',
      size: null,
      potentiallyDangerous: false,
      leishmaniaStatus: 'NEGATIVE',
      leishmaniaTestDate: '2024-01-15',
    };
    service.updateDogProfile.mockResolvedValue(pet);
    const { card } = setup(pet);

    card.form.tests[0].status = 'NOT_TESTED';
    await submit(card);

    expect(service.updateDogProfile).toHaveBeenCalledWith('pet-1', {
      leishmaniaStatus: 'NOT_TESTED',
      leishmaniaTestDate: null,
    });
  });

  it('explica que el microchip ya existe cuando la API responde 409', async () => {
    service.updateBasics.mockRejectedValue(new HttpErrorResponse({ status: 409 }));
    const { card } = setup(dog('OWNER'));

    card.form.microchip = '941000012345678';
    await submit(card);

    expect(card.error()).toBe('dashboard.profile.errorMicrochipTaken');
    expect(card.editing()).toBe(true);
    expect(card.saving()).toBe(false);
  });

  it('si falla el segundo guardado conserva lo que ya se guardó', async () => {
    const afterBasics = { ...dog('OWNER'), sex: 'FEMALE' as const };
    service.updateBasics.mockResolvedValue(afterBasics);
    service.updateDogProfile.mockRejectedValue(new HttpErrorResponse({ status: 500 }));
    const { card, emitted } = setup(dog('OWNER'));

    card.form.sex = 'FEMALE';
    card.form.size = 'SMALL';
    await submit(card);

    expect(emitted).toEqual([afterBasics]);
    expect(card.error()).toBe('dashboard.profile.errorSave');
  });

  it('un veterinario de solo lectura no puede editar', () => {
    const fixture = TestBed.createComponent(PetProfileCard);
    fixture.componentRef.setInput('pet', dog('VIEW'));
    expect(fixture.componentInstance.canEdit()).toBe(false);
  });
});
