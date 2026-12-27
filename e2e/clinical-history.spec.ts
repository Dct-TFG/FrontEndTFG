import { Browser, expect, Page, test } from '@playwright/test';

const run = Date.now().toString(36);
const PASSWORD = 'secreto123';

const owner = { name: 'Núria Camps', email: `nuria.${run}@petkeepers.test` };
const vet = {
  name: 'Clara Serra',
  email: `clara.${run}@petkeepers.test`,
  license: `08/${run}`,
  specialty: 'Medicina general',
};
const pet = { name: 'Bruno', breed: 'Mestizo', birthDate: '2020-03-01' };
const entry = { title: 'Revisión anual', description: 'Exploración general sin hallazgos.' };

async function openSession(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  return page;
}

async function register(
  page: Page,
  role: 'owner' | 'vet',
  person: { name: string; email: string; license?: string; specialty?: string },
) {
  await page
    .getByRole('button', { name: role === 'owner' ? 'Soy propietario' : 'Soy profesional' })
    .click();
  await page.getByRole('button', { name: 'Crea tu cuenta' }).click();
  await page.getByRole('textbox', { name: 'Nombre completo' }).fill(person.name);
  if (role === 'vet') {
    await page.getByRole('textbox', { name: 'Número de colegiado' }).fill(person.license!);
    await page.getByRole('textbox', { name: 'Especialidad' }).fill(person.specialty!);
  }
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(person.email);
  await page.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(PASSWORD);
  await page.getByRole('textbox', { name: 'Confirmar contraseña' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear mi cuenta' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: `Qué bien verte, ${person.name}.` }),
  ).toBeVisible();
}

test('el propietario comparte el historial y el veterinario escribe en él', async ({ browser }) => {
  const vetPage = await openSession(browser);
  const ownerPage = await openSession(browser);

  await test.step('la veterinaria se registra y aún no tiene pacientes', async () => {
    await register(vetPage, 'vet', vet);
    await expect(
      vetPage.getByRole('heading', { name: 'Todavía no tienes mascotas a tu cargo' }),
    ).toBeVisible();
  });

  await test.step('la propietaria se registra y añade una mascota', async () => {
    await register(ownerPage, 'owner', owner);
    await ownerPage.getByRole('button', { name: 'Añadir mascota' }).first().click();
    const dialog = ownerPage.getByRole('dialog', { name: 'Añadir mascota' });
    await dialog.getByRole('textbox', { name: 'Nombre' }).fill(pet.name);
    await dialog.getByLabel('Especie').selectOption({ label: 'Perro' });
    await dialog.getByRole('textbox', { name: 'Raza' }).fill(pet.breed);
    await dialog.getByRole('textbox', { name: 'Fecha de nacimiento' }).fill(pet.birthDate);
    await dialog.getByRole('button', { name: 'Guardar mascota' }).click();
    await expect(ownerPage.getByRole('heading', { level: 3, name: pet.name })).toBeVisible();
  });

  await test.step('la propietaria da acceso de edición a la veterinaria', async () => {
    await ownerPage.getByRole('button', { name: 'Accesos' }).click();
    const dialog = ownerPage.getByRole('dialog', { name: `Quién puede acceder a ${pet.name}` });
    await dialog.getByRole('searchbox').fill(vet.name);
    await dialog.getByLabel(`Nivel de acceso de ${vet.name}`).selectOption({ label: 'Edición' });
    await dialog.getByRole('button', { name: 'Dar acceso' }).click();
    await expect(dialog.getByRole('status')).toHaveText(
      `${vet.name} ya puede consultar y editar el historial de ${pet.name}.`,
    );
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('la veterinaria ve la mascota y añade una entrada', async () => {
    await vetPage.reload();
    await expect(vetPage.getByRole('heading', { level: 3, name: pet.name })).toBeVisible();
    await vetPage.getByRole('button', { name: 'Ver ficha' }).click();
    await expect(vetPage.getByRole('heading', { level: 1, name: pet.name })).toBeVisible();

    const history = vetPage.getByRole('region', { name: 'Historial clínico' });
    await history.getByRole('button', { name: 'Añadir entrada' }).click();
    await history.getByLabel('Tipo').selectOption({ label: 'Visita' });
    await history.getByRole('textbox', { name: 'Título' }).fill(entry.title);
    await history.getByRole('textbox', { name: 'Descripción' }).fill(entry.description);
    await history.getByRole('button', { name: 'Guardar entrada' }).click();
    await expect(history.getByText(entry.title)).toBeVisible();
  });

  await test.step('la propietaria encuentra la entrada en el historial', async () => {
    await ownerPage.getByRole('button', { name: 'Ver historial' }).click();
    const history = ownerPage.getByRole('region', { name: 'Historial clínico' });
    await expect(history.getByText(entry.title)).toBeVisible();
    await expect(history.getByText(entry.description)).toBeVisible();
    await expect(history.getByText(vet.name)).toBeVisible();
    await expect(history.getByRole('button', { name: 'Añadir entrada' })).toHaveCount(0);
  });

  await test.step('al quitar el acceso la veterinaria deja de ver la mascota', async () => {
    await ownerPage.getByRole('link', { name: 'Mis mascotas' }).click();
    await ownerPage.getByRole('button', { name: 'Accesos' }).click();
    const dialog = ownerPage.getByRole('dialog', { name: `Quién puede acceder a ${pet.name}` });
    await dialog.getByRole('button', { name: 'Quitar acceso' }).click();
    await dialog.getByRole('button', { name: 'Sí, quitar' }).click();
    await expect(dialog.getByText(`Nadie más tiene acceso a ${pet.name}`)).toBeVisible();

    await vetPage.goto('/');
    await expect(
      vetPage.getByRole('heading', { name: 'Todavía no tienes mascotas a tu cargo' }),
    ).toBeVisible();
  });
});
