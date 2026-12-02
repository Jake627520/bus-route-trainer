import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  EXACT_PUSH_HOSTS,
  PUSH_HOST_ZONES,
  isAllowedPushEndpoint,
} from '@/application/push/allowed-push-endpoints';

const require = createRequire(import.meta.url);

describe('push endpoint allowlist', () => {
  it('keeps the host list limited to known browser push services', () => {
    expect([...EXACT_PUSH_HOSTS]).toEqual([
      'fcm.googleapis.com',
      'android.googleapis.com',
      'jmt17.google.com',
    ]);
    expect([...PUSH_HOST_ZONES]).toEqual([
      'push.services.mozilla.com',
      'push.apple.com',
      'notify.windows.com',
    ]);
  });

  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com/wp/TOKEN',
    'https://FCM.googleapis.com/fcm/send/abc',
    'https://android.googleapis.com/gcm/send/abc',
    'https://jmt17.google.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/3/device/abc',
    'https://api.push.apple.com/3/device/abc',
    'https://wns2-db5p.notify.windows.com/w/?token=abc',
    'https://notify.windows.com/w/?token=abc',
  ])('accepts a legitimate push endpoint: %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    ['arbitrary https site', 'https://example.com/hook'],
    ['lookalike suffix', 'https://fcm.googleapis.com.evil.com/fcm/send/abc'],
    ['unexpected subdomain of an exact host', 'https://evil.fcm.googleapis.com/fcm/send/abc'],
    ['zone glued onto another registrable domain', 'https://notpush.apple.com/device/abc'],
    ['zone as a label of an attacker domain', 'https://push.apple.com.evil.com/device/abc'],
    ['mozilla zone on an attacker domain', 'https://updates.push.services.mozilla.com.evil.com/wpush/v2/a'],
    ['windows zone on an attacker domain', 'https://notify.windows.com.evil.com/w/?token=a'],
    ['userinfo', 'https://user:pass@fcm.googleapis.com/fcm/send/abc'],
    ['userinfo hiding the real host', 'https://fcm.googleapis.com@evil.com/fcm/send/abc'],
    ['explicit default port', 'https://fcm.googleapis.com:443/fcm/send/abc'],
    ['non-default port', 'https://fcm.googleapis.com:8443/fcm/send/abc'],
    ['http', 'http://fcm.googleapis.com/fcm/send/abc'],
    ['ipv4', 'https://127.0.0.1/latest'],
    ['ipv6', 'https://[::1]/latest'],
    ['decimal ip', 'https://2130706433/latest'],
    ['localhost', 'https://localhost/latest'],
    ['metadata host', 'https://metadata.google.internal/computeMetadata/v1/'],
    ['root path only', 'https://fcm.googleapis.com/'],
    ['fragment', 'https://fcm.googleapis.com/fcm/send/abc#@evil.com'],
    ['backslash', 'https://fcm.googleapis.com\\@evil.com/x'],
    ['encoded dot that parsers disagree on', 'https://fcm.googleapis.com%2eevil.com/x'],
    ['encoded null in the host', 'https://fcm.googleapis.com%00.evil.com/x'],
    ['trailing space', 'https://fcm.googleapis.com/fcm/send/abc '],
    ['javascript URL', 'javascript:alert(1)'],
    ['empty', ''],
  ])('rejects %s', (_name, endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(false);
  });

  it('rejects an over-long endpoint', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/' + 'a'.repeat(3000))).toBe(false);
  });

  it('web-push 3.6.7 posts with https.request and does not follow redirects', () => {
    const root = dirname(require.resolve('web-push/package.json'));
    const source = readFileSync(join(root, 'src/web-push-lib.js'), 'utf8');
    expect(source).toContain('https.request');
    expect(source).toContain('statusCode > 299');
    expect(source).not.toContain('followRedirect');
    expect(source).not.toContain('maxRedirects');
  });
});
