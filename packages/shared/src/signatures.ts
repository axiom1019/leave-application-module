/*
 * Specimen signatures: anyone may save one image (drawn or scanned) under "My signature". It prints
 * over their name as the applicant, and E-sign places it on a signatory's section. The image is kept
 * in private storage (a server folder or a private Drive folder).
 */
import { z } from 'zod';

/** PUT /api/signatures/me */
export const uploadSignatureInput = z.object({
  /** PNG data, base64 without the data: prefix. About 300 KB at most after the browser resizes it. */
  pngBase64: z
    .string()
    .min(100)
    .max(400_000)
    .regex(/^[A-Za-z0-9+/=]+$/),
});

export interface MySignatureDto {
  pngBase64: string | null;
}
