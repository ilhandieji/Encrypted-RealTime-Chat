import { BadRequestException } from '@nestjs/common';

// Binary data (keys, KeyPackages) travels in JSON as base64url text.
const BASE64URL = /^[A-Za-z0-9_-]+$/;

export function fromBase64url(
  value: string,
  field = 'value',
): Uint8Array<ArrayBuffer> {
  if (!BASE64URL.test(value))
    throw new BadRequestException(`${field} is not base64url`);
  return new Uint8Array(Buffer.from(value, 'base64url'));
}

export const toBase64url = (bytes: Uint8Array) =>
  Buffer.from(bytes).toString('base64url');
