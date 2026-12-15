// Rules for turning a caught message into a call: which group it belongs to,
// and what time counts as "when the call was made". Pure code, tested in calls.test.ts.

export const TELEGRAM = 'org.telegram.messenger';

/** A catch more than this long after the message was sent is labelled "caught late". */
export const LATE_AFTER_MS = 5 * 60 * 1000;

/**
 * Phone and Telegram clocks can differ by a little. A message "sent" up to this far
 * in the future is fine. Beyond that we don't trust the sent time and use the catch time.
 */
export const CLOCK_SKEW_MS = 2 * 60 * 1000;

/**
 * Telegram labels the same chat in different ways from one notification to the next:
 *   ndid_-1441780077          (shortcut ID; minus sign = group or channel)
 *   ndid_5954796936           (shortcut ID; no minus sign = a person)
 *   tgchat1441780077_260161   (group or channel; the part after _ changes every message)
 *   tguser5954796936_12       (a person)
 * All of these come down to one stable ID. Returns null if the label isn't one of these.
 */
export function telegramChatId(chatKey: string): string | null {
  let m = chatKey.match(/^ndid_(-?)(\d+)$/);
  if (m) return `${m[1] === '-' ? 'chat' : 'user'}:${m[2]}`;
  m = chatKey.match(/^tg(chat|user)(\d+)(_\d+)?$/);
  if (m) return `${m[1]}:${m[2]}`;
  return null;
}

/**
 * One stable key per group, so all its calls land in one record.
 * Telegram: from the chat ID. Other apps: their own chat ID, or the chat name if the
 * app gave us nothing better (our fallback key starts with the app's package name).
 */
export function groupKey(app: string, chatKey: string, chatName: string): string {
  if (app === TELEGRAM) {
    const id = telegramChatId(chatKey);
    if (id) return `tg:${id}`;
  }
  if (chatKey.startsWith(app + ':')) return `${app}:name:${chatName.trim().toLowerCase()}`;
  return `${app}:${chatKey}`;
}

export type CallTiming = {
  /** The time grading starts from. */
  callTime: number;
  /** Which clock callTime came from. */
  source: 'sent' | 'caught';
  /** How long after sending Stoolie caught it, in ms (0 if we used the catch time). */
  delayMs: number;
  /** True if caught more than LATE_AFTER_MS after it was sent. */
  late: boolean;
};

/**
 * When was the call made? We use the time the chat app says the message was sent,
 * so a call caught late is still graded from the moment it was posted.
 * If that time is missing or too far in the future, we fall back to the catch time.
 */
export function callTiming(messageTime: number, caughtAt: number): CallTiming {
  const sentOk = Number.isFinite(messageTime) && messageTime > 0 && messageTime <= caughtAt + CLOCK_SKEW_MS;
  if (!sentOk) return { callTime: caughtAt, source: 'caught', delayMs: 0, late: false };
  const delayMs = Math.max(0, caughtAt - messageTime);
  return { callTime: messageTime, source: 'sent', delayMs, late: delayMs > LATE_AFTER_MS };
}

/** "45 seconds", "12 minutes", "2 hours 5 minutes". For the "reached you" line. */
export function formatDelay(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} ${s === 1 ? 'second' : 'seconds'}`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} ${m === 1 ? 'minute' : 'minutes'}`;
  const h = Math.floor(m / 60);
  const hours = `${h} ${h === 1 ? 'hour' : 'hours'}`;
  const rest = m % 60;
  return rest ? `${hours} ${rest} ${rest === 1 ? 'minute' : 'minutes'}` : hours;
}
