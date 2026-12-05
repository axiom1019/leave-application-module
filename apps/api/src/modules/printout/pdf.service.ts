/*
 * Turns the printable form (HTML) into a PDF with headless Chromium, the same page the browser's Print
 * shows. The GAS app used Apps Script's HTML-to-PDF converter. One browser is started on first use and
 * kept; each PDF gets its own page. PDF_CHROMIUM_PATH points at Chromium in Docker.
 */
import { chromium, type Browser } from 'playwright-core';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';

let browser: Promise<Browser> | null = null;

function launch(): Promise<Browser> {
  browser ??= chromium
    .launch({
      executablePath: env.PDF_CHROMIUM_PATH || undefined,
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    })
    .catch((error: unknown) => {
      browser = null;
      throw error;
    });
  return browser;
}

/** The form as PDF bytes. Page size and margins come from the form's own @page rule. */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const page = await (await launch()).newPage();
  try {
    await page.setContent(html, { waitUntil: 'load' });
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await page.close();
  }
}

/** Closes the browser (tests and shutdown). */
export async function closePdfBrowser(): Promise<void> {
  if (browser !== null) {
    const open = browser;
    browser = null;
    await (
      await open
    )
      .close()
      .catch((error: unknown) => logger.warn({ err: error }, 'PDF browser close failed'));
  }
}
