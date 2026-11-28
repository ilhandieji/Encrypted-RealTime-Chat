-- Profile and privacy fields (Phase 1). Written by hand so the "name" column is
-- RENAMED (keeps data) instead of dropped and re-created.
CREATE TYPE "AvatarColor" AS ENUM ('orange', 'rose', 'violet', 'blue', 'teal', 'green', 'slate');
CREATE TYPE "PresencePreference" AS ENUM ('online', 'away', 'dnd', 'invisible');
CREATE TYPE "Audience" AS ENUM ('everyone', 'contacts', 'nobody');
CREATE TYPE "RequestPolicy" AS ENUM ('everyone', 'nobody');

ALTER TABLE "User" RENAME COLUMN "name" TO "displayName";

-- Privacy-first: we no longer keep the provider's avatar URL.
ALTER TABLE "User" DROP COLUMN "image";

ALTER TABLE "User"
  ADD COLUMN "username" TEXT,
  ADD COLUMN "about" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "avatarColor" "AvatarColor" NOT NULL DEFAULT 'orange',
  ADD COLUMN "presencePreference" "PresencePreference" NOT NULL DEFAULT 'online',
  ADD COLUMN "lastSeenAt" TIMESTAMP(3),
  ADD COLUMN "readReceipts" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "lastSeenVisibility" "Audience" NOT NULL DEFAULT 'everyone',
  ADD COLUMN "contactRequestsFrom" "RequestPolicy" NOT NULL DEFAULT 'everyone';

-- Existing users get a unique placeholder username they can change in their profile.
UPDATE "User" SET "username" = 'user_' || substr(md5("id"), 1, 10) WHERE "username" IS NULL;
ALTER TABLE "User" ALTER COLUMN "username" SET NOT NULL;

CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
