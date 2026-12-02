import { t } from "../../host/bridge.js";
import { h, T } from "../kit.js";
import {
  cardClass,
  ghostIconButton,
  hairline,
  PAL,
  sectionHeading,
  statusDot,
} from "../theme.js";

function attentionSection(items, actions, lang) {
  if (!items.length) return [];
  return [
    sectionHeading(t(lang, `当前异常 · ${items.length}`, `Active · ${items.length}`)),
    h(
      "Column",
      { tw: `${cardClass("overflow-hidden")} w-full` },
      ...items.flatMap((item, index) => {
        const hex = item.severity === "critical" ? PAL.red : PAL.yellow;
        return [
          index > 0 ? hairline() : null,
          h(
            "ButtonBase",
            {
              key: `attn-${item.id}`,
              label: item.title,
              onClick: () => {
                actions.onSetView("systems");
                actions.onOpenDetail(item.systemId);
              },
              tw: "flex-row items-center gap-2 px-3 py-2 w-full min-w-0 cursor-pointer hover:bg-surfaceHover",
            },
            statusDot(hex, 6),
            T(item.title, { tw: "text-[12px] font-medium flex-1 min-w-0 truncate" }),
            T(item.detail, {
              tw: `text-[11px] font-medium tabular-nums shrink-0 text-[${hex}]`,
            }),
          ),
        ];
      }),
    ),
  ];
}

export function alertsContent(state, actions) {
  const { lang, attentionItems } = state;
  const empty = attentionItems.length === 0;

  return [
    h(
      "Row",
      { tw: "items-center gap-2 w-full px-3.5 pt-3 pb-2 shrink-0" },
      ghostIconButton("back", () => actions.onSetView("systems"), {
        key: "alerts-back",
        tooltip: t(lang, "返回", "Back"),
      }),
      T(t(lang, "告警", "Alerts"), {
        tw: "text-[14px] font-semibold truncate flex-1 min-w-0",
      }),
      ghostIconButton("refresh", actions.onRefresh, {
        key: "alerts-refresh",
        tooltip: t(lang, "刷新", "Refresh"),
        disabled: state.refreshing,
        spinning: state.refreshing,
      }),
      state.serverUrl
        ? ghostIconButton("external", () => actions.onOpenWeb(), {
            key: "alerts-open",
            tooltip: t(lang, "打开监控面板", "Open dashboard"),
          })
        : null,
    ),
    h(
      "Scroll",
      { tw: "flex-1 min-h-0" },
      h(
        "Column",
        { tw: "px-3.5 pb-3.5 gap-2.5" },
        empty
          ? h(
              "Row",
              { tw: `${cardClass("px-3 py-2.5")} items-center gap-2 w-full` },
              statusDot(PAL.green, 7),
              T(t(lang, "所有主机运行平稳", "All servers healthy"), {
                tw: "text-[11.5px] text-textMuted",
              }),
            )
          : attentionSection(attentionItems, actions, lang),
      ),
    ),
  ];
}