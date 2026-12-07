import type { BurndownChange, BurndownPoint } from "./burndown";
import { formatNumber } from "./report";

export interface Movement {
  added: number | null;
  reduced: number | null;
  net: number | null;
}
export interface DailyMovement {
  updates: Movement;
  scope: Movement;
  total: Movement;
}
const unknown = (): Movement => ({ added: null, reduced: null, net: null });

function sum(changes: readonly BurndownChange[]): Movement {
  if (changes.some((change) => change.delta === null)) return unknown();
  const added = changes.reduce(
    (value, change) => value + Math.max(0, change.delta!),
    0,
  );
  const reduced = changes.reduce(
    (value, change) => value + Math.max(0, -change.delta!),
    0,
  );
  return { added, reduced, net: added - reduced };
}

/** Each revision event contributes once; never sum progress deltas on top of events. */
export function dailyMovement(point: BurndownPoint): DailyMovement {
  if (point.baseline || point.status !== "known")
    return { updates: unknown(), scope: unknown(), total: unknown() };
  const updates = point.progress?.incompleteRemainingDelta
    ? unknown()
    : sum(point.changes.filter((change) => change.kind === "remaining-change"));
  const scope = sum(
    point.changes.filter((change) => change.kind !== "remaining-change"),
  );
  const total =
    updates.added === null || scope.added === null
      ? unknown()
      : {
          added: updates.added + scope.added,
          reduced: updates.reduced! + scope.reduced!,
          net: updates.net! + scope.net!,
        };
  return { updates, scope, total };
}

export function signedNumber(value: number | null): string {
  return value === null ? "—" : `${value > 0 ? "+" : ""}${formatNumber(value)}`;
}

export function movementPair(movement: Movement): string {
  return `${movement.added === null ? "—" : `＋${formatNumber(movement.added)}`} ／ ${movement.reduced === null ? "—" : `−${formatNumber(movement.reduced)}`}`;
}
