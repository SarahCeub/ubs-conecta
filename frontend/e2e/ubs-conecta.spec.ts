import { expect, test } from '@playwright/test';

test('cidadão acessa portal, verifica vínculo e navega para consultas', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'UBS Conecta' })).toBeVisible();

  await page.getByRole('button', { name: /cidadã \(maria/i }).click();
  await expect(page.getByText(/ubs 01 asa norte/i)).toBeVisible();

  await page.getByRole('button', { name: /agendar consulta nesta ubs/i }).click();
  await expect(
    page.getByRole('heading', { name: /agendamento de consultas/i }),
  ).toBeVisible();
});
