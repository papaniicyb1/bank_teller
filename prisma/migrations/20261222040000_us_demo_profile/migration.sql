UPDATE "User" AS seeded
SET "phone" = '+12025550100'
WHERE seeded."email" = 'ama.customer@example.com'
  AND seeded."passwordHash" = 'FAKE_DEMO_PASSWORD_HASH'
  AND NOT EXISTS (
    SELECT 1
    FROM "User" AS existing
    WHERE existing."phone" = '+12025550100'
      AND existing."id" <> seeded."id"
  );

UPDATE "Customer"
SET "address" = 'Fictional Demo Address, Austin, TX'
WHERE "userId" IN (
  SELECT "id"
  FROM "User"
  WHERE "email" = 'ama.customer@example.com'
    AND "passwordHash" = 'FAKE_DEMO_PASSWORD_HASH'
);
