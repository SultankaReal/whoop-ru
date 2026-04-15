/**
 * Stub type export — the real AppRouter is implemented in apps/web.
 * This placeholder allows the mobile app to import types without
 * creating a circular dependency.
 *
 * In apps/web/src/server/trpc/root.ts, AppRouter is defined and
 * re-exported from this package via a post-build step, OR the
 * mobile app imports directly from apps/web types.
 *
 * For Sprint 1, the mobile app will import types from apps/web directly.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AppRouter = any;
