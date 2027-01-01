"""Read only GitHub's public policy metadata. Reject an unconfigured environment."""
import json
import os
import re
import sys
import urllib.error
import urllib.request

REPO = "BAKERSLCB/nrl-sim"
ENV = "ios-signing"
OWNER = 229525307
RESOURCE = "environments/" + ENV


def require(condition):
    if not condition:
        raise ValueError("signing gate closed")


def context(env):
    require(env["GITHUB_EVENT_NAME"] == "workflow_dispatch")
    require(env["GITHUB_REPOSITORY"] == REPO and env["GITHUB_REPOSITORY_ID"] == "1413662393")
    require(env["GITHUB_REF"] == "refs/heads/main" and env["GITHUB_REF_PROTECTED"] == "true")
    require(env["GITHUB_ACTOR_ID"] == str(OWNER) and env["GITHUB_TRIGGERING_ACTOR"] == "BAKERSLCB")
    require(env["GITHUB_RUN_ATTEMPT"] == "1" and env["GITHUB_SHA"] == env["REVIEWED_SHA"])
    require(re.fullmatch("[0-9a-f]{40}", env["GITHUB_SHA"]))
    require(re.fullmatch("[1-9][0-9]{0,11}", env["BUILD_NUMBER"]))
    # #2143 records a successful upload for 1.0.0. Also check newer builds in App Store Connect.
    require(int(env["BUILD_NUMBER"]) > 202612291040)
    require(env.get("RUNNER_DEBUG") != "1")


def get(path):
    request = urllib.request.Request("https://api.github.com/repos/" + REPO + "/" + path,
                                     headers={"Authorization": "Bearer " + os.environ["GH_TOKEN"],
                                              "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def policy(environment, policies):
    require(environment["name"] == ENV and environment["deployment_branch_policy"] ==
            {"protected_branches": False, "custom_branch_policies": True})
    rules = [r for r in environment["protection_rules"] if r["type"] == "required_reviewers"]
    require(len(rules) == 1 and rules[0]["prevent_self_review"] is False)
    reviewers = rules[0]["reviewers"]
    require(len(reviewers) == 1 and reviewers[0]["type"] == "User"
            and reviewers[0]["reviewer"]["id"] == OWNER)
    require(policies["total_count"] == 1)
    branch, = policies["branch_policies"]
    require(branch["type"] == "branch" and branch["name"] == "main")


def approved(history, environment_id):
    require(any(review["state"] == "approved" and review["user"]["id"] == OWNER
                and any(e["id"] == environment_id for e in review["environments"])
                for review in history))


def main(mode):
    smoke = mode == "inspect" and os.environ["GITHUB_EVENT_NAME"] == "push"
    if not smoke:
        require(mode in ("check", "approved"))
        context(os.environ)
    branch = get("branches/main")
    if smoke:
        print("Public main protection flag:", branch["protected"])
    else:
        require(branch["protected"] is True and branch["commit"]["sha"] == os.environ["GITHUB_SHA"])
    try:
        environment = get(RESOURCE)
        policy(environment, get(RESOURCE + "/deployment-branch-policies"))
    except urllib.error.HTTPError as error:
        if smoke and error.code == 404:
            print("Signing environment policy not found. Signing disabled.")
            return
        raise
    except (KeyError, TypeError, ValueError):
        if smoke:
            print("Signing environment policy not ready. Signing disabled.")
            return
        raise
    if mode == "approved":
        approved(get("actions/runs/" + os.environ["GITHUB_RUN_ID"] + "/approvals"), environment["id"])
    print("Environment policy checked.")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Exception:
        sys.exit("Signing gate closed. Check the reviewed main commit, build number, policy and approval.")
