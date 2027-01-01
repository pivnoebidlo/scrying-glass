import { createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkUpdate, readPacket, systemBuild, updatePayload } from '../src/main/systemUpdate.ts';

const [, , action, ...args] = process.argv;
const host = JSON.parse(readFileSync('package.json', 'utf8')).version;
const packet = (profile: string) => join(profile, 'system-update.sgmodule');
if (action === 'sign' && args.length === 6) {
  const [base, candidate, family, release, pem, output] = args as [string,string,string,string,string,string];
  const key = createPrivateKey(readFileSync(pem));
  if (key.asymmetricKeyType !== 'ed25519') throw Error('Expected Ed25519 signing key');
  const publicKey = createPublicKey(key).export({ type: 'spki', format: 'der' }).toString('base64');
  for (const dir of [base, candidate]) {
    const catalog = JSON.parse(readFileSync(join(dir, 'main', 'system-catalog.json'), 'utf8'));
    if (catalog.systemKey !== publicKey) throw Error('Signing key does not match the application build');
  }
  const body = updatePayload(base, host, family, Number(release), candidate);
  writeFileSync(output, Buffer.concat([sign(null, body, key), body]), { flag: 'wx' });
  console.log('system-updates/' + systemBuild(base) + '.sgmodule');
} else if (action === 'install' && args.length === 4) {
  const [base, profile, pub, file] = args as [string,string,string,string];
  const key = readFileSync(pub, 'utf8').trim();
  const bytes = readPacket(file);
  const next = checkUpdate(base, host, key, bytes);
  const target = packet(profile);
  if (existsSync(target)) {
    const current = checkUpdate(base, host, key, readPacket(target));
    if (current.family !== next.family || current.release >= next.release) throw Error('Expected newer release of same system');
  }
  const temp = target + '.' + randomUUID();
  writeFileSync(temp, bytes, { flag: 'wx', mode: 0o600 });
  renameSync(temp, target);
  console.log(next.family, next.release);
} else if (action === 'rollback' && args.length === 1) {
  const target = packet(args[0]!);
  renameSync(target, target + '.' + randomUUID() + '.disabled');
} else {
  throw Error('systems:update -- sign BASE CANDIDATE FAMILY RELEASE PRIVATE_KEY OUTPUT | install BASE PROFILE PUBLIC_KEY FILE | rollback PROFILE');
}
