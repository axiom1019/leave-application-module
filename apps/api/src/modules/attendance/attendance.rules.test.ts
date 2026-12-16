/*
 * Matching device names to people and merging punches. Names are made up.
 */
import { describe, expect, it } from 'vitest';
import { daysOf, mergeDay, nameWords, suggestPeople, type PersonName } from './attendance.rules';

const person = (
  id: string,
  firstName: string,
  lastName: string,
  biometricId: string | null = null,
): PersonName => ({
  id,
  firstName,
  lastName,
  biometricId,
});

describe('nameWords', () => {
  it('drops accents, dots and initials', () => {
    expect(nameWords('María B. Peña-Cruz')).toEqual(['MARIA', 'PENA', 'CRUZ']);
  });
});

describe('suggestPeople', () => {
  const people = [
    person('a', 'Juan Miguel', 'Dela Cruz'),
    person('b', 'Ana', 'Santos'),
    person('c', 'Ana', 'Santos Reyes'),
    person('d', 'Pedro', 'Ramos', '77'),
  ];

  it('suggests the one person whose first and last names are in the device name', () => {
    const found = suggestPeople([{ acNo: '1', name: 'JUAN P. DELA CRUZ' }], people);
    expect(found.get('1')).toBe('a');
  });

  it('suggests nobody when two people fit, or the person already has a Biometric ID', () => {
    const found = suggestPeople(
      [
        { acNo: '2', name: 'ANA SANTOS REYES' },
        { acNo: '3', name: 'PEDRO RAMOS' },
      ],
      people,
    );
    expect(found.size).toBe(0);
  });

  it('suggests nobody when one person fits two AC-Nos.', () => {
    const found = suggestPeople(
      [
        { acNo: '4', name: 'JUAN DELA CRUZ' },
        { acNo: '5', name: 'JUAN M. DELA CRUZ' },
      ],
      people,
    );
    expect(found.size).toBe(0);
  });
});

describe('daysOf and mergeDay', () => {
  it('puts Morning and Afternoon on one day, blanks as null', () => {
    const days = daysOf([
      { date: '2026-11-27', part: 'AM', clockIn: '07:40', clockOut: '12:05' },
      { date: '2026-11-27', part: 'PM', clockIn: '', clockOut: '17:03' },
    ]);
    expect(days.get('2026-11-27')).toEqual({ amIn: '07:40', amOut: '12:05', pmIn: null, pmOut: '17:03' });
  });

  it('keeps old punches the new file leaves blank', () => {
    expect(
      mergeDay(
        { amIn: '07:40', amOut: '12:05', pmIn: '12:30', pmOut: null },
        { amIn: '07:41', amOut: null, pmIn: null, pmOut: '17:00' },
      ),
    ).toEqual({ amIn: '07:41', amOut: '12:05', pmIn: '12:30', pmOut: '17:00' });
  });
});
