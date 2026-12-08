import { t } from "../i18n";
import type { BurndownPoint } from "../domain/burndown";
import type { DailyProgress } from "../domain/progress";
import { dailyMovement, movementPair } from "../domain/movement";

export function appendMovementBreakdown(
  cell: HTMLElement,
  row: DailyProgress | undefined,
  future: boolean,
  point?: BurndownPoint,
) {
  if (future) return;
  const unknown = row?.incompleteRemainingDelta;
  const updates = document.createElement("small");
  updates.className = "cell-movement";
  updates.textContent = t("更新 {pair}", {
    pair: movementPair({
      added: unknown ? null : (row?.added ?? 0),
      reduced: unknown ? null : (row?.reduced ?? 0),
      net: null,
    }),
  });
  updates.title = t("残作業の増減の内訳：残作業更新による増加と減少。");
  cell.append(updates);
  if (!point) return;
  const scope = dailyMovement(point).scope;
  if (scope.added === 0 && scope.reduced === 0) return;
  const changes = document.createElement("small");
  changes.className = "cell-movement scope-movement";
  changes.textContent = t("出入 {pair}", { pair: movementPair(scope) });
  changes.title = t(
    "追加・移管等による出入り。残作業の増減・キャパシティ比の計算には含めず、グラフの全増減に含めます。",
  );
  cell.append(changes);
}
