// Collision-safe ID generation for client-side records.
//
// Uses crypto.getRandomValues (cryptographically strong; available in every
// modern browser – including non-HTTPS origins such as a LAN dev server, where
// crypto.randomUUID is unavailable – and in Node 19+ for tests).
//
// Formats (existing stored IDs are kept as-is; both old and new formats are valid):
//   Employee   : EMP-<8 uppercase hex>          e.g. EMP-3F9A1C2B
//                (legacy: EMP-<4 digits>)       – short because it is shown in the UI;
//                uniqueness within the organization is guaranteed by checking
//                existing IDs and regenerating on the (astronomically rare) clash.
//   Evaluation : eval_<ms>_<32 hex>             – the eval_<ms> prefix keeps the legacy
//                (legacy: eval_<ms>)              timestamp parsing used for tie-breaking;
//                                                 128 random bits make same-millisecond
//                                                 collisions practically impossible.

const MAX_ATTEMPTS = 100;

export function randomHex(byteCount) {
  const bytes = new Uint8Array(byteCount);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const toIdSet = (existingIds) =>
  existingIds instanceof Set ? existingIds : new Set(Array.from(existingIds ?? [], String));

export function createEmployeeId(existingIds = []) {
  const taken = toIdSet(existingIds);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const id = `EMP-${randomHex(4).toUpperCase()}`;
    if (!taken.has(id)) return id;
  }
  throw new Error('Unable to generate a unique employee ID. Please try again.');
}

export function createEvaluationId(now = new Date(), existingIds = []) {
  const taken = toIdSet(existingIds);
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const id = `eval_${now.getTime()}_${randomHex(16)}`;
    if (!taken.has(id)) return id;
  }
  throw new Error('Unable to generate a unique evaluation ID. Please try again.');
}

// Gives a fresh ID only to evaluations whose ID is missing or already used
// earlier in the same history. Returns the original array when nothing changed.
function repairEvaluationIds(evaluations) {
  if (!Array.isArray(evaluations)) return evaluations;
  const seen = new Set();
  let changed = false;
  const repaired = evaluations.map((ev) => {
    const id = ev && ev.id != null && ev.id !== '' ? String(ev.id) : null;
    if (id && !seen.has(id)) {
      seen.add(id);
      return ev;
    }
    changed = true;
    const recordedAt = Date.parse(ev?.recordedAt);
    const newId = createEvaluationId(
      new Date(Number.isFinite(recordedAt) ? recordedAt : Date.now()),
      seen
    );
    seen.add(newId);
    return { ...ev, id: newId };
  });
  return changed ? repaired : evaluations;
}

// Backwards-compatible repair for records already in storage.
// Valid, unique IDs are NEVER changed. Only an ID that is missing, or that
// duplicates an ID used by an EARLIER record, is replaced – otherwise edit /
// delete / profile lookup (which match by ID) would act on several records.
// Returns the original array (same reference) when nothing needed repair.
export function ensureUniqueIds(employees) {
  if (!Array.isArray(employees)) return employees;
  const allIds = new Set(employees.map((emp) => String(emp?.id ?? '')));
  const seen = new Set();
  let changed = false;

  const repaired = employees.map((emp) => {
    if (!emp || typeof emp !== 'object') return emp;
    let next = emp;

    const id = emp.id != null && emp.id !== '' ? String(emp.id) : null;
    if (id && !seen.has(id)) {
      seen.add(id);
    } else {
      const newId = createEmployeeId(new Set([...allIds, ...seen]));
      seen.add(newId);
      next = { ...next, id: newId };
      changed = true;
    }

    const evaluations = repairEvaluationIds(next.evaluations);
    if (evaluations !== next.evaluations) {
      next = { ...next, evaluations };
      changed = true;
    }
    return next;
  });

  return changed ? repaired : employees;
}
