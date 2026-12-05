/*
 * Specimen signatures: each signatory saves one image (drawn or scanned) under "My signature".
 * E-sign places it on their section. The image is kept in a private Drive folder.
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
