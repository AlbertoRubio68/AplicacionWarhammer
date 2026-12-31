import { generateKeyPairSync } from 'node:crypto';
import { sign } from 'hono/jwt';

// Solo para pruebas en loopback. Nunca se persiste ni se entrega la clave de firma.
export function issuer() {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = k => ({ ...k.export({ format: 'jwk' }), alg: 'RS256', kid: 'local' });
  const config = {
    DECISION_AUD: 'intake-test',
    ACCESS_ISSUER: 'https://fiction.example.invalid', ACCESS_AUD: 'codex-test',
    ACCESS_OWNER: 'owner-test', ACCESS_JWKS: JSON.stringify({ keys: [key(pair.publicKey)] }),
  };
  return {
    config,
    issue: (claims = {}) => sign({
      iss: config.ACCESS_ISSUER, aud: [config.ACCESS_AUD], type: 'app', sub: config.ACCESS_OWNER,
      exp: Math.floor(Date.now() / 1000) + 600, ...claims,
    }, key(pair.privateKey)),
  };
}
