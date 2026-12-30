#!/usr/bin/env bash
#
# testflight.sh [--paid] [--no-upload]
# Builds the current commit as the free internal iPhone app and uploads it to TestFlight,
# for internal testers only. --paid builds it with the real store purchase instead, which
# TestFlight never charges for: set NRL_RC_PRODUCT_ID and NRL_RC_PUBLIC_KEY (the public
# appl_ key) first (docs/specs/native-purchases.md). Run it on the Mac where Xcode is signed in to the paid team.
# --no-upload stops after building, signing and checking. See docs/ios-release.md, section 2.
#
set -euo pipefail
cd "$(dirname "$0")/../.."

id=au.straightcooked.bigrugbycoach
fail() { echo "$1" >&2; exit 1; }

upload=yes
build_script=build:ios:internal
for option in "$@"; do
  case "$option" in
    --no-upload) upload=no ;;
    --paid) build_script=build:ios:paid ;;
    *) fail "Unknown option: $option. Use --paid or --no-upload." ;;
  esac
done
# `npm run testflight --paid`, without the extra --, must not quietly upload the free app.
[ -z "${npm_config_paid:-}" ] || build_script=build:ios:paid
if [ "$build_script" = build:ios:paid ]; then
  [ -n "${NRL_RC_PRODUCT_ID:-}" ] || fail "Set NRL_RC_PRODUCT_ID to the App Store product."
  [[ "${NRL_RC_PUBLIC_KEY:-}" =~ ^appl_[A-Za-z0-9]+$ ]] || fail "Set NRL_RC_PUBLIC_KEY to RevenueCat's public App Store key (it starts with appl_)."
fi
# `npm run testflight --no-upload`, without the extra --, keeps the flag for npm and only sets this.
[ -z "${npm_config_upload+set}" ] || upload=no

[ -z "$(git status --porcelain)" ] || fail "This folder has changes that aren't committed, so the build couldn't be traced to a commit."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fail "Node 22 or newer is needed."

# The team stays out of the repo (tests/iosProject.test.ts).
team="${BIGCOACH_TEAM_ID:-$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | sed -nE 's/.*teamID = "?([A-Z0-9]{10})"?;.*/\1/p' | sort -u)}"
[[ "$team" =~ ^[A-Z0-9]{10}$ ]] || fail "Set BIGCOACH_TEAM_ID: Xcode has no signing team, or more than one."

build=$(date -u +%Y%m%d%H%M) # Apple wants a higher number every time
out="ios/App/build/testflight/$build"
archive="$out/BigCoach.xcarchive"
mkdir -p "$out"

npm ci --no-audit --no-fund
npm run "$build_script"
[ -z "$(git status --porcelain)" ] || fail "The build changed tracked files. Commit them first: $(git status --porcelain)"

xcodebuild archive -quiet -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" -derivedDataPath ios/App/build/testflight/dd \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$team" CURRENT_PROJECT_VERSION="$build"

python3 scripts/ios/check-privacy.py "$archive"
app="$archive/Products/Applications/App.app"
value() { plutil -extract "$2" raw "$1/Info.plist"; }
for pair in "$app|$id" "$app/PlugIns/BigCoachWidgets.appex|$id.widgets"; do
  target="${pair%|*}"
  codesign --verify --strict "$target"
  [ "$(value "$target" CFBundleIdentifier)" = "${pair#*|}" ] || fail "Wrong app ID in $target"
  [ "$(value "$target" CFBundleVersion)" = "$build" ] || fail "Wrong build number in $target"
  [ "$(value "$target" BigCoachAppGroup)" = "group.$id" ] || fail "Wrong App Group in $target"
  codesign -d --entitlements - --xml "$target" 2>/dev/null | grep -qF "<string>group.$id</string>" || fail "App Group isn't signed into $target"
done
echo "Built $(git rev-parse --short HEAD) (${build_script#build:ios:}) as $(value "$app" CFBundleShortVersionString) ($build)."

if [ "$upload" = no ]; then
  echo "Checked, not uploaded: $PWD/$archive"
  exit 0
fi

cat > "$out/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key><string>app-store-connect</string>
	<key>destination</key><string>upload</string>
	<key>signingStyle</key><string>automatic</string>
	<key>teamID</key><string>$team</string>
	<key>testFlightInternalTestingOnly</key><true/>
	<key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$out/export" \
  -exportOptionsPlist "$out/ExportOptions.plist" -allowProvisioningUpdates
echo "Uploaded build $build. It appears in TestFlight once Apple has processed it."
