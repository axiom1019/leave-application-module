/*
 * Settings (signatory order, CAO step, credits mode, pilot divisions, e-signature switch, form header,
 * HR notice email). Each one is a row in the settings table holding JSON; a missing or broken value
 * falls back to DEFAULT_SETTINGS. Only the system administrator saves them, and every save is logged.
 */
import { Prisma } from '@prisma/client';
import { DEFAULT_SETTINGS, type SettingsDto, type SettingsInput } from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { prisma } from '../../lib/prisma';
import { audit, type Db } from '../audit/audit.service';

type Key = keyof SettingsDto;
const KEYS = Object.keys(DEFAULT_SETTINGS) as Key[];

export async function readSettings(db: Db = prisma): Promise<SettingsDto> {
  const rows = await db.setting.findMany();
  const saved = new Map(rows.map((row) => [row.key, row.value]));
  const settings: Record<string, unknown> = {};
  for (const key of KEYS) {
    const value = saved.get(key);
    if (value === undefined || value === null) {
      settings[key] = DEFAULT_SETTINGS[key];
    } else {
      settings[key] = value;
    }
  }
  return settings as unknown as SettingsDto;
}

export async function saveSettings(actor: Actor, input: SettingsInput): Promise<SettingsDto> {
  return prisma.$transaction(async (tx) => {
    const before = await readSettings(tx);
    for (const key of KEYS) {
      const value = input[key] as Prisma.InputJsonValue;
      await tx.setting.upsert({
        where: { key },
        update: { value, updatedById: actor.employee.id },
        create: { key, value, updatedById: actor.employee.id },
      });
    }
    await audit(tx, actor, 'SAVE_SETTINGS', 'settings', { before, after: input });
    return readSettings(tx);
  });
}
