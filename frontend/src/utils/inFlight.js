// In-flight submission guard: runs an async task at most once at a time.
//
// React state alone cannot stop a fast double-click, because both clicks can run
// before the "saving" state re-renders. This guard is a plain synchronous flag, so a
// second call made while the first is still pending is rejected immediately.
// Pure (no React) so it can be unit tested; components hold one instance each.
export function createInFlightGuard() {
  let pending = false;
  return {
    isPending: () => pending,
    // Returns { started: false } when another run is still pending; otherwise
    // { started: true, value }. Errors from the task propagate, and the guard is
    // always released afterwards so the user can retry.
    async run(task) {
      if (pending) return { started: false };
      pending = true;
      try {
        return { started: true, value: await task() };
      } finally {
        pending = false;
      }
    },
  };
}
