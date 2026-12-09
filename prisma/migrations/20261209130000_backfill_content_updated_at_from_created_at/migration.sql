-- Rows whose title / content were never stamped by the per-field clock have no
-- known edit time. Their "updatedAt" mostly reflects bulk writes (restores,
-- reorders), which flooded the top of the "All" view, so use "createdAt".
-- Rows edited since the clock existed carry a "name" / "details" stamp and keep
-- the value from the previous migration.
UPDATE "Task"
SET "contentUpdatedAt" = "createdAt"
WHERE "fieldUpdatedAt" IS NULL
   OR NOT ("fieldUpdatedAt" ? 'name' OR "fieldUpdatedAt" ? 'details');
