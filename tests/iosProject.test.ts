import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

// The iPhone app's Xcode settings (docs/specs/ios.md §1, §2, Phase 1; the widget
// extension, App Group and Live Activity keys, Phase 3). Xcode rewrites these
// files when someone clicks through its settings, so a click that changes one fails here.
// Read the committed project and target files directly.
const raw = (files: Record<string, unknown>): string => Object.values(files)[0] as string;
const PBXPROJ = raw(import.meta.glob('../ios/App/App.xcodeproj/project.pbxproj', { query: '?raw', import: 'default', eager: true }));
const INFO_PLIST = raw(import.meta.glob('../ios/App/App/Info.plist', { query: '?raw', import: 'default', eager: true }));
const APP_ENTITLEMENTS = raw(import.meta.glob('../ios/App/App/App.entitlements', { query: '?raw', import: 'default', eager: true }));
const WIDGET_ENTITLEMENTS = raw(import.meta.glob('../ios/App/BigCoachWidgets/BigCoachWidgets.entitlements', { query: '?raw', import: 'default', eager: true }));
const CAP_PACKAGE = raw(import.meta.glob('../ios/App/CapApp-SPM/Package.swift', { query: '?raw', import: 'default', eager: true }));
const MAIN_STORYBOARD = raw(import.meta.glob('../ios/App/App/Base.lproj/Main.storyboard', { query: '?raw', import: 'default', eager: true }));

/** Every value a build setting takes in the project, in order. */
const settings = (key: string): string[] =>
  [...PBXPROJ.matchAll(new RegExp(`^\\s*${key} = ([^;]+);`, 'gm'))].map((m) => m[1]!.trim());

/** The <array> of strings after a key in Info.plist. */
const plistArray = (key: string): string[] => {
  const m = new RegExp(`<key>${key}</key>\\s*<array>([\\s\\S]*?)</array>`).exec(INFO_PLIST);
  return m ? [...m[1]!.matchAll(/<string>([^<]*)<\/string>/g)].map((s) => s[1]!) : [];
};

describe('iPhone Xcode project', () => {
  it.each([
    ['Debug', 'au.com.supercooked.bigrugbycoach.dev', 'bigcoach'],
    ['Release', 'au.straightcooked.bigrugbycoach', '"$(BIGCOACH_BUNDLE_ID)"'],
  ])('keeps the %s app, widget and links together', (name, id, scheme) => {
    // Inspect by configuration name. The widget configuration list is in reverse order.
    const configs = [...PBXPROJ.matchAll(/isa = XCBuildConfiguration;[\s\S]*?buildSettings = \{([\s\S]*?)\};\s*name = (\w+);/g)]
      .filter(m => m[2] === name).map(m => m[1]!);
    expect(configs).toHaveLength(3);
    const project = configs.find(c => c.includes('BIGCOACH_BUNDLE_ID ='));
    expect(project).toContain(`BIGCOACH_BUNDLE_ID = ${id};`);
    expect(project).toContain(`BIGCOACH_APP_GROUP = group.${id};`);
    expect(project).toContain(`BIGCOACH_URL_SCHEME = ${scheme};`);
    const app = configs.find(c => c.includes('INFOPLIST_FILE = App/Info.plist;'));
    const widget = configs.find(c => c.includes('INFOPLIST_FILE = BigCoachWidgets/Info.plist;'));
    expect(app).toContain('PRODUCT_BUNDLE_IDENTIFIER = "$(BIGCOACH_BUNDLE_ID)";');
    expect(widget).toContain('PRODUCT_BUNDLE_IDENTIFIER = "$(BIGCOACH_BUNDLE_ID).widgets";');
    expect(widget).toContain('SKIP_INSTALL = YES;');
    expect(widget).toContain('APPLICATION_EXTENSION_API_ONLY = YES;');
    for (const target of [app, widget]) {
      expect(target).not.toMatch(/BIGCOACH_\w+ =/);
      expect(target).toContain('CODE_SIGN_STYLE = Automatic;');
    }
    for (const key of ['MARKETING_VERSION', 'CURRENT_PROJECT_VERSION']) {
      const version = new RegExp(key + ' = ([0-9.]+);').exec(app!)?.[1];
      expect(version).toMatch(key === 'MARKETING_VERSION' ? /^\d+\.\d+\.\d+$/ : /^[1-9]\d*$/);
      expect(widget).toContain(`${key} = ${version};`);
    }
    expect(INFO_PLIST).toContain('<key>CFBundleURLName</key>');
    expect(INFO_PLIST.match(/<string>\$\(PRODUCT_BUNDLE_IDENTIFIER\)<\/string>/g)).toHaveLength(2);
  });

  it('links App for native bundle ID and marketing version lookup', () => {
    expect(CAP_PACKAGE).toContain('.package(name: "CapacitorApp", path: "../../../node_modules/@capacitor/app")');
    expect(CAP_PACKAGE).toContain('.product(name: "CapacitorApp", package: "CapacitorApp")');
  });

  it('has the App target and the BigCoachWidgets extension, embedded in the app', () => {
    expect(PBXPROJ).toMatch(/productType = "com\.apple\.product-type\.app-extension";/);
    expect(PBXPROJ).toMatch(/BigCoachWidgets\.appex in Embed Foundation Extensions/);
    expect(PBXPROJ).toMatch(/dstSubfolderSpec = 13;/);
  });

  it('targets iOS 16.2 everywhere and iPhone only', () => {
    const targets = settings('IPHONEOS_DEPLOYMENT_TARGET');
    expect(targets.length).toBeGreaterThan(0);
    expect(new Set(targets)).toEqual(new Set(['16.2']));
    const families = settings('TARGETED_DEVICE_FAMILY');
    expect(families.length).toBeGreaterThan(0);
    expect(new Set(families)).toEqual(new Set(['1']));
  });

  it('leaves signing team selection to Xcode', () => {
    expect(PBXPROJ).not.toMatch(/DEVELOPMENT_TEAM/);
  });

  it('each target has one entitlements file, with the App Group and nothing else (no push, no paid capability)', () => {
    expect(settings('CODE_SIGN_ENTITLEMENTS').sort()).toEqual([
      'App/App.entitlements', 'App/App.entitlements',
      'BigCoachWidgets/BigCoachWidgets.entitlements', 'BigCoachWidgets/BigCoachWidgets.entitlements',
    ]);
    for (const file of [APP_ENTITLEMENTS, WIDGET_ENTITLEMENTS]) {
      expect([...file.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1])).toEqual(['com.apple.security.application-groups']);
      expect([...file.matchAll(/<string>([^<]+)<\/string>/g)].map((m) => m[1])).toEqual(['$(BIGCOACH_APP_GROUP)']);
    }
  });

  it('uses the containing app scheme for the club, lock screen and Dynamic Island', () => {
    expect(INFO_PLIST).toMatch(/<key>NSSupportsLiveActivities<\/key>\s*<true\/>/);
    expect(INFO_PLIST).not.toMatch(/NSSupportsLiveActivitiesFrequentUpdates/);
    expect(plistArray('CFBundleURLSchemes')).toEqual(['$(BIGCOACH_URL_SCHEME)']);
    const read = (file: string) => readFileSync('ios/App/BigCoachWidgets/' + file, 'utf8');
    expect(read('Info.plist')).toMatch(/<key>BigCoachURLScheme<\/key>\s*<string>\$\(BIGCOACH_URL_SCHEME\)<\/string>/);
    expect(read('Info.plist')).not.toContain('CFBundleURLTypes');
    const link = read('WidgetLink.swift');
    expect(link).toContain('Bundle.main.object(forInfoDictionaryKey: "BigCoachURLScheme")');
    expect(link).toContain('guard id == "\\(scheme).widgets"');
    expect(link).toContain('url("club")');
    expect(link).toContain('url("match")');
    expect(read('ClubWidget.swift')).toContain('.widgetURL(WidgetLink.club)');
    expect(read('MatchLiveActivity.swift').match(/\.widgetURL\(WidgetLink\.match\)/g)).toHaveLength(2);
  });

  // The game only uses HTTPS, which Apple exempts. Without the answer every TestFlight
  // build waits for someone to give it in App Store Connect.
  it('answers the export compliance question', () => {
    expect(INFO_PLIST).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  });

  it('runs landscape only, with no status bar, on arm64', () => {
    expect(plistArray('UISupportedInterfaceOrientations')).toEqual(['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']);
    expect(INFO_PLIST).not.toMatch(/UISupportedInterfaceOrientations~ipad/);
    expect(INFO_PLIST).toMatch(/<key>UIStatusBarHidden<\/key>\s*<true\/>/);
    expect(plistArray('UIRequiredDeviceCapabilities')).toEqual(['arm64']);
  });

  it("the storyboard's screen is GameViewController", () => {
    expect(MAIN_STORYBOARD).toMatch(/customClass="GameViewController"/);
  });

  // Phase 2 (durable saves): `npx cap sync ios` links the save mirror's plugins; a sync
  // run without them installed would drop them and the app would lose its native saves.
  it('links the Filesystem and Share plugins (the save mirror and the share-sheet export)', () => {
    expect(CAP_PACKAGE).toContain('.package(name: "CapacitorFilesystem", path: "../../../node_modules/@capacitor/filesystem")');
    expect(CAP_PACKAGE).toContain('.package(name: "CapacitorShare", path: "../../../node_modules/@capacitor/share")');
    expect(CAP_PACKAGE).toContain('.product(name: "CapacitorFilesystem", package: "CapacitorFilesystem")');
    expect(CAP_PACKAGE).toContain('.product(name: "CapacitorShare", package: "CapacitorShare")');
  });
});
