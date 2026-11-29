import { BadRequestException, Injectable } from '@nestjs/common';
import { decodeMlsMessage } from 'ts-mls';
import { CIPHERSUITE } from '../devices/devices.constants.js';

type Expected =
  | { kind: 'welcome' }
  | { kind: 'commit' | 'application'; groupId: string; epoch?: bigint };

/**
 * The server never decrypts anything, but it checks the OUTSIDE of each MLS message:
 * a Welcome must be a Welcome for our ciphersuite; a commit or application message
 * must be an encrypted MLS message of that type, for this conversation's group (and,
 * for commits, for the current epoch). Garbage or replays into another chat are refused.
 */
@Injectable()
export class MlsMessageValidator {
  check(bytes: Uint8Array, expected: Expected): void {
    const invalid = (why: string) =>
      new BadRequestException(`Invalid MLS message: ${why}`);
    let decoded: ReturnType<typeof decodeMlsMessage>;
    try {
      decoded = decodeMlsMessage(bytes, 0);
    } catch {
      throw invalid('cannot be decoded');
    }
    const [message, length] = decoded ?? [];
    if (!message || length !== bytes.length)
      throw invalid('not a single MLS message');

    if (expected.kind === 'welcome') {
      if (message.wireformat !== 'mls_welcome')
        throw invalid('expected a Welcome');
      if (message.welcome.cipherSuite !== CIPHERSUITE)
        throw invalid('wrong ciphersuite');
      return;
    }
    if (message.wireformat !== 'mls_private_message')
      throw invalid('expected an encrypted message');
    const { privateMessage } = message;
    if (privateMessage.contentType !== expected.kind)
      throw invalid(`expected ${expected.kind}`);
    if (
      Buffer.from(privateMessage.groupId).toString('base64url') !==
      expected.groupId
    ) {
      throw invalid('belongs to another conversation');
    }
    if (
      expected.epoch !== undefined &&
      privateMessage.epoch !== expected.epoch
    ) {
      throw invalid('wrong epoch');
    }
  }
}
