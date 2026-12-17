/*
 * Print styles of the wellness leave form (FORM-ASHRDD-031, A4), copied from the GAS app's
 * wellnessForm.ts. Tables and fixed sizes only.
 */
export const WELLNESS_CSS = `
  @page { size: A4; margin: 0.6in 0.7in; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #000; margin: 0; }
  .page { width: 6.85in; margin: 0 auto; }
  table { border-collapse: collapse; width: 100%; }
  td { vertical-align: top; padding: 5px 7px; }
  .bx td { border: 1px solid #000; }
  .hdr td { border: 1px solid #000; vertical-align: middle; }
  .title { font-size: 12pt; font-weight: bold; text-align: center; line-height: 1.35; }
  .ctl { font-size: 8pt; line-height: 1.6; }
  .lbl { font-weight: bold; width: 38%; }
  .sect { font-weight: bold; text-align: center; background: #d9d9d9; }
  .applicant { text-align: center; padding-top: 6px; }
  /* Room to sign by hand above the name (or the saved e-signature, sitting on the line). */
  .applicant .space { height: 52px; line-height: 52px; }
  .applicant .sig { max-height: 50px; }
  .applicant .ln { display: inline-block; width: 55%; border-top: 1px solid #000; padding-top: 2px; font-weight: bold; }
  .cap { font-size: 8.5pt; }
  .sigblock { text-align: center; margin-top: 8px; }
  .sigmark { height: 40px; line-height: 40px; }
  .sig { max-height: 40px; max-width: 180px; vertical-align: bottom; }
  .signame { border-top: 1px solid #000; width: 80%; margin: 0 auto; font-weight: bold; padding-top: 2px; }
  .sigcap { font-size: 8.5pt; }
  .forrd { text-align: left; font-size: 9.5pt; margin: 4px 0 0 30%; }
  .note { font-size: 7pt; color: #333; }
  .small { font-size: 8pt; }
  .tiny { font-size: 7pt; color: #222; }
  .center { text-align: center; }
  .break { page-break-before: always; }
  .rec td, .rec th { border: 1px solid #000; padding: 4px; font-size: 9pt; text-align: left; vertical-align: top; }
  .rec th { background: #eee; }
`;
