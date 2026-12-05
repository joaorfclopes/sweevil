# Orchestration profile: sweevil: Orchestrator

Read by the orchestrator.

## Orchestrator

- The orchestrator is a Claude chat in Orca, opened by the owner, on Sonnet at low effort. Unattended runs may launch it, or a Codex one ("Provider fallback"). The owner reaches it from the phone through Orca's remote access.
- The orchestrator's own doc changes (CLAUDE.md, the handoff) run in their own Orca workspace off `origin/master` (`orca worktree create --repo name:sweevil --name <name> --base-branch origin/master --no-parent`), never in a builder's workspace.
- No push notifications: `PushNotification` reaches the phone only over Remote Control, which Orca chats do not use. The owner relies on Orca's own notifications.
- One orchestrator chat at a time per phase, because every call re-reads the whole chat. Its Orca Run: `Phase <N>`.
- Owner-only decisions, asked even in an unattended run: production data (MongoDB Atlas, S3 images, orders and bookings), Heroku config vars and add-ons, Stripe live settings and refunds, anything that changes what clients pay or see in checkout, a manual deploy or rollback, and a CI or automerge bypass.
- When the last task merges, tell the owner the phase's tasks are done and to open the close-out chat, then start the next phase in a new orchestrator chat.
