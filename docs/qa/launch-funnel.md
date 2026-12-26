# Launch funnel · #1954

Use the existing EU Big Coach project. These are saved-view definitions for the
operator. Ingestion and dashboard creation still need project access. See
[the deployment stamps](../deployment.md) and [error reporting](posthog-error-reporting.md).

## Population and periods

Only consenting play is observable. Use completed UTC days, last 7 versus the
previous 7, and plot daily counts too. Split by exact `app_env`, `platform` and
`app_build` (date + short SHA). Start with an empty production allowlist. Add
only verified released triples. Exclude developer builds, internal Play tracks,
test outcomes and probes. A shared test/release binary cannot distinguish test
attempts from real taps without more evidence. Suppress its sales ratio.
Use a separate tester view, never extrapolate to all installs or report revenue.

## Tiles and event dictionary

| Question | Count or distribution | Denominator and limits |
|---|---|---|
| Do new trials progress? | `finals_trial` by `step`: entered, resumed, decision_made, biff_shown | entered counts new attempts including replays. resumed counts openings of an existing trial. Compare step volumes, not unique players. Decision requires a successful tap, BIFF counts a shown card, both once per page so reloads can repeat exposure |
| Who earns the final? | semi_won / (semi_won + semi_lost) | settled semis. Compare final_won + final_lost against semi_won as volumes across the window. A resume alone never repeats a result |
| What happens after the call? | local_club_started, first_facility_built, first_signing, demo_completed | local_club_started counts new prologue clubs. Other firsts can include ordinary career starts. Show separately until a cohort can be isolated. Either action order is valid |
| What happens at the offer? | unlock_offer_viewed, unlock_offer_dismissed, purchase_tapped | entry=demo, show counts per view. Dismissal covers Not now and system Back on Local, not abandonment or replay. Title events can be lost before a career opens |
| Does checkout work? | purchase_result by outcome and route. confirmed / store taps and confirmed / demo views | use matching entry and period. Show failed, cancelled, already_owned, unverified and test separately. A web_link tap proves no sale. Restore success and empty restores unavailable. A failed restore is a separate error, not a purchase |
| How quickly does play begin? | first_kickoff by time_to_kickoff and fixture_type, second_fixture_started, first_live_call, first_call_payoff, halftime_plan_shown and halftime_plan_changed | career_started volume and first kick-offs by bucket. Kick-off is a proxy from opening the club, not install time. Compare changed / shown by fixture type |
| Do matches finish? | match_finished by finish_method, fixture_type, difficulty and result | show shares of finishes across watched, skip_to_full_time, fast_forward and forfeit. All-start denominator unavailable, so no overall completion rate. Do not divide all results by first starts |
| How far do clubs progress? | first_starting_nine_change, first_signing, first_facility_built, season_finished, career_returned_later_day | compare volumes to career_started. Weeks played and repeat build/sign counts unavailable. A later local day is one device-local milestone, not a returning person |

Do not join daily anonymous hashes. D1/D7/D30 would mean distinct members of an
opening-day cohort playing on exactly day +1/+7/+30 divided by the original
eligible cohort after that window matures. All three unavailable pending #455.
Use no new identifier. A zero denominator is unavailable, not 0% conversion.

## Rehearsal and operation

- Run `VITE_APP_ENV=dev npm run e2e:analytics -- --finals` and
  `VITE_APP_ENV=prod VITE_RELEASE=1 VITE_DEV_SETTINGS=0 npm run e2e:analytics`.
  They intercept the SDK locally. Inspect the first attempt, refusal, reload,
  failure and duplicate cases. An unreachable collector must leave play intact.
- Record source, title build, store version/track, consent, UTC window, exact filter,
  expected vs observed counts and an access-controlled evidence link per build.
  Before any approved live check, isolate a labelled test cohort. If a product
  event cannot be isolated, do not seed it. No production purchase.
- Proposed owner Leon or release delegate. Check blockers and missing series daily
  at launch, then review weekly. Verify current project limits first, warn at 75%
  of the approved monthly allowance, review at 90% and keep paid overages off.
  Review retention, deletion and disclosures with #455 before enablement.
