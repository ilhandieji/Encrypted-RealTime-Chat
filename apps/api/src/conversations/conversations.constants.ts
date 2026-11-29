export const MAX_GROUP_MEMBERS = 50; // including the creator
export const MAX_MESSAGE_BYTES = 64 * 1024; // one encrypted MLS message
export const MAX_HANDSHAKE_BYTES = 512 * 1024; // commits and welcomes carry key material
export const ENVELOPE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // undelivered envelopes expire
export const MAX_ENVELOPES_PER_FETCH = 100;
