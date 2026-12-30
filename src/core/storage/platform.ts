// src/core/storage/platform.ts — is this the iPhone app? (docs/specs/ios.md, Phase 2)
//
// The native save mirror runs only in the iOS app, and the share-sheet export in both apps. Decided
// at build time from src/platform.ts (`npm run build:ios` sets __NRL_PLATFORM__ to
// 'ios'), so IOS_CODE is a literal in every build: each dynamic import of the
// Capacitor plugins (native.ts) sits behind `IOS_CODE ? … : …` or `SHARE_CODE ? … : …`,
// and web builds contain none of that code. Android shares exports but has no save mirror.

import { IS_ANDROID_APP, IS_IOS_APP } from '../../platform';

/** True only in the iPhone build. False: its Capacitor code is left out of the bundle. */
export const IOS_CODE: boolean = IS_IOS_APP;

/** True in either app: neither web view can follow an `<a download>`. */
export const SHARE_CODE: boolean = IS_IOS_APP || IS_ANDROID_APP;

/** True only inside the iOS app. */
export function isIosNative(): boolean {
  return IOS_CODE;
}
