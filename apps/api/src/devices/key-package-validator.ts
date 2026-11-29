import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type CiphersuiteImpl,
  decodeMlsMessage,
  getCiphersuiteFromName,
  getCiphersuiteImpl,
} from 'ts-mls';
import { verifyKeyPackage } from 'ts-mls/keyPackage.js';
import { CIPHERSUITE, credentialIdentity } from './devices.constants.js';

const sameBytes = (a: Uint8Array, b: Uint8Array) =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * The server cannot read messages, but it CAN check that a KeyPackage is well formed
 * and really belongs to the device that uploads it: right ciphersuite, credential
 * "relay:<user>:<device>", the device's registered signature key, a valid signature
 * and an unexpired lifetime. Otherwise a device could hand out keys in someone else's name.
 */
@Injectable()
export class KeyPackageValidator {
  private impl?: Promise<CiphersuiteImpl>;

  // Checks an Ed25519 signature with the same library the browser uses.
  async verifySignature(
    publicKey: Uint8Array,
    message: Uint8Array,
    signature: Uint8Array,
  ) {
    try {
      return await (
        await this.suite()
      ).signature.verify(publicKey, message, signature);
    } catch {
      return false;
    }
  }

  private suite() {
    this.impl ??= getCiphersuiteImpl(getCiphersuiteFromName(CIPHERSUITE));
    return this.impl;
  }

  async validate(
    bytes: Uint8Array,
    owner: { userId: string; deviceId: string; signaturePublicKey: Uint8Array },
  ): Promise<void> {
    const invalid = (why: string) =>
      new BadRequestException(`Invalid KeyPackage: ${why}`);

    let decoded: ReturnType<typeof decodeMlsMessage>;
    try {
      decoded = decodeMlsMessage(bytes, 0);
    } catch {
      throw invalid('cannot be decoded');
    }
    const [message, length] = decoded ?? [];
    if (
      !message ||
      length !== bytes.length ||
      message.wireformat !== 'mls_key_package'
    ) {
      throw invalid('not a single MLS KeyPackage');
    }

    const { keyPackage } = message;
    const { leafNode } = keyPackage;
    if (keyPackage.cipherSuite !== CIPHERSUITE)
      throw invalid('wrong ciphersuite');
    if (
      leafNode.credential.credentialType !== 'basic' ||
      new TextDecoder().decode(leafNode.credential.identity) !==
        credentialIdentity(owner.userId, owner.deviceId)
    ) {
      throw invalid('credential does not match this device');
    }
    if (!sameBytes(leafNode.signaturePublicKey, owner.signaturePublicKey)) {
      throw invalid('signature key does not match this device');
    }
    const nowSeconds = BigInt(Math.floor(Date.now() / 1000));
    if (
      leafNode.leafNodeSource !== 'key_package' ||
      leafNode.lifetime.notAfter < nowSeconds
    ) {
      throw invalid('expired');
    }
    if (!(await verifyKeyPackage(keyPackage, (await this.suite()).signature))) {
      throw invalid('bad signature');
    }
  }
}
