/*
 * `npm run import:gas <file>`: imports the JSON file the GAS app's "Export data" button saved (see
 * docs/migrate-from-gas.md). Safe to run again: rows are matched by id. Prints how many rows went into
 * each table and every row it skipped, with the reason.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../lib/prisma';
import { importGasExport, reportLines } from '../modules/gasImport/gasImport.service';

const print = (text: string) => process.stdout.write(`${text}\n`);

async function main(): Promise<number> {
  const name = process.argv[2];
  if (name === undefined || name === '--help') {
    print('Usage: npm run import:gas <export file.json>');
    return 1;
  }
  // npm runs scripts from the project folder; read the path from where you typed the command.
  const file = path.resolve(process.env.INIT_CWD ?? process.cwd(), name);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    console.error(`Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
  print(`Importing ${file} …`);
  const report = await importGasExport(raw, {
    actorId: null,
    actorEmail: 'import:gas (command line)',
    requestId: `import-gas-${Date.now()}`,
  });
  print(reportLines(report).join('\n'));
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
