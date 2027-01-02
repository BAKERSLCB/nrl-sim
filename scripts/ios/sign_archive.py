"""One signed Release archive on an approved, disposable GitHub macOS runner. Optional internal upload."""
import base64
from contextlib import ExitStack
from datetime import datetime
import hashlib
import os
from pathlib import Path
import plistlib
import re
import secrets
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parent))
from signing_gate import context, require, main as check_gate

APP = "au.straightcooked.bigrugbycoach"
IDS = (APP, APP + ".widgets")
GROUP = "group." + APP
PROJECT = Path("ios/App/App.xcodeproj")
PBX = PROJECT / "project.pbxproj"
PUBLIC = Path("ios/App/App/public")
PROFILES = Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles"
SIGNING_INPUTS = ("IOS_P12_BASE64", "IOS_P12_PASSWORD", "IOS_APP_PROFILE_BASE64",
                  "IOS_WIDGET_PROFILE_BASE64", "IOS_TEAM_ID")


def run(*args, cwd=None):
    # Never inherit workflow command files, tokens, signing inputs or debug options.
    return subprocess.run(args, cwd=cwd, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, env={
                              "HOME": str(Path.home()), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin",
                              "TMPDIR": os.environ["TMPDIR"], "LANG": "en_US.UTF-8",
                          }).stdout


def claims(ent, team, bundle):
    require(ent["application-identifier"] == team + "." + bundle)
    require(ent["com.apple.developer.team-identifier"] == team)
    require(ent["com.apple.security.application-groups"] == [GROUP])
    require(ent.get("get-task-allow", False) is False)


def profiles(pair, team):
    require(re.fullmatch("[A-Z0-9]{10}", team))
    require(len(pair) == 2 and pair[0]["UUID"] != pair[1]["UUID"])
    for profile, bundle in zip(pair, IDS):
        require(re.fullmatch("[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}", profile["UUID"]))
        require(profile["TeamIdentifier"] == [team] and "iOS" in profile["Platform"])
        require(profile["CreationDate"] <= datetime.utcnow() < profile["ExpirationDate"])
        require("ProvisionedDevices" not in profile and "ProvisionsAllDevices" not in profile)
        ent = profile["Entitlements"]
        claims(ent, team, bundle)
        require(ent["get-task-allow"] is False and ent["beta-reports-active"] is True)
        require(len(profile["DeveloperCertificates"]) == 1)
    cert = pair[0]["DeveloperCertificates"][0]
    require(cert and cert == pair[1]["DeveloperCertificates"][0])
    return cert


def manual_project(source, pair, team):
    # Edit only the two Release target configurations on the disposable runner.
    for target, profile in zip(("App", "BigCoachWidgets"), pair):
        setting = f"CODE_SIGN_ENTITLEMENTS = {target}/{target}.entitlements;"
        pattern = (r"(?m)^[ \t]*[A-F0-9]+ /\* Release \*/ = \{\n"
                   r"(?:(?!^\s*\};).)*?" + re.escape(setting) + r"\s+CODE_SIGN_STYLE = Automatic;")
        matches = list(re.finditer(pattern, source, re.DOTALL))
        require(len(matches) == 1)
        match = matches[0]
        replacement = (f'CODE_SIGN_STYLE = Manual;\n\t\t\t\tDEVELOPMENT_TEAM = {team};\n'
                       f'\t\t\t\tCODE_SIGN_IDENTITY = "Apple Distribution";\n'
                       f'\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "{profile["UUID"]}";')
        source = source[:match.start()] + match[0].replace("CODE_SIGN_STYLE = Automatic;", replacement) + source[match.end():]
    return source


def xcode(action, build, root):
    return ("xcodebuild", action, "-project", str(PROJECT), "-scheme", "App",
            "-configuration", "Release", "-destination", "generic/platform=iOS",
            "-derivedDataPath", str(root / "DerivedData"), "-disableAutomaticPackageResolution",
            "-skipPackageUpdates", "CURRENT_PROJECT_VERSION=" + build)


def check_archive(archive, build):
    run("python3", "-I", "scripts/ios/check-privacy.py", archive)
    app = archive / "Products/Applications/App.app"
    widget = app / "PlugIns/BigCoachWidgets.appex"
    require(list((app / "PlugIns").glob("*.appex")) == [widget])
    run("cmp", PUBLIC.parent / "capacitor.config.json", app / "capacitor.config.json")
    run("diff", "-qr", PUBLIC, app / "public")
    require((app / "public/native-store-mode.txt").read_text().strip() == "off")
    require((app / "public/index.html").stat().st_size > 0)
    run("sh", "scripts/check-native-store.sh", app / "public")
    for target, bundle in zip((app, widget), IDS):
        info = plistlib.loads((target / "Info.plist").read_bytes())
        require(info["CFBundleIdentifier"] == bundle and info["BigCoachAppGroup"] == GROUP)
        require(info["DTPlatformName"] == "iphoneos" and info["CFBundleVersion"] == build)
        require(info["CFBundleShortVersionString"] == "1.0.0")
        if bundle == APP:
            url, = info["CFBundleURLTypes"]
            require(url["CFBundleURLSchemes"] == [APP] and info["NSSupportsLiveActivities"] is True)
        else:
            require(info["BigCoachURLScheme"] == APP)
        run("xcrun", "lipo", target / info["CFBundleExecutable"], "-verify_arch", "arm64")
    return app, widget


def check_signed(target, bundle, team, profile, cert, root):
    require((target / "embedded.mobileprovision").read_bytes() == profile.read_bytes())
    run("codesign", "--verify", "--strict", "--deep", target)
    ent = run("codesign", "--display", "--entitlements", "-", "--xml", target)
    claims(plistlib.loads(ent), team, bundle)
    require(leaf_certificate(target, root) == cert)


def leaf_certificate(target, root):
    # Use Apple's default codesign0 output in a fresh directory per target.
    with tempfile.TemporaryDirectory(dir=root) as folder:
        run("codesign", "--display", "--extract-certificates", target.resolve(), cwd=folder)
        return (Path(folder) / "codesign0").read_bytes()


def upload_internal(archive, root, pair, team, fingerprint, inputs):
    issuer, key_id = inputs["ASC_ISSUER_ID"], inputs["ASC_KEY_ID"]
    require(re.fullmatch("[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}", issuer))
    require(re.fullmatch("[A-Z0-9]{10}", key_id))
    key = base64.b64decode(inputs["ASC_P8_BASE64"], validate=True)
    require(key.startswith(b"-----BEGIN PRIVATE KEY-----") and key.rstrip().endswith(b"-----END PRIVATE KEY-----"))
    options = root / "ExportOptions.plist"
    options.write_bytes(plistlib.dumps(dict(
        method="app-store-connect", destination="upload", signingStyle="manual",
        teamID=team, signingCertificate=fingerprint,
        provisioningProfiles={b: p["UUID"] for b, p in zip(IDS, pair)},
        testFlightInternalTestingOnly=True, manageAppVersionAndBuildNumber=False,
    )))
    check_gate("approved")
    path = root / f"AuthKey_{key_id}.p8"
    try:
        with path.open("xb") as file:
            file.write(key)
        print("Starting internal upload. Check Build Uploads before any retry.", flush=True)
        run("xcodebuild", "-exportArchive", "-archivePath", archive, "-exportPath", root / "export",
            "-exportOptionsPlist", options, "-allowProvisioningUpdates",
            "-authenticationKeyIssuerID", issuer, "-authenticationKeyID", key_id,
            "-authenticationKeyPath", path)
    finally:
        path.unlink(missing_ok=True)
    print("Upload command succeeded. Confirm processing and Internal in TestFlight.")


def sign(inputs, build, root):
    team = inputs["IOS_TEAM_ID"]
    with ExitStack() as cleanup:
        paths = []
        pair = []
        for name in SIGNING_INPUTS[2:4]:
            path = root / name
            path.write_bytes(base64.b64decode(inputs[name], validate=True))
            pair.append(plistlib.loads(run("security", "cms", "-D", "-i", path)))
            paths.append(path)
        cert = profiles(pair, team)
        project = PBX.read_text()
        cleanup.callback(PBX.write_text, project)
        PBX.write_text(manual_project(project, pair, team))
        PROFILES.mkdir(parents=True, exist_ok=True)
        for profile, path in zip(pair, paths):
            dest = PROFILES / (profile["UUID"] + ".mobileprovision")
            with dest.open("xb") as installed:
                cleanup.callback(dest.unlink)
                installed.write(path.read_bytes())

        p12 = root / "identity.p12"
        p12.write_bytes(base64.b64decode(inputs["IOS_P12_BASE64"], validate=True))
        keychain = root / "temporary.keychain-db"
        password = secrets.token_hex(32)
        previous = [s.strip().strip('"') for s in run("security", "list-keychains", "-d", "user").decode().splitlines()]
        run("security", "create-keychain", "-p", password, keychain)
        cleanup.callback(run, "security", "delete-keychain", keychain)
        cleanup.callback(run, "security", "list-keychains", "-d", "user", "-s", *previous)
        run("security", "set-keychain-settings", "-lut", "1800", keychain)
        run("security", "unlock-keychain", "-p", password, keychain)
        run("security", "import", p12, "-k", keychain, "-P", inputs["IOS_P12_PASSWORD"],
            "-T", "/usr/bin/codesign", "-x", "-f", "pkcs12")
        p12.unlink()
        run("security", "set-key-partition-list", "-S", "apple-tool:,apple:,codesign:", "-s", "-k", password, keychain)
        run("security", "list-keychains", "-d", "user", "-s", keychain)
        identities = run("security", "find-identity", "-v", "-p", "codesigning", keychain).decode()
        fingerprint = hashlib.sha1(cert).hexdigest().upper()  # macOS keychain identity label
        require(identities.count(") ") == 1 and fingerprint + ' "Apple Distribution:' in identities)
        require("(" + team + ')"' in identities)
        archive = root / "BigCoach.xcarchive"
        run(*xcode("archive", build, root), "-quiet", "-archivePath", archive,
            "CODE_SIGNING_ALLOWED=YES", "CODE_SIGNING_REQUIRED=YES")
        targets = check_archive(archive, build)
        for target, bundle, profile in zip(targets, IDS, paths):
            check_signed(target, bundle, team, profile, cert, root)
        if "ASC_KEY_ID" in inputs:
            upload_internal(archive, root, pair, team, fingerprint, inputs)


def main():
    os.umask(0o077)
    context(os.environ)
    inputs = {key: os.environ.pop(key) for key in SIGNING_INPUTS}
    mode = os.environ.get("UPLOAD_INTERNAL", "false")
    require(mode in ("true", "false"))
    if mode == "true":
        for key in ("ASC_ISSUER_ID", "ASC_KEY_ID", "ASC_P8_BASE64"):
            inputs[key] = os.environ.pop(key)
    require(all(inputs.values()))
    require(run("git", "rev-parse", "HEAD").decode().strip() == os.environ["GITHUB_SHA"])
    require(not run("git", "status", "--porcelain"))
    require(run("xcodebuild", "-version").startswith(b"Xcode 27."))
    require(run("xcrun", "--sdk", "iphoneos", "--show-sdk-version").startswith(b"27."))
    with tempfile.TemporaryDirectory(dir=os.environ["RUNNER_TEMP"]) as tmp:
        sign(inputs, os.environ["BUILD_NUMBER"], Path(tmp))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Even exception strings and subprocess arguments can contain private data.
        sys.exit("Signed archive failed. If upload started, check Build Uploads before retrying.")
    print("PASS signed internal archive. Both signatures, profiles, groups, versions, assets and required reasons verified.")
