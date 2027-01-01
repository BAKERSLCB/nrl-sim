#!/bin/bash
# Also exercised without credentials by the unsigned archive workflow.
set -euo pipefail
test "$(git rev-parse HEAD)" = "$GITHUB_SHA"
xcodebuild -version | grep -E '^Xcode 27([.]|$)'
xcrun --sdk iphoneos --show-sdk-version | grep -E '^27([.]|$)'
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)'
npm ci --ignore-scripts --no-audit --no-fund
npm run build:ios:internal
test "$(cat ios/App/App/public/native-store-mode.txt)" = off
sh scripts/check-native-store.sh ios/App/App/public
xcodebuild -resolvePackageDependencies -project ios/App/App.xcodeproj -scheme App \
  -disableAutomaticPackageResolution -skipPackageUpdates -quiet
test -z "$(git status --porcelain)"
