import type { User } from '../generated/prisma/client.js';

// The JSON shapes the web app expects (apps/web/src/lib/relay/types.ts).
// Mapping in one place means a new column is never sent to the browser by accident.

type Presence = 'online' | 'away' | 'dnd' | 'offline';

// "invisible" looks like offline to everyone. Real online/offline comes with sockets (Phase 5).
const presenceOf = (user: User): Presence =>
  user.presencePreference === 'invisible' ? 'offline' : user.presencePreference;

/** Everything about yourself, including your private email. Only for the owner. */
export const toMe = (user: User) => ({
  id: user.id,
  email: user.email,
  username: user.username,
  displayName: user.displayName,
  about: user.about,
  avatarColor: user.avatarColor,
  presence: presenceOf(user),
  presencePreference: user.presencePreference,
  lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
  joinedAt: user.createdAt.toISOString(),
});

/**
 * Another user as a stranger sees them: no email, no bio, no presence.
 * Contacts will see more (Phase 2), always within the owner's privacy settings.
 */
export const toPublicUser = (user: User) => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName,
  about: '',
  avatarColor: user.avatarColor,
  presence: 'offline' as const,
  lastSeenAt: null,
  joinedAt: user.createdAt.toISOString(),
});

export const toPrivacy = (user: User) => ({
  readReceipts: user.readReceipts,
  lastSeen: user.lastSeenVisibility,
  contactRequests: user.contactRequestsFrom,
});
