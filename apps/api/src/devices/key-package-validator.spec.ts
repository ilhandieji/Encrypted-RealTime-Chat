import { BadRequestException } from '@nestjs/common';
import { KeyPackageValidator } from './key-package-validator.js';
import { testDeviceKeys } from '../../test/helpers/test-key-packages.js';

describe('KeyPackageValidator', () => {
  const validator = new KeyPackageValidator();

  it('accepts a KeyPackage made by the device itself', async () => {
    const keys = await testDeviceKeys();
    const bytes = await keys.keyPackage('u1', 'd1');
    await expect(
      validator.validate(bytes, {
        userId: 'u1',
        deviceId: 'd1',
        signaturePublicKey: keys.publicKey,
      }),
    ).resolves.toBeUndefined();
  });

  it('rejects a KeyPackage for another device, another key, garbage or tampering', async () => {
    const keys = await testDeviceKeys();
    const other = await testDeviceKeys();
    const owner = {
      userId: 'u1',
      deviceId: 'd1',
      signaturePublicKey: keys.publicKey,
    };

    const wrongDevice = await keys.keyPackage('u1', 'd2');
    await expect(validator.validate(wrongDevice, owner)).rejects.toThrow(
      /credential/,
    );

    const otherKey = await other.keyPackage('u1', 'd1');
    await expect(validator.validate(otherKey, owner)).rejects.toThrow(
      /signature key/,
    );

    await expect(
      validator.validate(new Uint8Array([1, 2, 3]), owner),
    ).rejects.toBeInstanceOf(BadRequestException);

    const tampered = await keys.keyPackage('u1', 'd1');
    tampered[tampered.length - 5] ^= 0xff; // flip bits inside the signature
    await expect(validator.validate(tampered, owner)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects an expired KeyPackage', async () => {
    const keys = await testDeviceKeys();
    const expired = await keys.keyPackage('u1', 'd1', -2n);
    await expect(
      validator.validate(expired, {
        userId: 'u1',
        deviceId: 'd1',
        signaturePublicKey: keys.publicKey,
      }),
    ).rejects.toThrow(/expired/);
  });
});
