"""Disposable policy and profile fixtures only. Never invoke security or sign anything."""
import copy
from datetime import datetime, timedelta
import json
import os
from pathlib import Path
import plistlib
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import signing_gate as gate
import sign_archive as archive

TEAM = "FIXTURE123"
CONTEXT = dict(GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_REPOSITORY=gate.REPO,
               GITHUB_REPOSITORY_ID="1413662393", GITHUB_REF="refs/heads/main",
               GITHUB_REF_PROTECTED="true", GITHUB_ACTOR_ID=str(gate.OWNER),
               GITHUB_TRIGGERING_ACTOR="BAKERSLCB", GITHUB_RUN_ATTEMPT="1",
               GITHUB_SHA="a"*40, REVIEWED_SHA="a"*40, BUILD_NUMBER="202612301217")


def fixture(i):
    now = datetime.utcnow()
    return dict(UUID=f"00000000-0000-0000-0000-{i:012d}", Platform=["iOS"], TeamIdentifier=[TEAM],
                CreationDate=now - timedelta(days=1), ExpirationDate=now + timedelta(days=1),
                DeveloperCertificates=[b"fixture"], Entitlements={
                    "application-identifier": TEAM + "." + archive.IDS[i],
                    "com.apple.developer.team-identifier": TEAM,
                    "com.apple.security.application-groups": [archive.GROUP],
                    "get-task-allow": False, "beta-reports-active": True})


class SigningTests(unittest.TestCase):
    def test_context(self):
        gate.context(CONTEXT)
        for field, value in dict(GITHUB_EVENT_NAME="pull_request_target", GITHUB_REF="refs/tags/main",
                                 GITHUB_REF_PROTECTED="false", GITHUB_SHA="b"*40, RUNNER_DEBUG="1",
                                 GITHUB_REPOSITORY_ID="1", GITHUB_ACTOR_ID="1", BUILD_NUMBER="1; exit",
                                 GITHUB_RUN_ATTEMPT="2", GITHUB_TRIGGERING_ACTOR="other").items():
            with self.subTest(field=field), self.assertRaises(ValueError):
                gate.context({**CONTEXT, field: value})

        with self.assertRaises(ValueError):
            gate.context({**CONTEXT, "BUILD_NUMBER": "202612301216"})

    def test_internal_upload(self):
        pair = [fixture(0), fixture(1)]
        data = b"-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----"
        inputs = dict(ASC_KEY_ID="FIXTURE123", ASC_ISSUER_ID=pair[0]["UUID"],
                      ASC_P8_BASE64=archive.base64.b64encode(data))
        with tempfile.TemporaryDirectory() as folder, patch.object(archive, "check_gate") as gate_check, \
                patch.object(archive, "run", side_effect=ValueError("stop")) as run:
            root = Path(folder)
            with patch("builtins.print"), self.assertRaisesRegex(ValueError, "stop"):
                archive.upload_internal(root / "fixture.xcarchive", root, pair, TEAM, "fixture", inputs)
            gate_check.assert_called_once_with("approved")
            run.assert_called_once()
            args = run.call_args[0]
            self.assertEqual(args[:2], ("xcodebuild", "-exportArchive"))
            self.assertFalse(args[args.index("-authenticationKeyPath") + 1].exists())
            options = plistlib.loads((root / "ExportOptions.plist").read_bytes())
            self.assertEqual(options["destination"], "upload")
            self.assertEqual(options["signingStyle"], "manual")
            self.assertIs(options["testFlightInternalTestingOnly"], True)
            self.assertIs(options["manageAppVersionAndBuildNumber"], False)
            self.assertEqual(options["provisioningProfiles"], dict(zip(archive.IDS, [p["UUID"] for p in pair])))

    def test_owner_only(self):
        rule = dict(type="required_reviewers", prevent_self_review=False,
                    reviewers=[dict(type="User", reviewer=dict(id=gate.OWNER))])
        env = dict(name=gate.ENV, protection_rules=[rule],
                   deployment_branch_policy=dict(protected_branches=False, custom_branch_policies=True))
        branches = dict(total_count=1, branch_policies=[dict(type="branch", name="main")])
        gate.policy(env, branches)
        for change in [dict(total_count=2), dict(branch_policies=[dict(type="tag", name="main")]),
                       dict(branch_policies=[dict(type="branch", name="*")])]:
            with self.assertRaises(ValueError):
                gate.policy(env, {**branches, **change})
        for change in [dict(reviewers=[]), dict(prevent_self_review=True)]:
            with self.assertRaises(ValueError):
                gate.policy({**env, "protection_rules": [{**rule, **change}]}, branches)
        approval = dict(state="approved", user=dict(id=gate.OWNER), environments=[dict(id=7)])
        gate.approved([approval], 7)
        for history in [[], [{**approval, "state": "rejected"}], [{**approval, "user": dict(id=8)}]]:
            with self.assertRaises(ValueError):
                gate.approved(history, 7)
        with self.assertRaises(ValueError):
            gate.approved([approval], 8)

    def test_profile_pair(self):
        pair = [fixture(0), fixture(1)]
        self.assertEqual(archive.profiles(pair, TEAM), b"fixture")
        for change in [dict(TeamIdentifier=["OTHER"]), dict(ProvisionedDevices=[]),
                       dict(ProvisionsAllDevices=True), dict(ExpirationDate=datetime.min),
                       dict(UUID=pair[0]["UUID"]), dict(UUID="../bad"), dict(DeveloperCertificates=[b"bad"])]:
            with self.assertRaises(ValueError):
                archive.profiles([pair[0], {**pair[1], **change}], TEAM)
        for field, value in [("get-task-allow", True), ("beta-reports-active", False),
                             ("application-identifier", TEAM + ".*"),
                             ("com.apple.developer.team-identifier", "OTHER"),
                             ("com.apple.security.application-groups", ["group.wrong"])]:
            bad = copy.deepcopy(pair)
            bad[1]["Entitlements"][field] = value
            with self.assertRaises(ValueError):
                archive.profiles(bad, TEAM)

    def test_release_settings(self):
        project = archive.PBX.read_text()
        manual = archive.manual_project(project, [fixture(0), fixture(1)], TEAM)
        self.assertEqual(manual.count("CODE_SIGN_STYLE = Automatic;"), 2)
        self.assertEqual(manual.count("CODE_SIGN_STYLE = Manual;"), 2)
        with tempfile.TemporaryDirectory() as directory:
            pbx = Path(directory) / "project.pbxproj"
            pbx.write_text(manual)
            objects = json.loads(archive.run("plutil", "-convert", "json", "-o", "-", pbx))["objects"]
            for i, target in enumerate(("App", "BigCoachWidgets")):
                item, = [o for o in objects.values() if o["isa"] == "PBXNativeTarget" and o["name"] == target]
                for key in objects[item["buildConfigurationList"]]["buildConfigurations"]:
                    config, settings = objects[key], objects[key]["buildSettings"]
                    if config["name"] == "Release":
                        self.assertEqual(settings["PROVISIONING_PROFILE_SPECIFIER"], fixture(i)["UUID"])
                        self.assertEqual(settings["CODE_SIGN_IDENTITY"], "Apple Distribution")
                    else:
                        self.assertNotIn("PROVISIONING_PROFILE_SPECIFIER", settings)
        with self.assertRaises(ValueError):
            archive.manual_project("", [fixture(0), fixture(1)], TEAM)

    def test_no_credentials(self):
        self.assertFalse(set(archive.SIGNING_INPUTS).intersection(os.environ))
        with patch.dict(os.environ, CONTEXT, clear=True), patch.object(archive, "run") as command:
            with self.assertRaises(KeyError):
                archive.main()
            command.assert_not_called()
        result = subprocess.run(["/usr/bin/python3", "-I", "-B", "scripts/ios/sign_archive.py"],
                                env=CONTEXT, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(result.stdout, b"")
        self.assertTrue(result.stderr.startswith(b"Signed archive failed."))

    def test_cleanup_on_import_error(self):
        inputs = {k: "Zml4dHVyZQ==" for k in archive.SIGNING_INPUTS}
        inputs["IOS_TEAM_ID"] = TEAM
        profiles = iter([fixture(0), fixture(1)])
        def fake(*args):
            if args[:2] == ("security", "cms"):
                return plistlib.dumps(next(profiles))
            if args[:2] == ("security", "import"):
                raise ValueError("fixture failure")
            return b""
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            project = root / "project"
            project.write_bytes(archive.PBX.read_bytes())
            with patch.object(archive, "run", side_effect=fake) as command, \
                    patch.object(archive, "PROFILES", root / "profiles"), patch.object(archive, "PBX", project):
                with self.assertRaisesRegex(ValueError, "fixture failure"):
                    archive.sign(inputs, "2", root)
                command.assert_any_call("security", "delete-keychain", root / "temporary.keychain-db")
                self.assertEqual(list(archive.PROFILES.iterdir()), [])
            self.assertEqual(project.read_bytes(), archive.PBX.read_bytes())

    def test_public_leaf_reader(self):
        # Read the existing Apple signature on a system binary. No keychain or signing.
        with tempfile.TemporaryDirectory() as folder:
            self.assertTrue(archive.leaf_certificate(Path("/bin/ls"), folder))
            self.assertEqual(list(Path(folder).iterdir()), [])

    def test_signed_target_checks(self):
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory)
            profile = target / "fixture"
            profile.write_bytes(b"mock profile")
            (target / "embedded.mobileprovision").write_bytes(profile.read_bytes())
            ent = fixture(0)["Entitlements"]
            with patch.object(archive, "run", return_value=plistlib.dumps(ent)), \
                    patch.object(archive, "leaf_certificate", return_value=b"fixture"):
                archive.check_signed(target, archive.APP, TEAM, profile, b"fixture", target)
                for bundle, cert in [(archive.APP, b"bad"), (archive.IDS[1], b"fixture")]:
                    with self.assertRaises(ValueError):
                        archive.check_signed(target, bundle, TEAM, profile, cert, target)
                profile.write_bytes(b"changed profile")
                with self.assertRaises(ValueError):
                    archive.check_signed(target, archive.APP, TEAM, profile, b"fixture", target)

    def test_real_unsigned_archive(self):
        plist = ARCHIVE / "Products/Applications/App.app/Info.plist"
        build = plistlib.loads(plist.read_bytes())["CFBundleVersion"]
        targets = archive.check_archive(ARCHIVE, build)
        self.assertTrue(all(not (t / "embedded.mobileprovision").exists() for t in targets))
        with self.assertRaises(ValueError):
            archive.check_archive(ARCHIVE, build + "0")


if __name__ == "__main__":
    ARCHIVE = Path(sys.argv.pop())
    unittest.main(verbosity=2)
