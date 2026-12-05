/*
 * Runs before every database test file: saved files go to memory, and the PDF is faked (the real
 * Chromium render is checked once in pdf.service.test.ts) so filing stays fast.
 */
import { beforeEach, vi } from 'vitest';
import { setStorage } from '../modules/storage/storage.service';
import { memoryStorage } from './memoryStorage';

vi.mock('../modules/printout/pdf.service', () => ({
  htmlToPdf: vi.fn(async (html: string) => Buffer.from(`%PDF-test\n${html.length}`)),
  closePdfBrowser: vi.fn(async () => undefined),
}));

beforeEach(() => {
  memoryStorage.stored.clear();
  setStorage(memoryStorage);
});
