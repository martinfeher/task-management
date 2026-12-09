-- "contentUpdatedAt" is a UTC `timestamp`. The first backfill (and early
-- writes) converted epoch-ms clock values via the session time zone, shifting
-- them. Recompute every row that has a title / content clock, in UTC.
UPDATE "Task"
SET "contentUpdatedAt" = to_timestamp(
  GREATEST(
    ("fieldUpdatedAt"->>'name')::double precision,
    ("fieldUpdatedAt"->>'details')::double precision
  ) / 1000.0
) AT TIME ZONE 'UTC'
WHERE "fieldUpdatedAt" ? 'name' OR "fieldUpdatedAt" ? 'details';
