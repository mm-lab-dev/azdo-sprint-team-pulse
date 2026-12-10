export type LanguagePreference = "auto" | "ja" | "en";
export type Language = "ja" | "en";
const english: Record<string, string> = {
  "表示時に読み込みます。": "Loads when in view.",
  "Azure DevOpsから開いてください。": "Open this extension from Azure DevOps.",
  日: "Days",
  メンバーごとの残作業とキャパシティ:
    "Track Remaining Work against Sprint Capacity.",
  表示オプション: "Display options",
  "タイムゾーン: {zone}": "Time zone: {zone}",
  集計について: "About these totals",
  "残作業はRemaining Work、完了作業はCompleted Work、キャパシティはAzure DevOpsのチーム設定（Capacity）です。":
    "Remaining Work and Completed Work are Azure DevOps fields. Capacity comes from the team settings.",
  グラフの見方: "How to read the chart",
  イテレーション移動で受入: "Moved into this iteration",
  イテレーション移動で除外: "Moved out of this iteration",
  "{count}件選択": "{count} selected",
  選択なし: "None selected",
  全選択: "Select all",
  全解除: "Clear all",
  表示するメンバー: "Members to display",
  "メンバー {name}": "Member {name}",
  チームとスプリント: "Team and Sprint",
  表示設定: "Display settings",
  "表示対象がありません。メンバーの選択を確認してください。":
    "Nothing to display. Check the member selection.",
  "このSprintには日あたりのCapacityが設定されたメンバーがいません。":
    "No members have a positive daily Capacity configured for this Sprint.",
  "未入力の工数は0として集計します。履歴の取得失敗は0にせずエラーにします。理想線は残りキャパシティに設定割合を掛けた値です。":
    "Blank effort fields count as zero. Failed history requests are errors, never zero. The ideal line is remaining Capacity multiplied by the configured percentage.",
  "未入力・未取得を含むため残作業を確定できません。":
    "Remaining Work is unknown because data is missing.",
  "現在のスプリントを一意に特定できません。日付を確認してください。":
    "The current Sprint is missing or ambiguous. Check the Sprint dates.",
  チーム: "Team",
  スプリント: "Sprint",
  メンバー: "Member",
  全員: "Everyone",
  未割当: "Unassigned",
  表示: "Display",
  表: "Table",
  グラフ: "Chart",
  グラフ形式: "Chart style",
  言語: "Language",
  自動: "Automatic",
  "ローソク足＋終値線": "Candlesticks + closing line",
  "線＋増減の棒": "Line + daily changes",
  詳細: "Details",
  拡大: "Expand",
  閉じる: "Close",
  開始: "Start",
  未来日: "Future",
  "残作業（Remaining Work）": "Remaining Work",
  "残作業・当日増減": "Remaining Work / daily changes",
  残作業の増減: "Remaining Work change",

  日付: "Date",
  更新: "Updates",
  出入: "Scope",
  不明: "Unknown",
  日末: "Day-end",
  開始時の残作業: "Opening Remaining Work",
  集計時点: "As of",
  日末の残作業: "Closing Remaining Work",
  時刻: "Time",
  変化の理由: "Change",
  増減: "Delta",
  記録された時刻と変化: "Recorded updates",
  実績なし: "No actual data",
  理想線なし: "No ideal line",
  開始時の残作業が不明: "Opening workload is unknown",
  キャパシティに未設定あり: "Capacity is not configured",
  期間のキャパシティ合計が0: "Total Sprint Capacity is zero",
  "開始時（初日より前の状態）": "Opening balance (before the first day)",
  "開始値・日中範囲が不明（最終残作業量のみ表示）":
    "Opening balance or range unknown (closing balance only)",
  "青線：最終残作業量": "Blue: closing balance",
  "実線：残作業": "Solid: Remaining Work",
  理想線: "Ideal",
  "橙：残量増加": "Orange: increase",
  "青緑：残量減少": "Teal: decrease",
  "橙の棒：＋増加": "Orange bars: increases",
  "青緑の棒：−減少": "Teal bars: decreases",
  メンバー別バーンダウン: "Member burndowns",
  "ヒゲ＝日中最大・最小": "Wicks: intraday high/low",
  "淡色・点線＝追加・移管等": "Light/dotted: scope changes",
  "棒 ＋増加／−減少 · 淡色・点線：追加・移管等":
    "Bars: + increases / − decreases · Light/dotted: scope",
  Task追加: "Task added",
  対象範囲へ追加: "Entered scope",
  対象範囲から除外: "Left scope",
  担当移管で受入: "Assignment received",
  担当移管で引渡: "Assignment transferred",
  "残作業の更新（見積変更・訂正等を含む）":
    "Remaining Work updated (including re-estimates and corrections)",
  "日付の点・ローソク足・増減の棒をクリックすると、その日の時間別変化を表示します。":
    "Select a daily point, candle or bar to see hourly changes.",
  "胴体は前日→当日最終、ヒゲは日中の最大・最小残量。青線は各日の最終残作業量を結びます。増加・減少の合計は内訳に表示。履歴が不明ならローソク足を描かず、最終残作業量が分かる場合は青線と点で表示します。未来日の実績は描きません。":
    "Bodies show opening to closing workload; wicks show the daily high/low. The blue line connects closes. Details show total increases and decreases. Unknown ranges have no candle; known closes remain visible. Future actuals are hidden.",
  "線と棒は同じ日付・工数目盛で表示。全員共通の目盛です。当日は集計時点、過去日は日末の残作業です。点や棒を選ぶと内訳を確認できます。未来日は実績を描かず、未入力・未取得日は線を途切れさせます。":
    "Lines and bars share dates and effort units. All members use one scale. Today ends at the snapshot time; earlier dates show day-end balances. Select a point or bar for details. Missing data breaks the line; future actuals are hidden.",
  "胴体：前日→最終 / ヒゲ：日中最大・最小 / 青線：最終残作業量 / 理想線。＋／−合計は内訳に表示。":
    "Body: opening → closing / Wick: high-low / Blue: close / Ideal. Details show total increases and decreases.",
  "実線：残作業 / 理想線 / 棒：0からの増加・減少（追加・移管等は淡色・点線）。同じ工数目盛で表示。":
    "Solid: remaining / Ideal / Bars: daily changes from zero. Light/dotted bars show scope changes. One effort scale.",
  "未来日のため実績はありません。": "No actual data for future dates.",
  "この日の日中履歴を取得できていません。":
    "Intraday history is unavailable for this date.",
  "範囲が不明な時間帯はローソク足を描かず、最終残作業量が分かる場合だけ点と線を表示します。":
    "Unknown hourly ranges have no candle. A known closing balance is still shown as a point and line.",
  "この日の残作業量の更新はありません。":
    "No Remaining Work updates were recorded on this date.",
  ダッシュボード表示のデモ: "Dashboard demo",
  通常表示に戻る: "Back to full view",
  タイルサイズ: "Tile size",
  "小：480 × 360": "Small: 480 × 360",
  "中：640 × 480": "Medium: 640 × 480",
  "横長：960 × 480": "Wide: 960 × 480",
  "縦長：640 × 720": "Tall: 640 × 720",
  バーンダウン: "Burndown",
  当日サマリー表: "Daily summary table",
  "当日サマリー（時間）": "Daily summary (hours)",
  "簡略表示をタイル内で確認できます。サイズはデモ用の目安です。実際のAzure DevOps上の寸法は環境により異なります。":
    "Preview the compact widget at different sizes. These are approximate demo sizes; actual Azure DevOps tile dimensions vary.",
  "Sprint Team Pulse 簡略表示": "Sprint Team Pulse compact preview",
  "Sprint Team Pulse ダッシュボードウィジェット":
    "Sprint Team Pulse dashboard widget",
  "残作業の増減＝増加−減少 · 追加・担当変更は別計上 · 比率＝減少量÷Capacity×100":
    "Remaining Work change = increases − decreases · Scope changes are separate · Ratio = decrease / Capacity × 100",
  "残作業の増減の内訳：残作業更新による増加と減少。":
    "Remaining Work change breakdown: increases and decreases from work updates.",
  "追加・移管等による出入り。残作業の増減・キャパシティ比の計算には含めず、グラフの全増減に含めます。":
    "Scope changes, including additions/transfers. Excluded from Remaining Work change/Capacity ratios; included in total chart changes.",
  "設定形式が不正です。設定画面で保存し直してください。":
    "Invalid settings. Open configuration and save again.",
  "当日の稼働可能工数。チームの稼働日・休暇・活動別設定を反映。":
    "Daily Capacity from working days, days off and activity capacities.",
  "当日の残作業増減（増加 − 減少）。負数は残作業の減少。日末の残量ではありません。":
    "Daily net work updates (increases minus decreases). Negative means a reduction, not the closing balance.",
  "−残作業の増減 ÷ Capacity × 100。正数は減少、負数は増加。Capacityが0・不明なら計算しません。":
    "−Remaining Work change / Capacity × 100. Positive means reduction. Not calculated when Capacity is zero or unknown.",
  "当日のCompleted Work増分。訂正による負数も保持します。":
    "Daily change in Completed Work, including negative corrections.",
  "対象Taskなし。取得済み範囲での増減は0です。":
    "No Tasks in the retrieved scope; work change is zero.",
  当日の予定キャパシティ: "Planned daily Capacity",
  "集計時点より後の日付のため、実績は表示しません。":
    "Actual data is hidden after the snapshot date.",
  " / 未入力のため増減を確定できません。":
    " / Change is unknown because values are missing.",
  "残作業増減が不明のため計算できません。":
    "Cannot calculate a ratio with unknown work changes.",
  "Capacityが0または不明のため割合を計算できません。":
    "Cannot calculate a ratio with zero or unknown Capacity.",
  "Completed Workに未入力があり、増分を確定できません。":
    "Completed Work changes are unknown because values are missing.",
  "Completed Workの当日増分（訂正を含む）。":
    "Daily change in Completed Work, including corrections.",
  "残作業の増減＝残作業更新の差引（負数は減少）。下段に増加／減少を表示。追加・移管等は「出入」として別記し、残作業の増減・キャパシティ比には含めません。キャパシティ比＝−残作業の増減 ÷ Capacity × 100 · 完了作業の増減＝Completed Work増分。— は未来日・未入力・計算不可。":
    "Remaining Work change is net work updates (negative = decrease); the update breakdown shows increases and decreases. Scope changes are separate and excluded from Capacity ratios. Ratio = −Remaining Work change / Capacity × 100. Completed Work change = daily Completed Work delta. — means future, unknown or unavailable.",
  "残作業の減少は記録上の変化です。実作業時間や個人の生産性を示すものではありません。":
    "Remaining-Remaining Work decreases are recorded changes, not measured working hours or individual productivity.",
  "Azure DevOpsに接続しています…": "Connecting to Azure DevOps…",
  "読み込み中…": "Loading…",
  再読み込み: "Refresh",
  設定: "Settings",
  設定プレビュー: "Configuration preview",
  保存: "Save",
  保存しました: "Saved",
  キャンセル: "Cancel",
  データソース: "Data source",
  サンプルデータ: "Sample data",
  タイムゾーン: "Time zone",
  工数単位: "Effort unit",
  時間: "Hours",
  単位: "Units",
  選択してください: "Select…",
  現在のスプリント: "Current Sprint",
  現在のスプリントを自動選択: "Follow the current Sprint",
  "チームとスプリントを選択してください。": "Select a team and Sprint.",
  "設定を保存するとウィジェットに反映されます。":
    "Save to apply these settings to the widget.",
  "稼働日・休暇・キャパシティはAzure DevOpsのチーム設定を使用します。":
    "Working days, days off and Capacity come from Azure DevOps team settings.",
  "サンプルデータで表示を確認できます。":
    "Use sample data to preview the display.",
  "実データはホスト上でのみ取得できます。":
    "Live data is available only inside Azure DevOps.",
  "工数とキャパシティの単位をそろえてください。":
    "Use the same units for work and Capacity.",
  "チームまたはスプリントが見つかりません。":
    "The selected team or Sprint is unavailable.",
  "残作業（Remaining Work）: {value} {unit}": "Remaining Work: {value} {unit}",
  "理想残作業（Remaining Work）: {value} {unit}":
    "Ideal Remaining Work: {value} {unit}",
  "前日残作業（Remaining Work）: {value} {unit}":
    "Opening balance: {value} {unit}",
  "日中最大: {high} / 日中最小: {low} {unit}":
    "Intraday high: {high} / low: {low} {unit}",
  "全増減: {pair}（差引 {net}）{unit}":
    "Total change: {pair} (net {net}) {unit}",
  "内訳・残作業更新: {pair}": "Work updates: {pair}",
  "内訳・追加／移管等: {pair}": "Scope changes: {pair}",
  "理想線なし：{reason}": "No ideal line: {reason}",
  "理想 {value}": "Ideal {value}",
  "棒＝残作業の減少量／Capacity、日付下＝キャパシティとの差（{unit}）。":
    "Bars: Remaining Work decrease/Capacity; below dates: daily difference ({unit}).",
  残りキャパシティ: "Remaining Capacity",
  最終残作業量: "Closing Remaining Work",
  "理想線（{percent}%）": "Load guideline ({percent}%)",
  残作業の増加: "Remaining Work increase",
  残作業の減少: "Remaining Work decrease",
  "追加・移管等": "Scope changes",
  非稼働日: "Days off",
  "{day}：非稼働日": "{day}: day off",
  "日別実績（{unit}）": "Daily values ({unit})",
  "{name}の日別実績": "{name}: daily values",
  残作業の減少量: "Remaining Work decrease",
  キャパシティ比: "Capacity ratio",
  完了作業の増減: "Completed Work change",
  "Remaining Work更新の減少分から増加分を引いた値。増えた日はマイナスです。追加・担当移管等は含めません。":
    "Decreases minus increases from Remaining Work updates. Negative means an increase. Creation and transfers are excluded.",
  "残作業の減少量 ÷ 当日のキャパシティ × 100。Capacityが0・不明なら計算しません。":
    "Remaining Work decrease / daily Capacity × 100. Undefined for zero or unknown Capacity.",
  "当日のキャパシティ：{value} {unit}。残作業の減少量 ÷ キャパシティ × 100。":
    "Daily Capacity: {value} {unit}. Remaining Work decrease / Capacity × 100.",
  到達: "Met",
  不足: "Shortfall",
  対象外: "Not applicable",
  未集計: "Not yet reported",
  途中: "In progress",
  "下段：日別判定（100%）": "Below: daily assessment (100%)",
  "緑：到達 · 橙：不足 · 青：途中。棒＝残作業の減少量／Capacity、日付下＝キャパシティとの差（{unit}）。":
    "Green: met · Orange: shortfall · Blue: in progress. Bars: Remaining Work decrease/Capacity; below dates: daily difference ({unit}).",
  日別の残作業減少量とキャパシティ:
    "Daily Remaining Work decrease and Capacity",
  "100%＝当日のキャパシティ。日別判定・繰越なし。当日は途中表示。":
    "100% = that day's Capacity. Each day stands alone; today is in progress.",
  "{name}の日別キャパシティ判定": "{name}: daily Capacity assessment",
  "残作業の減少量 {value} / Capacity {capacity} {unit}":
    "Remaining Work decrease {value} / Capacity {capacity} {unit}",
  "キャパシティ比 {value}": "Capacity ratio {value}",
  "キャパシティとの差 {value} {unit}": "Daily difference {value} {unit}",
  今日: "Today",
  前日末: "Previous day",
  終了時点: "Sprint end",
  開始前: "Not started",
  判定不可: "Unavailable",
  "Completed Workの履歴が不完全なため、表示時点を判定できません。":
    "The reporting basis cannot be determined because Completed Work history is incomplete.",
  "当日のCompleted Workの増加があれば今日、なければ前日末の残作業とキャパシティを表示します。":
    "A Completed Work increase today switches this member to today's Remaining Work and end-of-day Capacity. Otherwise, both values are from the previous day.",
  "基準：{day}の残作業と日末の残りキャパシティ {value} {unit}。残作業 ÷ 残りキャパシティ × 100。100%で同量です。":
    "Reference: Remaining Work on {day} and end-of-day remaining Capacity, {value} {unit}. Remaining Work / remaining Capacity × 100. 100% means equal amounts.",
  "理想線（キャパシティ比）": "Ideal line (% of Capacity)",
  "キャパシティ比を計算できる基準値がありません。":
    "No reference is available to calculate the Capacity ratio.",
  "残りキャパシティが0のため、比率を計算できません。":
    "Remaining Capacity is zero, so the ratio is undefined.",
  "残りキャパシティに対する残作業：{value}":
    "Remaining Work relative to remaining Capacity: {value}",
  "{name}のグラフを拡大": "Expand {name}'s chart",
  "{name}のバーンダウン詳細": "{name}'s burndown details",
  "{name}の残作業と日別増減を重ねたグラフ（{unit}）":
    "{name}'s Remaining Work and daily changes ({unit})",
  "{name} {day}の時間別変化": "{name}: hourly changes on {day}",
  "{day}の時間別残作業、1時間足、{unit}":
    "Hourly Remaining Work on {day} ({unit})",
  "{zone} · 1時間足：胴体は開始→最終、ヒゲは時間内の最大・最小。橙は残量増加、青緑は減少、青線は時間帯ごとの最終残作業量です。":
    "{zone} · Hourly candles: bodies show opening to closing; wicks show high/low. Orange = increase, teal = decrease, blue = hourly close.",
  "{range}{partial} · 開始 {open} / 最大 {high} / 最小 {low} / 最終 {close} {unit}":
    "{range}{partial} · Open {open} / high {high} / low {low} / close {close} {unit}",
  "（{time}時点）": " (as of {time})",
  "更新 {pair}": "Updates {pair}",
  "出入 {pair}": "Scope {pair}",
  "共通目盛 {min}–{max} {unit}": "Shared scale {min}–{max} {unit}",
  "{name} · {count}名 · {range} · {date} 時点":
    "{name} · {count} members · {range} · as of {date}",
  "サンプルデータ · {date}時点": "Sample data · as of {date}",
  "日別進捗（{unit} / {zone}）": "Daily progress ({unit} / {zone})",
  "残作業バーンダウン（{unit} / {zone}）":
    "Remaining Work burndown ({unit} / {zone})",
  "当日サマリー（{unit}）": "Daily summary ({unit})",
  "増加: {added} / 減少: {reduced} / {when}残量: {remaining}":
    "Increases: {added} / decreases: {reduced} / {when} balance: {remaining}",
  "（未入力{count}件を除く）": " ({count} missing values excluded)",
  "読み込めませんでした。{message}": "Unable to load. {message}",
  "閲覧可能な未削除Work Itemの履歴を表示しています。":
    "History covers currently readable, non-deleted work items.",
};

let preference: LanguagePreference = "auto";
let culture = typeof navigator === "undefined" ? "en" : navigator.language;
export const validLanguage = (value: unknown): LanguagePreference =>
  value === "ja" || value === "en" ? value : "auto";
export function resolveLanguage(
  value: LanguagePreference,
  hostCulture: string,
): Language {
  return value === "auto"
    ? /^ja(?:-|$)/i.test(hostCulture)
      ? "ja"
      : "en"
    : value;
}
export function language(): Language {
  return resolveLanguage(preference, culture);
}
export function locale(): string {
  return language() === "ja" ? "ja-JP" : "en-US";
}
export function setLanguage(value: LanguagePreference, hostCulture?: string) {
  preference = value;
  if (hostCulture) culture = hostCulture;
  if (typeof document !== "undefined")
    document.documentElement.lang = language();
}
export function t(
  source: string,
  params: Record<string, string | number> = {},
): string {
  const text = language() === "en" ? (english[source] ?? source) : source;
  return text.replace(/\{(\w+)\}/g, (match, key: string) =>
    String(params[key] ?? match),
  );
}
export function savedLanguage(): LanguagePreference {
  try {
    return validLanguage(
      localStorage.getItem("azdo-sprint-team-pulse.language"),
    );
  } catch {
    return "auto";
  }
}
export function saveLanguage(value: LanguagePreference) {
  try {
    localStorage.setItem("azdo-sprint-team-pulse.language", value);
  } catch {
    /* Storage may be blocked in host iframes. */
  }
}
