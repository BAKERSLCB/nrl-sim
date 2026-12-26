"""Check Big Coach's two required-reason files in source or an Xcode archive."""
import argparse
from pathlib import Path
import plistlib
import sys


def check(folder, widget):
    path = folder / "PrivacyInfo.xcprivacy"
    with path.open("rb") as stream:
        entries = plistlib.load(stream)["NSPrivacyAccessedAPITypes"]
    expected = {"UserDefaults": "1C8F.1"}
    if not widget:
        expected["FileTimestamp"] = "C617.1"
    for category, reason in expected.items():
        key = "NSPrivacyAccessedAPICategory" + category
        if not any(entry["NSPrivacyAccessedAPIType"] == key
                   and reason in entry["NSPrivacyAccessedAPITypeReasons"]
                   for entry in entries):
            raise ValueError(f"{path} missing {category} reason {reason}")
    print(f"{path} includes {', '.join(expected.values())}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, nargs="?", help="Path to .xcarchive (defaults to source)")
    archive = parser.parse_args().archive
    if archive:
        apps = list((archive / "Products/Applications").glob("*.app"))
        if len(apps) != 1:
            raise ValueError("Expected exactly one app under Products/Applications")
        app = apps[0]
        widget = app / "PlugIns/BigCoachWidgets.appex"
    else:
        root = Path(__file__).resolve().parents[2] / "ios/App"
        app, widget = root / "App", root / "BigCoachWidgets"
    check(app, False)
    check(widget, True)
    if archive:
        print("Additional manifests to review in Xcode:")
        for path in sorted(app.rglob("PrivacyInfo.xcprivacy")):
            if path.parent not in (app, widget):
                print(path.relative_to(app))
    print("Checked required reasons only. Verify SDK signatures and data collection separately.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError, plistlib.InvalidFileException) as error:
        sys.exit(f"Privacy check failed: {error}")
