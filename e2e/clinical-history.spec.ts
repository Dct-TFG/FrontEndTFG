import { Browser, expect, Page, test } from '@playwright/test';

const run = Date.now().toString(36);
const PASSWORD = 'secreto123';

type Person = { name: string; email: string; license?: string; specialty?: string };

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

async function register(page: Page, role: 'owner' | 'vet', person: Person) {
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

async function addPet(page: Page, name: string) {
  await page.getByRole('button', { name: 'Añadir mascota' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Añadir mascota' });
  await dialog.getByRole('textbox', { name: 'Nombre' }).fill(name);
  await dialog.getByLabel('Especie').selectOption({ label: 'Perro' });
  await dialog.getByRole('textbox', { name: 'Raza' }).fill(pet.breed);
  await dialog.getByRole('textbox', { name: 'Fecha de nacimiento' }).fill(pet.birthDate);
  await dialog.getByRole('button', { name: 'Guardar mascota' }).click();
  await expect(page.getByRole('heading', { level: 3, name })).toBeVisible();
}

async function giveEditAccess(page: Page, petName: string, vetName: string) {
  await page.getByRole('button', { name: 'Accesos' }).click();
  const dialog = page.getByRole('dialog', { name: `Quién puede acceder a ${petName}` });
  await dialog.getByRole('searchbox').fill(vetName);
  const result = dialog.getByRole('listitem').filter({ hasText: vetName });
  await result.getByLabel(`Nivel de acceso de ${vetName}`).selectOption({ label: 'Edición' });
  await result.getByRole('button', { name: 'Dar acceso' }).click();
  await expect(dialog.getByRole('status')).toHaveText(
    `${vetName} ya puede consultar y editar el historial de ${petName}.`,
  );
  await dialog.getByRole('button', { name: 'Cerrar' }).click();
}

async function writeEntry(page: Page, petName: string) {
  await page.reload();
  await expect(page.getByRole('heading', { level: 3, name: petName })).toBeVisible();
  await page.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { level: 1, name: petName })).toBeVisible();

  const history = page.getByRole('region', { name: 'Historial clínico' });
  await history.getByRole('button', { name: 'Añadir entrada' }).click();
  await history.getByLabel('Tipo').selectOption({ label: 'Visita' });
  await history.getByRole('textbox', { name: 'Título' }).fill(entry.title);
  await history.getByRole('textbox', { name: 'Descripción' }).fill(entry.description);
  await history.getByRole('button', { name: 'Guardar entrada' }).click();
  await expect(history.getByText(entry.title)).toBeVisible();
}

async function deleteAccount(page: Page, person: Person, password = PASSWORD) {
  await page.getByRole('button', { name: person.name, exact: true }).click();
  await page.getByRole('button', { name: 'Borrar cuenta' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Borrar tu cuenta' });
  await dialog.getByLabel('Contraseña').fill(password);
  await dialog.getByRole('button', { name: 'Borrar mi cuenta' }).click();
  return dialog;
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
    await addPet(ownerPage, pet.name);
  });

  await test.step('la propietaria da acceso de edición a la veterinaria', async () => {
    await giveEditAccess(ownerPage, pet.name, vet.name);
  });

  await test.step('la veterinaria ve la mascota y añade una entrada', async () => {
    await writeEntry(vetPage, pet.name);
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

test('las dos partes borran su cuenta', async ({ browser }) => {
  test.setTimeout(120_000);
  const leaving = {
    name: 'Jordi Pons',
    email: `jordi.${run}@petkeepers.test`,
    license: `08/x${run}`,
    specialty: 'Cirugía',
  };
  const keeper = { name: 'Aina Roig', email: `aina.${run}@petkeepers.test` };
  const vetPage = await openSession(browser);
  const ownerPage = await openSession(browser);

  await register(vetPage, 'vet', leaving);
  await register(ownerPage, 'owner', keeper);
  await addPet(ownerPage, 'Lua');
  await giveEditAccess(ownerPage, 'Lua', leaving.name);
  await writeEntry(vetPage, 'Lua');

  await test.step('con una contraseña incorrecta no se borra nada', async () => {
    const dialog = await deleteAccount(vetPage, leaving, 'otra-contraseña');
    await expect(dialog.getByRole('alert')).toHaveText('La contraseña no es correcta.');
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);
  });

  await test.step('el veterinario borra su cuenta y su entrada queda sin nombre', async () => {
    await deleteAccount(vetPage, leaving);
    await expect(vetPage.getByRole('alert')).toHaveText(
      'Tu cuenta se ha borrado. Gracias por haber usado PetKeepers.',
    );

    await ownerPage.getByRole('button', { name: 'Ver historial' }).click();
    const history = ownerPage.getByRole('region', { name: 'Historial clínico' });
    await expect(history.getByText(entry.title)).toBeVisible();
    await expect(history.getByText('Veterinario eliminado')).toBeVisible();
    await expect(history.getByText(leaving.name)).toHaveCount(0);
  });

  await test.step('la propietaria borra su cuenta y ya no puede entrar', async () => {
    await deleteAccount(ownerPage, keeper);
    await expect(ownerPage.getByRole('alert')).toHaveText(
      'Tu cuenta se ha borrado. Gracias por haber usado PetKeepers.',
    );

    await ownerPage.getByRole('textbox', { name: 'Correo electrónico' }).fill(keeper.email);
    await ownerPage.getByRole('textbox', { name: 'Contraseña', exact: true }).fill(PASSWORD);
    await ownerPage.getByRole('button', { name: /^Iniciar sesión/ }).click();
    await expect(ownerPage.getByRole('alert')).toHaveText(
      'Correo electrónico o contraseña incorrectos.',
    );
  });
});

test('la propietaria borra una mascota con su historial', async ({ browser }) => {
  const carer = {
    name: 'Pau Vidal',
    email: `pau.${run}@petkeepers.test`,
    license: `08/p${run}`,
    specialty: 'Medicina general',
  };
  const keeper = { name: 'Marta Puig', email: `marta.${run}@petkeepers.test` };
  const vetPage = await openSession(browser);
  const ownerPage = await openSession(browser);

  await register(vetPage, 'vet', carer);
  await register(ownerPage, 'owner', keeper);
  await addPet(ownerPage, 'Kira');
  await giveEditAccess(ownerPage, 'Kira', carer.name);
  await writeEntry(vetPage, 'Kira');
  await addPet(ownerPage, 'Nala');

  await test.step('el veterinario no puede borrar la mascota', async () => {
    await expect(vetPage.getByRole('heading', { level: 1, name: 'Kira' })).toBeVisible();
    await expect(vetPage.getByRole('button', { name: 'Borrar a Kira' })).toHaveCount(0);
  });

  const dialog = ownerPage.getByRole('alertdialog', { name: '¿Borrar a Kira?' });

  await test.step('al cancelar no se borra nada', async () => {
    await ownerPage.getByRole('heading', { level: 3, name: 'Kira' }).click();
    await expect(ownerPage.getByRole('heading', { level: 1, name: 'Kira' })).toBeVisible();
    await ownerPage.getByRole('button', { name: 'Borrar a Kira' }).click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toHaveCount(0);

    await ownerPage.getByRole('button', { name: 'Borrar a Kira' }).click();
    await expect(dialog).toBeVisible();
    await ownerPage.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    const history = ownerPage.getByRole('region', { name: 'Historial clínico' });
    await expect(history.getByText(entry.title)).toBeVisible();
  });

  await test.step('la propietaria borra la mascota y conserva las demás', async () => {
    await ownerPage.getByRole('button', { name: 'Borrar a Kira' }).click();
    await dialog.getByRole('button', { name: 'Sí, borrar' }).click();
    await expect(ownerPage).toHaveURL(/\/home$/);
    await expect(ownerPage.getByRole('status')).toContainText(
      'Se ha borrado a Kira y todo su historial.',
    );
    await expect(ownerPage.getByRole('heading', { level: 3, name: 'Kira' })).toHaveCount(0);
    await expect(ownerPage.getByRole('heading', { level: 3, name: 'Nala' })).toBeVisible();

    await ownerPage.reload();
    await expect(ownerPage.getByRole('heading', { level: 3, name: 'Nala' })).toBeVisible();
    await expect(ownerPage.getByRole('heading', { level: 3, name: 'Kira' })).toHaveCount(0);
  });

  await test.step('el veterinario deja de tenerla entre sus pacientes', async () => {
    await vetPage.goto('/');
    await expect(
      vetPage.getByRole('heading', { name: 'Todavía no tienes mascotas a tu cargo' }),
    ).toBeVisible();
  });
});
