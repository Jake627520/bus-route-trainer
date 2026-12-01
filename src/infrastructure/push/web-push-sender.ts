import webpush from 'web-push';
import { isAllowedPushEndpoint } from '@/application/push/allowed-push-endpoints';
import type { PushSendResult, PushSender } from '@/application/push/push.port';
import type { PushConfig } from './push-config';

/** 推播服務保留訊息的時間：12 小時（過了才送到的提醒沒意義）。 */
const TTL_SECONDS = 12 * 60 * 60;

/** Change 52: 用 `web-push` 套件送出（加密與 VAPID 簽章都由它處理）。 */
export class WebPushSender implements PushSender {
  constructor(private readonly config: PushConfig) {
    webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  }

  async send(
    target: { endpoint: string; p256dh: string; auth: string },
    payload: string,
  ): Promise<PushSendResult> {
    // 第二道關：即使資料庫裡已有不合格的 endpoint，也不要把它交給 web-push。
    // 不記錄 endpoint（裡面可能是呼叫端塞進來的 URL 或推播 token）。
    if (!isAllowedPushEndpoint(target.endpoint)) {
      console.error('[push] refused a notification target that is not an allowlisted push service');
      return 'gone';
    }
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        payload,
        { TTL: TTL_SECONDS, urgency: 'normal' },
      );
      return 'ok';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      // 404／410：訂閱已失效（使用者撤銷或裝置不再有效）→ 呼叫端刪除。
      return status === 404 || status === 410 ? 'gone' : 'error';
    }
  }
}
