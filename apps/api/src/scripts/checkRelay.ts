/*
 * `npm run relay:check [email]`: checks the Apps Script relay set in .env (gas-relay/README.md).
 * 1. health: the relay answers and accepts this server's signature;
 * 2. with an email address: sends one test email there from region10;
 * 3. saves a tiny test PDF in the relay's Drive folder and reads it back.
 * Prints what passed. The secret is never printed.
 */
import { env } from '../config/env';
import { relay } from '../modules/relay/relay.client';
import { RelayStorage } from '../modules/storage/storage.service';

const print = (text: string) => process.stdout.write(`${text}\n`);

async function step(name: string, run: () => Promise<string>): Promise<boolean> {
  try {
    print(`PASS  ${name}: ${await run()}`);
    return true;
  } catch (error) {
    const detail =
      error instanceof Error
        ? `${error.name === 'RelayError' ? '' : `${error.name}: `}${error.message}`
        : String(error);
    print(`FAIL  ${name}: ${detail}`);
    return false;
  }
}

async function main(): Promise<number> {
  if (env.APPS_SCRIPT_RELAY_URL === '') {
    print('APPS_SCRIPT_RELAY_URL is not set in .env (see gas-relay/README.md).');
    return 1;
  }
  const to = process.argv[2];
  const results: boolean[] = [];
  results[0] = await step('health', async () => {
    await relay().call('health');
    return "the relay accepted this server's signature";
  });
  if (!results[0]) return 1;
  if (to !== undefined) {
    results.push(
      await step('email', async () => {
        await relay().call('sendMail', {
          to,
          subject: 'Online Application for Leave: relay test',
          text: 'This is a test email from the leave app server, sent through the Apps Script relay as region10.\n\nYou can delete it.',
        });
        return `sent to ${to}; look in the inbox (and spam)`;
      }),
    );
  }
  results.push(
    await step('Drive file', async () => {
      const store = new RelayStorage();
      const bytes = Buffer.from(`%PDF-1.4\n% relay test ${new Date().toISOString()}\n%%EOF\n`);
      const key = await store.save('pdf', 'relay-test.pdf', bytes, 'application/pdf');
      const back = await store.read(key);
      if (back === null || !back.equals(bytes)) throw new Error(`saved as ${key} but could not read it back`);
      return `saved and read back (${key}) in "Form PDFs (restricted)"`;
    }),
  );
  return results.every(Boolean) ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
