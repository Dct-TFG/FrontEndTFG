import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from '../api.config';
import { PetsService } from './pets.service';

describe('PetsService', () => {
  let service: PetsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PetsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('pide las mascotas propias y las compartidas', async () => {
    const mine = service.list();
    http.expectOne({ method: 'GET', url: `${API_URL}/pets` }).flush([]);
    await expect(mine).resolves.toEqual([]);

    const shared = service.sharedWithMe();
    http.expectOne({ method: 'GET', url: `${API_URL}/pets/shared-with-me` }).flush([]);
    await expect(shared).resolves.toEqual([]);
  });

  it('envía cada parte del perfil a su ruta', async () => {
    const basics = service.updateBasics('p1', { microchip: null });
    const req = http.expectOne({ method: 'PATCH', url: `${API_URL}/pets/p1` });
    expect(req.request.body).toEqual({ microchip: null });
    req.flush({ id: 'p1' });
    await basics;

    const dog = service.updateDogProfile('p1', { size: 'GIANT' });
    http.expectOne({ method: 'PATCH', url: `${API_URL}/pets/p1/dog-profile` }).flush({});
    await dog;

    const cat = service.updateCatProfile('p1', { fivStatus: 'NEGATIVE' });
    http.expectOne({ method: 'PATCH', url: `${API_URL}/pets/p1/cat-profile` }).flush({});
    await cat;
  });

  it('crea y edita entradas del historial', async () => {
    const payload = {
      type: 'VISIT' as const,
      date: '2026-12-01T10:00:00.000Z',
      title: 'Revisión',
      description: 'Bien',
    };
    const created = service.createEntry('p1', payload);
    const post = http.expectOne({ method: 'POST', url: `${API_URL}/pets/p1/entries` });
    expect(post.request.body).toEqual(payload);
    post.flush({ id: 'e1' });
    await created;

    const updated = service.updateEntry('e1', {
      ...payload,
      updatedAt: '2026-12-01T10:05:00.000Z',
    });
    const patch = http.expectOne({ method: 'PATCH', url: `${API_URL}/entries/e1` });
    expect(patch.request.body.updatedAt).toBe('2026-12-01T10:05:00.000Z');
    patch.flush({ id: 'e1' });
    await updated;
  });

  it('sube los archivos con el nombre de campo que espera la API', async () => {
    const image = new File([new Uint8Array([1])], 'luna.png', { type: 'image/png' });

    const photo = service.uploadPhoto('p1', image);
    const put = http.expectOne({ method: 'PUT', url: `${API_URL}/pets/p1/photo` });
    expect((put.request.body as FormData).get('photo')).toBeInstanceOf(File);
    put.flush({ hasPhoto: true });
    await expect(photo).resolves.toEqual({ hasPhoto: true });

    const attachment = service.uploadAttachment('e1', image);
    const post = http.expectOne({ method: 'POST', url: `${API_URL}/entries/e1/attachments` });
    expect((post.request.body as FormData).get('file')).toBeInstanceOf(File);
    post.flush({ id: 'a1' });
    await attachment;
  });

  it('descarga fotos y adjuntos como blob', async () => {
    const download = service.attachment('e1', 'a1');
    const req = http.expectOne(`${API_URL}/entries/e1/attachments/a1`);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF']));
    await expect(download).resolves.toBeInstanceOf(Blob);
  });
});
