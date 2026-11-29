// A tiny MLS client for tests: does what a browser's crypto worker does, in Node.
import {
  type ClientState,
  createApplicationMessage,
  createCommit,
  createGroup,
  decodeMlsMessage,
  defaultCapabilities,
  emptyPskIndex,
  encodeMlsMessage,
  generateKeyPackageWithKey,
  getCiphersuiteFromName,
  getCiphersuiteImpl,
  joinGroup,
  type KeyPackage,
  type PrivateKeyPackage,
  processPrivateMessage,
} from 'ts-mls';
import {
  CIPHERSUITE,
  credentialIdentity,
} from '../../src/devices/devices.constants.js';

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
const unb64 = (text: string) => new Uint8Array(Buffer.from(text, 'base64url'));
const decode = (bytes: Uint8Array) => decodeMlsMessage(bytes, 0)![0];

export async function mlsDevice() {
  const impl = await getCiphersuiteImpl(getCiphersuiteFromName(CIPHERSUITE));
  const signature = await impl.signature.keygen();
  const privates: Array<{ pub: KeyPackage; priv: PrivateKeyPackage }> = [];
  const groups = new Map<string, ClientState>();
  let userId = '';
  let deviceId = '';

  async function newKeyPackage() {
    const kp = await generateKeyPackageWithKey(
      {
        credentialType: 'basic',
        identity: new TextEncoder().encode(
          credentialIdentity(userId, deviceId),
        ),
      },
      defaultCapabilities(),
      {
        notBefore: 0n,
        notAfter: BigInt(Math.floor(Date.now() / 1000) + 86_400 * 30),
      },
      [],
      signature,
      impl,
    );
    privates.push({ pub: kp.publicPackage, priv: kp.privatePackage });
    return kp;
  }

  return {
    publicKeyText: b64(signature.publicKey),
    setIds(user: string, device: string) {
      userId = user;
      deviceId = device;
    },
    async keyPackageTexts(count: number) {
      const out: string[] = [];
      for (let i = 0; i < count; i++) {
        const kp = await newKeyPackage();
        out.push(
          b64(
            encodeMlsMessage({
              keyPackage: kp.publicPackage,
              wireformat: 'mls_key_package',
              version: 'mls10',
            }),
          ),
        );
      }
      return out;
    },
    /** Creates a group with the claimed KeyPackages; returns what POST /conversations needs. */
    async createGroup(groupIdText: string, claimed: string[]) {
      const own = await newKeyPackage();
      let state = await createGroup(
        unb64(groupIdText),
        own.publicPackage,
        own.privatePackage,
        [],
        impl,
      );
      const proposals = claimed.map((text) => {
        const message = decode(unb64(text));
        if (message.wireformat !== 'mls_key_package')
          throw new Error('not a key package');
        return {
          proposalType: 'add' as const,
          add: { keyPackage: message.keyPackage },
        };
      });
      const result = await createCommit(
        { state, cipherSuite: impl },
        { extraProposals: proposals, ratchetTreeExtension: true },
      );
      state = result.newState;
      groups.set(groupIdText, state);
      return {
        epoch: Number(state.groupContext.epoch),
        welcome: b64(
          encodeMlsMessage({
            welcome: result.welcome!,
            wireformat: 'mls_welcome',
            version: 'mls10',
          }),
        ),
      };
    },
    async join(welcomeText: string) {
      const message = decode(unb64(welcomeText));
      if (message.wireformat !== 'mls_welcome')
        throw new Error('not a welcome');
      for (const { pub, priv } of privates) {
        try {
          const state = await joinGroup(
            message.welcome,
            pub,
            priv,
            emptyPskIndex,
            impl,
          );
          const groupId = b64(state.groupContext.groupId);
          groups.set(groupId, state);
          return groupId;
        } catch {
          // not for this KeyPackage, try the next one
        }
      }
      throw new Error('no matching KeyPackage');
    },
    async encrypt(groupId: string, text: string) {
      const result = await createApplicationMessage(
        groups.get(groupId)!,
        new TextEncoder().encode(text),
        impl,
      );
      groups.set(groupId, result.newState);
      return b64(
        encodeMlsMessage({
          privateMessage: result.privateMessage,
          wireformat: 'mls_private_message',
          version: 'mls10',
        }),
      );
    },
    /** Decrypts an application message or applies a commit. */
    async process(groupId: string, payloadText: string) {
      const message = decode(unb64(payloadText));
      if (message.wireformat !== 'mls_private_message')
        throw new Error('not a private message');
      const result = await processPrivateMessage(
        groups.get(groupId)!,
        message.privateMessage,
        emptyPskIndex,
        impl,
      );
      groups.set(groupId, result.newState);
      return result.kind === 'applicationMessage'
        ? new TextDecoder().decode(result.message)
        : null;
    },
    /** An empty commit (a key update) — enough to test epoch ordering. Not applied locally. */
    async updateCommit(groupId: string) {
      const state = groups.get(groupId)!;
      const result = await createCommit({ state, cipherSuite: impl });
      return {
        epoch: Number(state.groupContext.epoch),
        commit: b64(encodeMlsMessage(result.commit)),
        apply: () => groups.set(groupId, result.newState),
      };
    },
  };
}
