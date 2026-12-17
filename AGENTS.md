# Desktop verification

Run checks locally. Use `bun run check:size:all` for the full signed app size comparison. Keep GitHub Actions off for now.

Keep automated verification offscreen on a shared Mac. Use the default `bun run check` and `check:*` commands. For direct test processes set `FOREIGN_VIEWS_OFFSCREEN=1` and use the current host. Avoid opening apps, switching Spaces or enabling visible tests unless the user asks for them. Run presentation benchmarks on a dedicated display session.
