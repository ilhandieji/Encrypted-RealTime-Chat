// Test helper (used by unit and e2e tests): makes real MLS KeyPackages like the web app does.
import {
  defaultCapabilities,
  encodeMlsMessage,
  generateKeyPackageWithKey,
  getCiphersuiteFromName,
  getCiphersuiteImpl,
} from 'ts-mls';
import {
  CIPHERSUITE,
  credentialIdentity,
} from '../../src/devices/devices.constants.js';

const DAY_SECONDS = 86_400n;

export async function testDeviceKeys() {
  const impl = await getCiphersuiteImpl(getCiphersuiteFromName(CIPHERSUITE));
  const signature = await impl.signature.keygen();

  async function keyPackage(
    userId: string,
    deviceId: string,
    lifetimeDays = 90n,
  ) {
    const now = BigInt(Math.floor(Date.now() / 1000));
    const { publicPackage } = await generateKeyPackageWithKey(
      {
        credentialType: 'basic',
        identity: new TextEncoder().encode(
          credentialIdentity(userId, deviceId),
        ),
      },
      defaultCapabilities(),
      {
        notBefore: now - DAY_SECONDS,
        notAfter: now + lifetimeDays * DAY_SECONDS,
      },
      [],
      signature,
      impl,
    );
    return encodeMlsMessage({
      keyPackage: publicPackage,
      wireformat: 'mls_key_package',
      version: 'mls10',
    });
  }

  return {
    sign: (message: Uint8Array) =>
      impl.signature.sign(signature.signKey, message),
    publicKey: signature.publicKey,
    publicKeyText: Buffer.from(signature.publicKey).toString('base64url'),
    keyPackage,
    keyPackageText: async (
      userId: string,
      deviceId: string,
      lifetimeDays?: bigint,
    ) =>
      Buffer.from(await keyPackage(userId, deviceId, lifetimeDays)).toString(
        'base64url',
      ),
  };
}
