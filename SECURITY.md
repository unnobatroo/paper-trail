# Security policy

Report security problems privately, not in a public issue, through GitHub's
private reporting:

<https://github.com/unnobatroo/paper-trail/security/advisories/new>

Describe what you found, how to trigger it, and what it could lead to. The
maintainers acknowledge reports within a few days, and you're credited in the
advisory when the fix ships.

`main` is the only supported branch. The project is before version 1.0, and
fixes land there.

## What to report

These problems matter most:

- Leaked secrets. Database passwords, reviewers' passwords, and model or API tokens
  (including `TYPESAFE_API_KEY`) must never reach the browser, the logs, or git.
  Any path that could leak them is reportable.
- Escaped fetching. The app fetches only domains in its official source
  registry. Anything that lets untrusted input widen that list, or send
  requests elsewhere, including to private addresses, is reportable.
- Untrusted content. Fetched pages and PDF text flow into the app and the
  database. Cross-site scripting or injection through crafted content is
  reportable.
- Skipped review. Any route that lets pipeline output enter the record without
  a person's approval breaks the project's core promise.
- Write-gate bypass. Every endpoint that changes the record needs a login; a
  route that skips the check is reportable. Anyone may send a reader's message.

## What isn't a security issue

These are usually ordinary issues:

- A vulnerability in a dependency without a demonstrated exploit path through
  Paper Trail. Open a regular issue to ask for an update.
- Disagreement with a status hint or a suggested relationship. Those are review
  decisions, and a person always has the final say.
