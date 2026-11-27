-- Universal task list panel background (short blue gradient, base #eceef9).
ALTER TABLE "TaskListTemplateSetting" ALTER COLUMN "backgroundId" SET DEFAULT 'gradient-short';
ALTER TABLE "TaskListTemplateSetting" ALTER COLUMN "baseColor" SET DEFAULT '#eceef9';

UPDATE "TaskListTemplateSetting"
SET
  "backgroundId" = 'gradient-short',
  "baseColor" = '#eceef9';