/**
 * Deletes recorded sync mutation outcomes older than the retention window.
 * The push endpoint already does this at most hourly; run this from a cron
 * job if the API sees little traffic.
 *
 *   npm run db:prune-sync
 *   SYNC_MUTATION_RETENTION_DAYS=60 npm run db:prune-sync
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../app/generated/prisma/client";

// Keep in step with SYNC_MUTATION_RETENTION_MS in lib/sync-apply.ts.
const DEFAULT_RETENTION_DAYS = 30;

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");

  const days = Number(process.env.SYNC_MUTATION_RETENTION_DAYS ?? DEFAULT_RETENTION_DAYS);
  if (!Number.isFinite(days) || days < 1) {
    throw new Error("SYNC_MUTATION_RETENTION_DAYS must be at least 1");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const { count } = await prisma.syncMutation.deleteMany({ where: { appliedAt: { lt: cutoff } } });
    console.log(`Deleted ${count} sync mutation record(s) applied before ${cutoff.toISOString()}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
