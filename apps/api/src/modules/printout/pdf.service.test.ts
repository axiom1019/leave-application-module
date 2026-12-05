/*
 * Renders a real PDF with headless Chromium (the database tests fake it). Skipped when no Chromium is
 * installed for playwright-core (set PDF_CHROMIUM_PATH, or run `npx playwright install chromium`).
 */
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { afterAll, describe, expect, it } from 'vitest';
import { closePdfBrowser, htmlToPdf } from './pdf.service';

const hasChromium = Boolean(process.env.PDF_CHROMIUM_PATH) || existsSync(chromium.executablePath());

afterAll(async () => {
  await closePdfBrowser();
});

describe('htmlToPdf', () => {
  it.skipIf(!hasChromium)(
    'turns the form HTML into a PDF',
    async () => {
      const html =
        '<!DOCTYPE html><html><head><style>@page{size:8.5in 13in;margin:0.4in}</style></head><body>APPLICATION FOR LEAVE</body></html>';
      const pdf = await htmlToPdf(html);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(500);
    },
    30_000,
  );
});
