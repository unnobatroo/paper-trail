---
name: release
description: Release Paper Trail's main branch to the public demo.
disable-model-invocation: true
---

# Release the demo

Merging doesn't release. The steps are in the wiki, under
[Release a new version](https://github.com/unnobatroo/paper-trail/wiki/Deployment#release-a-new-version):
read them now, they change.

1. **Before.** `main` is green, and you are on a clean checkout of it. List what changed since the last
   release. Look for new files in `db/sql/` and changes to the language profile.
2. **Ask.** Say what goes live, what changes in the database, and how to go back. Wait for a yes to
   exactly that.
3. **The database first**, if it changes, and only the `demo` schema. Copy the tables before you touch
   them, and let the read-only login read any new one.
4. **Deploy**, then look at the live site: the addresses the wiki names, the front page, a promise, and
   what this release changed.
5. **If something is wrong**, promote the previous deployment first and look for the cause afterwards.
6. **Report** what is live, what you checked, and what you did not.
