import { HttpErrorResponse } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDistance } from '../mainPage/directory/format-distance';
import { toApiError } from '../services/api-error';
import { localeFor, localIsoDate, petAge } from './pet-utils';
import { isMissingChunk } from './stale-build';

describe('petAge', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  function ageOn(today: string, birth: string) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(today));
    return petAge(birth);
  }

  it('usa recién nacido, meses o años según la edad', () => {
    expect(ageOn('2026-12-27T12:00:00Z', '2026-12-10')).toEqual({
      key: 'dashboard.pets.age.newborn',
      count: 0,
    });
    expect(ageOn('2026-12-27T12:00:00Z', '2026-11-27')).toEqual({
      key: 'dashboard.pets.age.month',
      count: 1,
    });
    expect(ageOn('2026-12-27T12:00:00Z', '2026-03-01')).toEqual({
      key: 'dashboard.pets.age.months',
      count: 9,
    });
    expect(ageOn('2026-12-27T12:00:00Z', '2025-12-27')).toEqual({
      key: 'dashboard.pets.age.year',
      count: 1,
    });
    expect(ageOn('2026-12-27T12:00:00Z', '2019-04-10')).toEqual({
      key: 'dashboard.pets.age.years',
      count: 7,
    });
  });

  it('no cuenta el mes hasta que llega el día', () => {
    expect(ageOn('2026-12-26T12:00:00Z', '2025-12-27').count).toBe(11);
  });
});

describe('fechas e idioma', () => {
  it('formatea la fecha local sin desplazarla a UTC', () => {
    expect(localIsoDate(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('elige la configuración regional de cada idioma', () => {
    expect(localeFor('ca')).toBe('ca-ES');
    expect(localeFor('en')).toBe('en-GB');
    expect(localeFor('es')).toBe('es-ES');
    expect(localeFor('fr')).toBe('es-ES');
  });
});

describe('formatDistance', () => {
  it('muestra metros por debajo de un kilómetro y kilómetros con un decimal', () => {
    expect(formatDistance(0.25, 'es-ES')).toBe('250 m');
    expect(formatDistance(1.26, 'es-ES')).toBe('1,3 km');
    expect(formatDistance(12, 'en-GB')).toBe('12 km');
  });
});

describe('toApiError', () => {
  it('usa el mensaje de la API, también si son varios errores de validación', () => {
    const single = new HttpErrorResponse({ status: 403, error: { message: 'Sin permiso' } });
    expect(toApiError(single, 'x').message).toBe('Sin permiso');

    const list = new HttpErrorResponse({ status: 400, error: { message: ['Uno', 'Dos'] } });
    expect(toApiError(list, 'x').message).toBe('Uno. Dos');
  });

  it('distingue la falta de conexión y usa el texto por defecto en el resto', () => {
    expect(toApiError(new HttpErrorResponse({ status: 0 }), 'x').message).toBe(
      'No se puede conectar con el servidor.',
    );
    expect(toApiError(new HttpErrorResponse({ status: 500 }), 'Por defecto').message).toBe(
      'Por defecto',
    );
    expect(toApiError(new Error('otro'), 'Por defecto').message).toBe('Por defecto');
  });
});

describe('isMissingChunk', () => {
  it('reconoce el error de un módulo que ya no existe tras un despliegue', () => {
    expect(
      isMissingChunk(new TypeError('Failed to fetch dynamically imported module: /chunk-ABC.js')),
    ).toBe(true);
    expect(isMissingChunk(new Error('Importing a module script failed.'))).toBe(true);
    expect(isMissingChunk(new Error('Otro error'))).toBe(false);
    expect(isMissingChunk('texto')).toBe(false);
  });
});
