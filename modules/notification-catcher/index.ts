// JavaScript side of the notification reader. The real work is in
// android/src/main/java/com/maverick/stoolie/catcher/NotificationCatcher.kt
import { requireNativeModule } from 'expo';
import type { NativeModule } from 'expo';

/** One chat message, caught from a notification, that looked like it had a coin in it. */
export type CaughtMessage = {
  key: string;
  /** Android package of the chat app, e.g. org.telegram.messenger */
  app: string;
  /** Stable ID for the chat or channel, used to group calls */
  chatKey: string;
  chatName: string;
  isGroup: boolean;
  sender: string | null;
  text: string;
  /** When the chat app says the message was sent (ms since 1970) */
  messageTime: number;
  /** When Stoolie caught it (ms since 1970) */
  caughtAt: number;
  /** True when the user shared or pasted it in, instead of a notification. */
  shared?: boolean;
};

type Events = { onCaught: (msg: CaughtMessage) => void; onShared: (e: { text: string }) => void };

declare class NotificationCatcherModule extends NativeModule<Events> {
  hasAccess(): boolean;
  /** Connects the reader again and keeps Stoolie awake to watch (silent notification). */
  reconnect(): void;
  openAccessSettings(): void;
  openAppInfo(): void;
  getWatchedApps(): string[];
  setWatchedApps(apps: string[]): void;
  getCaught(): CaughtMessage[];
  /** Goes up whenever something new is caught. */
  caughtVersion(): number;
  clearCaught(): void;
  /** Text shared to Stoolie from another app, once, or null. */
  takeSharedText(): string | null;
  /** Shares a picture file (from the app cache) with a caption, via Android's share menu. */
  shareImage(path: string, text: string, title: string): void;
  /** Call alerts: Stoolie's own notification with the group's record when a call lands. */
  alertsOn(): boolean;
  setAlertsOn(on: boolean): void;
  /** Group records for the alerts, as JSON: {records: {groupKey: {m, n, e}}, ignored: [groupKey]}. */
  setAlertData(json: string): void;
}

export default requireNativeModule<NotificationCatcherModule>('NotificationCatcher');

/** Chat apps the user can choose to watch. */
export const CHAT_APPS = [
  { id: 'org.telegram.messenger', name: 'Telegram' },
  { id: 'com.discord', name: 'Discord' },
  { id: 'com.whatsapp', name: 'WhatsApp' },
  { id: 'com.twitter.android', name: 'X' },
] as const;

/** App name for a chat app ID. Calls the user added by hand use the ID "shared". */
export function appName(id: string): string {
  if (id === SHARED_APP) return 'Added by you';
  if (id === EXAMPLE_APP) return 'Example';
  return CHAT_APPS.find((a) => a.id === id)?.name ?? id;
}

export const SHARED_APP = 'shared';

/** App id for the first-run example group (real calls from a public channel, labelled). */
export const EXAMPLE_APP = 'example';
