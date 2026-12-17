# Tracking planned work

Use [ROADMAP.md](ROADMAP.md) as the shared tracker. When a plan changes, update its existing entry or add a new stable FV number with a concrete verification step. Keep speculative ideas under Experiments.

When work starts, mark the entry **In progress**. If blocked, note what would unblock it. Once verified on `main`, move the checked item to Shipped with its ID and a link to the test, guide or commit. Include the roadmap update with the related change when possible.

# Desktop verification

Run checks locally. Use `bun run check:size:all` for the full signed app size comparison. Keep GitHub Actions off for now.

Keep automated verification offscreen on a shared Mac. Use the default `bun run check` and `check:*` commands. For direct test processes set `FOREIGN_VIEWS_OFFSCREEN=1` and use the current host. Avoid opening apps, switching Spaces or enabling visible tests unless the user asks for them. Run presentation benchmarks on a dedicated display session.
