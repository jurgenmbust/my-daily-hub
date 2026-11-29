// Use the existing versioned import API so history, ownership and conflict checks remain intact.
export function fullRoutineDocument(document, version) {
  if (document.plan?.strength_clearance_pending !== true) throw new Error("Routine is already complete.");
  const next = structuredClone(document);
  next.import_mode = "update";
  next.plan.strength_clearance_pending = false;
  next.plan.version = version;
  return next;
}
