/*
 * The sample data `npm run db:seed` loads: the Region 10 divisions, sample holidays, default settings,
 * and one test person per role, so you can try every flow on your own computer.
 * Test people use the reserved ".test" domain, so no email can ever reach a real person.
 */
import type { EmploymentType, Role } from '@prisma/client';

/** DHSUD Region 10 offices (same list as the GAS app's setup.ts). ORD and Legal have no Division Chief. */
export const DIVISIONS = [
  { code: 'ORD', name: 'Office of the Regional Director', noChief: true },
  { code: 'AFD', name: 'Administrative and Finance Division', noChief: false },
  { code: 'HREDRD', name: 'Housing and Real Estate Development Regulation Division', noChief: false },
  { code: 'HOACDD', name: 'Homeowners Associations and Community Development Division', noChief: false },
  {
    code: 'ELUPDD',
    name: 'Environmental, Land Use and Urban Planning and Development Division',
    noChief: false,
  },
  { code: 'PHSD', name: 'Public Housing and Settlements Division', noChief: false },
  { code: 'LEGAL', name: 'Legal Unit', noChief: true },
];

/**
 * Sample holidays for trying the working-day count. NOT the official list: HR enters the dates from
 * each year's proclamation under Setup → Holidays.
 */
export const HOLIDAYS = [
  { date: '2026-01-01', name: "New Year's Day" },
  { date: '2026-04-02', name: 'Maundy Thursday' },
  { date: '2026-04-03', name: 'Good Friday' },
  { date: '2026-04-09', name: 'Araw ng Kagitingan' },
  { date: '2026-05-01', name: 'Labor Day' },
  { date: '2026-06-12', name: 'Independence Day' },
  { date: '2026-08-31', name: 'National Heroes Day' },
  { date: '2026-11-30', name: 'Bonifacio Day' },
  { date: '2026-12-08', name: 'Feast of the Immaculate Conception' },
  { date: '2026-12-24', name: 'Christmas Eve' },
  { date: '2026-12-25', name: 'Christmas Day' },
  { date: '2026-12-30', name: 'Rizal Day' },
  { date: '2026-12-31', name: 'Last Day of the Year' },
  { date: '2027-01-01', name: "New Year's Day" },
  { date: '2027-03-25', name: 'Maundy Thursday' },
  { date: '2027-03-26', name: 'Good Friday' },
  { date: '2027-04-09', name: 'Araw ng Kagitingan' },
  { date: '2027-05-01', name: 'Labor Day' },
  { date: '2027-06-12', name: 'Independence Day' },
];

/** Default settings (from the GAS app's DEFAULT_SETTINGS). The administrator changes them under Setup → Settings. */
export const DEFAULT_SETTINGS: Record<string, unknown> = {
  agencyName: 'Department of Human Settlements and Urban Development - Region 10',
  agencyAddress: '2nd Floor, Limketkai Gateway Tower 2, Limketkai Center, Lapasan, Cagayan de Oro City',
  signatoryFlow: [
    { signatory: 'DIVISION_CHIEF', section: '7B' },
    { signatory: 'SUPERVISING_AO', section: '7A' },
    { signatory: 'REGIONAL_DIRECTOR', section: '7C' },
  ],
  leaveCreditsMode: 'LEAVE_CARD',
  pilotDivisionIds: [],
  esignEnabled: false,
  profileSelfEdit: true,
  caoRecommends: true,
  hrNotifyEmail: '',
};

export interface TestPerson {
  /** Short name for the dev-only "sign in as" switch (like the GAS app's ?as=staff). */
  key: string;
  email: string;
  firstName: string;
  lastName: string;
  divisionCode: string;
  position: string;
  employmentType: EmploymentType;
  roles: Role[];
  /** Makes this person the chief of their division. */
  chiefOfDivision?: boolean;
}

export const TEST_PEOPLE: TestPerson[] = [
  {
    key: 'staff',
    email: 'staff@leave.test',
    firstName: 'Juan',
    lastName: 'Dela Cruz',
    divisionCode: 'AFD',
    position: 'Administrative Assistant II',
    employmentType: 'REGULAR',
    roles: [],
  },
  {
    key: 'cos',
    email: 'cos@leave.test',
    firstName: 'Maria',
    lastName: 'Santos',
    divisionCode: 'AFD',
    position: 'Contract of Service Worker',
    employmentType: 'COS',
    roles: [],
  },
  {
    key: 'chief',
    email: 'chief@leave.test',
    firstName: 'Pedro',
    lastName: 'Reyes',
    divisionCode: 'AFD',
    position: 'Chief Administrative Officer',
    employmentType: 'REGULAR',
    roles: ['DIVISION_CHIEF'],
    chiefOfDivision: true,
  },
  {
    key: 'ao',
    email: 'ao@leave.test',
    firstName: 'Ana',
    lastName: 'Garcia',
    divisionCode: 'AFD',
    position: 'Supervising Administrative Officer',
    employmentType: 'REGULAR',
    roles: ['SUPERVISING_AO'],
  },
  {
    key: 'cao',
    email: 'cao@leave.test',
    firstName: 'Jose',
    lastName: 'Mendoza',
    divisionCode: 'AFD',
    position: 'Chief Administrative Officer',
    employmentType: 'REGULAR',
    roles: ['CAO'],
  },
  {
    key: 'rd',
    email: 'rd@leave.test',
    firstName: 'Rosa',
    lastName: 'Villanueva',
    divisionCode: 'ORD',
    position: 'Regional Director',
    employmentType: 'REGULAR',
    roles: ['REGIONAL_DIRECTOR'],
  },
  {
    key: 'oic',
    email: 'oic@leave.test',
    firstName: 'Carlos',
    lastName: 'Bautista',
    divisionCode: 'HREDRD',
    position: 'Division Chief',
    employmentType: 'REGULAR',
    roles: ['DIVISION_CHIEF'],
    chiefOfDivision: true,
  },
  {
    key: 'hr',
    email: 'hr@leave.test',
    firstName: 'Liza',
    lastName: 'Ramos',
    divisionCode: 'AFD',
    position: 'Administrative Officer IV (HR)',
    employmentType: 'REGULAR',
    roles: ['HR'],
  },
  {
    key: 'admin',
    email: 'admin@leave.test',
    firstName: 'System',
    lastName: 'Administrator',
    divisionCode: 'ORD',
    position: 'System Administrator',
    employmentType: 'REGULAR',
    roles: ['ADMIN', 'HR'],
  },
];
