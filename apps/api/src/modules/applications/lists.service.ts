/*
 * Reading applications: one in full (only for people allowed to see it), "My applications", the
 * signatory's inbox (only what waits for them), and HR's list of everything with filters.
 */
import type { Prisma } from '@prisma/client';
import {
  seesLeave,
  seesLeaveOf,
  APPLICATION_STATUSES,
  type ApplicationDetail,
  type ApplicationStatus,
  type ApplicationSummary,
} from '@leave/shared';
import type { Actor } from '../../lib/actor';
import { AppError } from '../../lib/errors';
import { prisma } from '../../lib/prisma';
import { rolesOf } from '../../middleware/authorize';
import { activeSignatures, loadApp, loadCtx, toApp } from './applications.model';
import { detail, summary } from './applications.dto';
import { canSignNow, canView, typeOf } from './signers';

const withSteps = { steps: true } as const;

export async function getApplication(actor: Actor, applicationId: string): Promise<ApplicationDetail> {
  const ctx = await loadCtx(prisma);
  const app = await loadApp(prisma, applicationId);
  const sigs = await activeSignatures(prisma, applicationId);
  if (!canView(ctx, actor.employee, app, sigs)) {
    throw new AppError('NOT_FOUND', 'Application not found.');
  }
  return await detail(ctx, actor.employee, app, sigs);
}

/** Newest first. */
export async function myApplications(actor: Actor): Promise<ApplicationSummary[]> {
  return applicationsOf(actor.employee.id);
}

/** Every leave one person applied for, newest first (their own list, and HR's credits page). */
export async function applicationsOf(employeeId: string): Promise<ApplicationSummary[]> {
  const ctx = await loadCtx(prisma);
  const rows = await prisma.application.findMany({
    where: { applicantId: employeeId },
    include: withSteps,
    orderBy: { id: 'desc' },
  });
  return rows.map((row) => summary(ctx, toApp(row)));
}

/** Applications waiting for this person's signature right now, oldest first. */
export async function inbox(actor: Actor): Promise<ApplicationSummary[]> {
  return inboxOf(actor.employee.id);
}

async function inboxOf(employeeId: string): Promise<ApplicationSummary[]> {
  const ctx = await loadCtx(prisma);
  const rows = await prisma.application.findMany({
    where: { status: 'PENDING' },
    include: withSteps,
    orderBy: { id: 'asc' },
  });
  const apps = rows.map(toApp).filter((app) => canSignNow(ctx, app, employeeId) !== undefined);
  return apps.map((app) => summary(ctx, app));
}

/** The number on the Inbox link. */
export async function inboxCount(employeeId: string): Promise<number> {
  const list = await inboxOf(employeeId);
  return list.length;
}

export interface ListFilters {
  status?: string;
  query?: string;
  year?: number;
}

/** HR: every application, newest first, filtered by status, year, and number, name or division. */
export async function listAll(actor: Actor, filters: ListFilters): Promise<ApplicationSummary[]> {
  const roles = rolesOf(actor.employee);
  if (!seesLeave(roles)) {
    throw new AppError('FORBIDDEN', 'Only the leave officers can see all applications.');
  }
  const ctx = await loadCtx(prisma);
  const where: Prisma.ApplicationWhereInput = {};
  if (filters.status) {
    const status = APPLICATION_STATUSES.find((value) => value === filters.status);
    if (status === undefined) {
      throw new AppError('VALIDATION', 'Unknown status.', [{ path: 'status', message: 'Unknown status' }]);
    }
    where.status = status satisfies ApplicationStatus;
  }
  if (filters.year) {
    where.filedOn = {
      gte: new Date(Date.UTC(filters.year, 0, 1)),
      lt: new Date(Date.UTC(filters.year + 1, 0, 1)),
    };
  }
  const rows = await prisma.application.findMany({ where, include: withSteps, orderBy: { id: 'desc' } });
  const query = (filters.query ?? '').toLowerCase();
  const list = rows
    .map(toApp)
    .filter((app) => seesLeaveOf(roles, typeOf(ctx, app)))
    .map((app) => summary(ctx, app));
  if (query === '') {
    return list;
  }
  return list.filter((item) =>
    `${item.applicationId} ${item.applicantName} ${item.divisionName}`.toLowerCase().includes(query),
  );
}
