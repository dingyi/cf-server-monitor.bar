import { t } from "../../host/bridge.js";
import { h, Icon, T } from "../kit.js";
import { cardClass } from "../theme.js";
import { alertsContent } from "./alerts.js";
import { detailContent } from "./detail.js";
import { fleetListPane } from "./fleet.js";
import { topHeader } from "./header.js";

export const FLYOUT_WIDTH = 460;
export const FLYOUT_HEIGHT = 580;

function panelShell(state, shortcuts, allowWide, ...children) {
  const wide = allowWide && state.isWide;
  return h(
    "Column",
    {
      preferredWidth: wide ? Math.min(1080, state.viewportWidth) : FLYOUT_WIDTH,
      preferredHeight: wide
        ? Math.max(560, state.viewportHeight || 620)
        : FLYOUT_HEIGHT,
      safeArea: true,
      tw: "size-full min-w-0 min-h-0 text-text bg-background",
      shortcuts,
    },
    ...children,
  );
}

function setupOrErrorCard(state, actions, failed) {
  const { lang } = state;
  return h(
    "Column",
    { tw: "flex-1 min-h-0 items-center justify-center px-6 pb-6" },
    h(
      "Column",
      {
        tw: `${cardClass("p-5 gap-2.5 items-center w-full")} ${
          failed ? "border-[#ef444444]" : ""
        }`,
      },
      h(
        "Box",
        { width: 36, height: 36, radius: 10, background: "surfaceHover", center: true },
        Icon(failed ? "alert" : "server", 18, "text"),
      ),
      T(
        failed
          ? t(lang, "连接失败", "Couldn't connect")
          : t(lang, "连接 CF-Server-Monitor", "Connect CF-Server-Monitor"),
        { tw: "text-[14px] font-semibold text-center" },
      ),
      T(
        failed
          ? [state.errorMessage, state.errorDetail].filter(Boolean).join("\n")
          : t(
              lang,
              "在设置中填写 Worker 地址。私有站点、隐藏服务器和 7 天历史还需要 App 访问口令。",
              "Enter your Worker URL in settings. Private sites, hidden servers, and 7-day history also need an App Password.",
            ),
        { tw: "text-[11.5px] text-textMuted text-center leading-snug" },
      ),
      failed
        ? h("Button", {
            text: t(lang, "重试", "Retry"),
            onClick: actions.onRefresh,
            tw: "mt-1",
          })
        : null,
    ),
  );
}

export function renderPanel(state, actions) {
  const { screen, lang, isWide, selectedSystem } = state;
  const shortcuts = {
    "CmdOrCtrl+R": actions.onRefresh,
    Escape: () => {
      if (screen.kind === "detail") actions.onCloseDetail();
      else if (screen.kind === "alerts") actions.onSetView("systems");
      else if (state.searchQuery) actions.onSetSearch("");
    },
  };

  switch (screen.kind) {
    case "setup":
    case "error":
      return panelShell(
        state,
        { "CmdOrCtrl+R": actions.onRefresh },
        false,
        topHeader(state, actions),
        setupOrErrorCard(state, actions, screen.kind === "error"),
      );

    case "detail":
      return panelShell(
        state,
        shortcuts,
        false,
        ...detailContent(screen.system, state, actions, true),
      );

    case "alerts":
      return panelShell(state, shortcuts, true, ...alertsContent(state, actions));

    case "fleet": {
      const alertCount = state.attentionItems.length;
      const listPane = fleetListPane(state, actions);
      return panelShell(
        state,
        shortcuts,
        true,
        topHeader(state, actions, { show: alertCount > 0, count: alertCount }),
        isWide
          ? h(
              "Row",
              { tw: "flex-1 min-h-0 w-full" },
              listPane,
              h("Box", { width: 1, fillHeight: true, tw: "bg-border shrink-0" }),
              selectedSystem
                ? h(
                    "Column",
                    { tw: "flex-1 min-w-0 min-h-0 size-full" },
                    ...detailContent(selectedSystem, state, actions, false),
                  )
                : h(
                    "Column",
                    { tw: "flex-1 items-center justify-center p-6" },
                    T(t(lang, "选择主机查看详情", "Select a server to view details"), {
                      tw: "text-[12px] text-textMuted",
                    }),
                  ),
            )
          : listPane,
      );
    }
    default:
      return panelShell(state, shortcuts, false, topHeader(state, actions));
  }
}