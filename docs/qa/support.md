# Player support · #1958

Title or club → Settings → Help & Support. The panel works without a game
account, analytics or ownership. On the trial poster use Careers to reach
Settings. The support page opens separately. The report link opens a draft.
Only a player pressing Send in their mail app can send it. A failed handoff
leaves the support address visible. The preview uses the bundled game version,
platform and title build. It does not guess the native build number or OS.
A player can add a cropped screenshot in their mail app.

## Proposed inbox procedure

- Leon to confirm a duty owner, backup, staffed hours and access to the existing
  support@straightcooked.com inbox. Test receipt and branded replies with a
  controlled mailbox after authorisation. Check the web support URL, native
  link handling and store metadata in each candidate.
- Use the inbox thread as the reference. Acknowledge receipt with a private
  case reference and next update time. A draft or an opened link proves neither
  receipt nor response. No automatic acknowledgements in this build.
- Prioritise lost careers, blocked purchases and inability to play. Escalate
  immediately to the release owner, preserve local data and advise against
  reinstalling or paying again. Target acknowledgement within one staffed hour.
  Other bugs and accessibility feedback within two working days.
- Keep screenshots and contact details in the restricted inbox. Escalate
  privacy requests directly to the owner. Never paste a save, receipt or raw
  message into GitHub or analytics. Agree access, deletion and retention in
  #455. Record only anonymised symptoms, version, reproduction and outcome.
- Verify the resolution on the affected build path. With reply approval,
  send the workaround or fixed version on the same thread and confirm recovery.

Run `npm run build` then `node scripts/e2e-support.mjs`. The local test opens
both Settings panels on a small touch viewport, checks the optional preview
and prevents mail handoff. It cannot verify real inbox delivery.
