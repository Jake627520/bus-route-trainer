import { parse as parseLegacyUrl } from 'node:url';

/**
 * 瀏覽器推播服務允許名單。
 *
 * 訂閱進來的 endpoint 會被存起來，之後由 web-push 對該 URL POST。
 * 只檢查「是 HTTPS、長度夠短」擋不住登入使用者指定任意網站，因此這裡只接受
 * 各大瀏覽器實際使用的推播服務主機。
 *
 * 如何更新：瀏覽器改用新的推播主機時，只改下面兩個清單，並補上對應測試。
 * 不要放寬成「任何 HTTPS」，也不要用環境變數覆蓋這份名單。
 * Google 的主機用精確比對（`*.googleapis.com` / `*.google.com` 太寬）。
 * Mozilla、Apple、Microsoft 的推播主機會換子網域，所以比對他們自己的 zone
 * （該 zone 由廠商控管；Apple 文件要求放行 `https://*.push.apple.com`）。
 *
 * 比對的是 hostname，而且必須同時滿足：
 * - https、沒有帳號密碼、沒有明示埠、沒有 fragment、路徑不是只有 `/`
 * - 字串本身符合嚴格語法（拒絕 `\`、空白、userinfo、`%` 寫在主機裡）
 * - WHATWG URL 與 web-push 3.6.7 使用的 legacy `url.parse` 解析出同一個 hostname
 *   （兩者不一致就拒絕，避免解析器差異把請求送到另一個主機）
 *
 * web-push 3.6.7 用 `https.request` 直接 POST，不跟隨重新導向（非 2xx，含 3xx，
 * 視為失敗）。升級 web-push 時要再確認這一點。
 *
 * 允許的主機（2026-12 核對各瀏覽器公開行為與 Apple 文件）：
 * - fcm.googleapis.com — Chrome、Brave、Opera、Samsung Internet 等 Chromium（FCM）
 * - android.googleapis.com — 舊版 GCM（web-push 仍特別處理這個主機）
 * - jmt17.google.com — 更早的 Chrome FCM 主機
 * - push.services.mozilla.com 及其子網域 — Firefox；正式環境常見
 *   updates.push.services.mozilla.com
 * - push.apple.com 及其子網域 — Safari / iOS 主畫面；常見 web.push.apple.com
 * - notify.windows.com 及其子網域 — Windows 上的 Edge（WNS），例如
 *   wns2-db5p.notify.windows.com
 */
export const EXACT_PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'jmt17.google.com',
] as const;

export const PUSH_HOST_ZONES = [
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
] as const;

const HOST =
  '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+';
const STRICT_ENDPOINT = new RegExp(`^https://(${HOST})(/[^\\s#\\\\]*)$`, 'i');

function hostAllowed(host: string): boolean {
  if ((EXACT_PUSH_HOSTS as readonly string[]).includes(host)) return true;
  return PUSH_HOST_ZONES.some((zone) => host === zone || host.endsWith(`.${zone}`));
}

/** 這個 URL 能不能當作 Web Push 訂閱端點保存，以及之後拿去發送。 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  if (endpoint.length === 0 || endpoint.length > 2048) return false;
  const match = STRICT_ENDPOINT.exec(endpoint);
  if (!match) return false;
  const host = match[1].toLowerCase();
  const path = match[2];
  if (path === '/') return false;
  if (!hostAllowed(host)) return false;

  let whatwg: URL;
  try {
    whatwg = new URL(endpoint);
  } catch {
    return false;
  }
  const legacy = parseLegacyUrl(endpoint);
  if (whatwg.protocol !== 'https:' || legacy.protocol !== 'https:') return false;
  if (whatwg.username !== '' || whatwg.password !== '' || legacy.auth) return false;
  if (whatwg.port !== '' || legacy.port) return false;
  if (whatwg.hash !== '') return false;
  if (whatwg.hostname.toLowerCase() !== host) return false;
  if ((legacy.hostname ?? '').toLowerCase() !== host) return false;
  return true;
}
