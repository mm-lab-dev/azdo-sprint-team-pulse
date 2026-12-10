import * as SDK from "azure-devops-extension-sdk";
import {
  CommonServiceIds,
  type ILocationService,
  type IProjectPageService,
} from "azure-devops-extension-api/Common";
import { WorkItemTrackingRestClient } from "azure-devops-extension-api/WorkItemTracking";
import {
  WidgetStatusHelper,
  WidgetConfigurationSave,
  ConfigurationEvent,
  type IConfigurableWidget,
  type IWidgetConfiguration,
  type WidgetSettings,
} from "azure-devops-extension-api/Dashboard";
import { setLanguage, t } from "../i18n";
import { AzureRepository } from "../data/azure-repository";
import { ReadOnlyHttp } from "../data/http";
import {
  defaults,
  parseSettings,
  validSettings,
  type Settings,
} from "./settings";
import { ConfigurationPanel, resolveSprint } from "./configuration";
import { renderWidget } from "./widget";
import { renderLazyWidget } from "./lazy-widget";
import type { WidgetSession } from "../data/repository";
import type { PreferenceScope } from "../features/hub-preferences";
import { hostTimeZone } from "../features/host-settings";
import { applyHostTheme, watchHostTheme } from "../features/host-theme";

export let preferenceScope: PreferenceScope;
export let automaticTimeZone: string;

export async function initializeHost() {
  watchHostTheme();
  await SDK.init({ loaded: false, applyTheme: true });
  await SDK.ready();
  applyHostTheme();
  setLanguage("auto", SDK.getPageContext()?.globalization?.culture);
  automaticTimeZone = hostTimeZone(
    SDK.getPageContext()?.globalization?.timeZoneId,
  );
  const page = await SDK.getService<IProjectPageService>(
    CommonServiceIds.ProjectPageService,
  );
  const project = await page.getProject();
  if (!project) throw new Error("Project context required");
  preferenceScope = {
    hostId: SDK.getHost().id,
    projectId: project.id,
    userId: SDK.getUser().id,
  };
  const location = await SDK.getService<ILocationService>(
    CommonServiceIds.LocationService,
  );
  const base = await location.getResourceAreaLocation(
    WorkItemTrackingRestClient.RESOURCE_AREA_ID,
  );
  return new AzureRepository(
    new ReadOnlyHttp(base, () => SDK.getAccessToken()),
    project,
  );
}
export async function connect(configuration: boolean, root: HTMLElement) {
  const live = await initializeHost();
  let panel: ConfigurationPanel | undefined;
  let resize: ResizeObserver | undefined;
  let request = 0;
  let session: WidgetSession | undefined;
  let activeLoad:
    { key: string; promise: ReturnType<typeof performLoad> } | undefined;
  const widgetLoad = (widget: WidgetSettings) => {
    const key = widget.customSettings?.data ?? "";
    if (activeLoad?.key === key) return activeLoad.promise;
    const promise = performLoad(widget);
    const active = { key, promise };
    activeLoad = active;
    void promise.finally(() => {
      if (activeLoad === active) activeLoad = undefined;
    });
    return promise;
  };
  const performLoad = async (widget: WidgetSettings) => {
    const generation = ++request;
    session?.dispose();
    session = undefined;
    try {
      const saved = parseSettings(widget.customSettings?.data ?? "");
      const settings = {
        ...saved,
        source: "azure" as const,
        timeZone: automaticTimeZone,
      };
      setLanguage(settings.language);
      if (saved.source === "demo" || !validSettings(settings)) {
        root.textContent = t("チームとスプリントを選択してください。");
        return WidgetStatusHelper.Unconfigured();
      }
      root.textContent = t("読み込み中…");
      const resolved = await resolveSprint(live, settings);
      if (generation !== request) return WidgetStatusHelper.Success();
      if (resolved.display === "chart") {
        const opened = await live.openWidget(resolved);
        if (generation !== request) {
          opened.dispose();
          return WidgetStatusHelper.Success();
        }
        session = opened;
        root.replaceChildren(
          renderLazyWidget(resolved, opened, () => widgetLoad(widget)),
        );
        return WidgetStatusHelper.Success();
      }
      const data = await live.load(resolved);
      if (generation === request)
        root.replaceChildren(
          renderWidget(resolved, data, () => widgetLoad(widget)),
        );
      return WidgetStatusHelper.Success();
    } catch (error) {
      const message = t("読み込めませんでした。{message}", {
        message: error instanceof Error ? error.message : String(error),
      });
      if (generation === request) root.textContent = message;
      return WidgetStatusHelper.Failure(message);
    }
  };
  const implementation: IWidgetConfiguration | IConfigurableWidget =
    configuration
      ? {
          load: async (widget, context) => {
            let settings: Settings;
            try {
              settings = parseSettings(widget.customSettings?.data ?? "");
            } catch {
              settings = { ...defaults };
            }
            if (settings.source === "demo")
              settings = {
                ...settings,
                source: "azure",
                teamId: "",
                iterationId: "",
                memberId: "all",
              };
            settings = { ...settings, timeZone: automaticTimeZone };
            setLanguage(settings.language);
            panel = new ConfigurationPanel(settings, live, (next, valid) => {
              if (valid)
                void context
                  .notify(
                    ConfigurationEvent.ConfigurationChange,
                    ConfigurationEvent.Args({ data: JSON.stringify(next) }),
                  )
                  .catch(() => {});
            });
            root.replaceChildren(panel.element);
            resize?.disconnect();
            resize = new ResizeObserver(() =>
              SDK.resize(undefined, document.documentElement.scrollHeight),
            );
            resize.observe(root);
            return WidgetStatusHelper.Success();
          },
          onSave: () =>
            panel?.valid
              ? WidgetConfigurationSave.Valid({
                  data: JSON.stringify(panel.settings),
                  version: { major: 1, minor: 0, patch: 0 },
                })
              : WidgetConfigurationSave.Invalid(),
        }
      : {
          preload: () => WidgetStatusHelper.Success(),
          load: widgetLoad,
          reload: widgetLoad,
        };
  const id = SDK.getContributionId();
  SDK.register(id, implementation);
  const shortId = id.split(".").at(-1)!;
  if (shortId !== id) SDK.register(shortId, implementation);
  await SDK.notifyLoadSucceeded();
}
