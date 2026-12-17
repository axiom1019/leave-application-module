/*
 * Print styles of CSC Form No. 6 (8.5 x 13 in, long bond), copied from the GAS app's form6.ts.
 * Tables and fixed sizes only, so the browser's Print and the PDF look the same.
 */
export const FORM6_CSS = `
  @page { size: 8.5in 13in; margin: 0.45in 0.5in; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #000; margin: 0; }
  .page { width: 7.5in; margin: 0 auto; }
  table { border-collapse: collapse; width: 100%; }
  td { vertical-align: top; padding: 3px 5px; }
  .bx td, td.bx { border: 1px solid #000; }
  .hdr td { border: none; padding: 0; }
  .small { font-size: 7.5pt; }
  .tiny { font-size: 6.8pt; color: #222; }
  .center { text-align: center; }
  .right { text-align: right; }
  .title { font-size: 15pt; font-weight: bold; letter-spacing: 1px; text-align: center; padding: 6px 0 8px; }
  .sect { font-weight: bold; text-align: center; background: #d9d9d9; border: 1px solid #000; padding: 3px; }
  .lbl { font-size: 8pt; font-weight: bold; }
  .val { font-size: 10pt; min-height: 14px; }
  .cb { display: inline-block; width: 10px; height: 10px; border: 1px solid #000; font-size: 8pt; line-height: 10px; text-align: center; font-weight: bold; margin-right: 4px; vertical-align: middle; }
  .ln { display: inline-block; border-bottom: 1px solid #000; min-height: 12px; vertical-align: bottom; }
  .opt { margin: 2px 0; }
  .sigblock { text-align: center; margin-top: 8px; }
  .sigmark { height: 38px; line-height: 38px; }
  .sig { max-height: 38px; max-width: 170px; vertical-align: bottom; }
  .signame { border-top: 1px solid #000; width: 75%; margin: 0 auto; font-weight: bold; padding-top: 2px; }
  .sigcap { font-size: 8pt; }
  .forrd { text-align: left; font-size: 9.5pt; margin: 4px 0 0 30%; }
  .note { font-size: 7pt; color: #333; }
  .cred td { border: 1px solid #000; text-align: center; font-size: 8.5pt; padding: 2px; }
  .break { page-break-before: always; }
  .rec td, .rec th { border: 1px solid #000; padding: 4px; font-size: 9pt; text-align: left; vertical-align: top; }
  .rec th { background: #eee; }
  .head td { border: none; padding: 0; vertical-align: middle; }
  .agency { text-align: center; line-height: 1.35; }
  .agency .nm { font-weight: bold; font-size: 10pt; text-transform: uppercase; white-space: nowrap; }
  .agency .ad { font-weight: bold; font-style: italic; font-size: 8.5pt; }
  .stamp { border: 1px dashed #555; font-size: 7.5pt; padding: 4px 10px 22px; text-align: center; white-space: nowrap; }
  .nm3 td { border: none; padding: 0 4px; text-align: center; }
  .nm3 .h { font-size: 8.5pt; }
  .nm3 .v { font-size: 10pt; font-weight: bold; text-transform: uppercase; }
  .office { font-size: 10pt; font-weight: bold; text-transform: uppercase; color: #8b1a2b; margin: 6px 0 2px 16px; }
  .two td { border: none; padding: 0 2px; width: 50%; vertical-align: bottom; }
  .two .signame { width: 95%; }
  .row3 td { border: none; padding: 0 2px; vertical-align: bottom; white-space: nowrap; }
  .row3 td.u { border-bottom: 1px solid #000; font-weight: bold; text-align: center; font-size: 9.5pt; white-space: normal; }
  .inl { display: inline-block; border-bottom: 1px solid #000; font-weight: bold; padding: 0 6px; min-width: 1.2in; text-align: center; }
`;
