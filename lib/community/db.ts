/**
 * Acceso a datos del feed · Fase 2 Comunidad 2027.
 *
 * Los servicios de `lib/community/*` no importan `prisma` directamente: reciben
 * la base como último argumento opcional (`db = prisma`). Así los tests
 * ejercitan la lógica real con una base en memoria y sin PostgreSQL, igual que
 * `tests/entitlements.test.mjs` sustituye `./prisma`.
 *
 * La interfaz es estructural y deliberadamente estrecha: solo los delegados y
 * métodos que la comunidad usa. `PrismaClient` encaja sin cambios.
 */
import { prisma } from "../prisma";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Args = any;
type Row = any;

export interface CommunityDb {
  post: {
    findMany(args?: Args): Promise<Row[]>;
    findFirst(args?: Args): Promise<Row | null>;
    findUnique(args?: Args): Promise<Row | null>;
    create(args: Args): Promise<Row>;
    update(args: Args): Promise<Row>;
  };
  postMedia: {
    createMany(args: Args): Promise<{ count: number }>;
  };
  comment: {
    findMany(args?: Args): Promise<Row[]>;
    findUnique(args?: Args): Promise<Row | null>;
    create(args: Args): Promise<Row>;
    update(args: Args): Promise<Row>;
  };
  reaction: {
    findUnique(args?: Args): Promise<Row | null>;
    create(args: Args): Promise<Row>;
    update(args: Args): Promise<Row>;
    delete(args: Args): Promise<Row>;
    deleteMany(args: Args): Promise<{ count: number }>;
  };
  savedPost: {
    findUnique(args?: Args): Promise<Row | null>;
    findMany(args?: Args): Promise<Row[]>;
    create(args: Args): Promise<Row>;
    deleteMany(args: Args): Promise<{ count: number }>;
  };
  communityGroup: {
    findMany(args?: Args): Promise<Row[]>;
    findUnique(args?: Args): Promise<Row | null>;
    findFirst(args?: Args): Promise<Row | null>;
    create(args: Args): Promise<Row>;
    update(args: Args): Promise<Row>;
  };
  groupMembership: {
    findUnique(args?: Args): Promise<Row | null>;
    findMany(args?: Args): Promise<Row[]>;
    create(args: Args): Promise<Row>;
    delete(args: Args): Promise<Row>;
    deleteMany(args: Args): Promise<{ count: number }>;
  };
  contentReport: {
    findUnique(args?: Args): Promise<Row | null>;
    findMany(args?: Args): Promise<Row[]>;
    create(args: Args): Promise<Row>;
    count(args?: Args): Promise<number>;
  };
  userBlock: {
    findMany(args?: Args): Promise<Row[]>;
    findUnique(args?: Args): Promise<Row | null>;
    create(args: Args): Promise<Row>;
    deleteMany(args: Args): Promise<{ count: number }>;
  };
  customer: {
    findUnique(args?: Args): Promise<Row | null>;
  };
  communityNotification: {
    findMany(args?: Args): Promise<Row[]>;
    create(args: Args): Promise<Row>;
    count(args?: Args): Promise<number>;
    updateMany(args: Args): Promise<{ count: number }>;
  };
}

/** Base por defecto de los servicios; los tests pasan la suya. */
export function resolveDb(db?: CommunityDb): CommunityDb {
  return db ?? (prisma as unknown as CommunityDb);
}

/** `Prisma.PrismaClientKnownRequestError` sin importar el runtime generado. */
export function isUniqueViolation(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: string }).code === "P2002");
}
