import { clamp } from "../cfsm/format.js";
import { ICON_NAMES, ICONS } from "./icons.js";
import { h, T } from "./kit.js";

export const PAL = {
  blue: "#3b82f6",
  emerald: "#10b981",
  cyan: "#06b6d4",
  orange: "#f97316",
  purple: "#a855f7",
  rose: "#f43f5e",
  green: "#22c55e",
  yellow: "#eab308",
  red: "#ef4444",
  muted: "#8999af",
};

export function cardClass(extra = "") {
  return `rounded-xl bg-surface border border-border ${extra}`.trim();
}

export function metricHex(value, normalHex = PAL.green) {
  if (value >= 90) return PAL.red;
  if (value >= 65) return PAL.yellow;
  return normalHex;
}

export function metricTextClass(value, active = true) {
  if (!active) return "text-textMuted";
  if (value >= 90) return "text-[#ef4444]";
  if (value >= 65) return "text-[#eab308]";
  return "text-text";
}

export function toneColorHex(tone) {
  if (tone === "danger") return PAL.red;
  if (tone === "warning") return PAL.yellow;
  if (tone === "success") return PAL.green;
  if (tone === "accent") return PAL.blue;
  return PAL.muted;
}

export function statusDot(hex, size = 7) {
  return h("Box", {
    width: size,
    height: size,
    radius: size / 2,
    background: hex,
    tw: "shrink-0",
  });
}

export function hairline() {
  return h("Box", { tw: "w-full h-px bg-border shrink-0" });
}

export function slimBar(value, colorHex, height = 4) {
  const clamped = clamp(Number.isFinite(value) ? value : 0, 0, 100);
  return h(
    "Box",
    { height, fillWidth: true, radius: height / 2, background: "border" },
    clamped > 0
      ? h("Box", {
          absolute: true,
          top: 0,
          left: 0,
          height,
          radius: height / 2,
          widthPercent: Math.max(2, clamped),
          background: colorHex,
        })
      : null,
  );
}

export function ghostIconButton(
  name,
  onClick,
  { key, tooltip, disabled = false, active = false, spinning = false, size = 26, iconSize = 14, color } = {},
) {
  return h(
    "ButtonBase",
    {
      ...(key ? { key } : {}),
      width: size,
      height: size,
      center: true,
      label: tooltip,
      tooltip,
      disabled,
      tw: `rounded-lg shrink-0 ${active ? "bg-surfacePressed" : ""} ${
        disabled
          ? "opacity-35"
          : "cursor-pointer hover:bg-surfaceHover active:bg-surfacePressed"
      }`,
      ...(disabled ? {} : { onClick }),
    },
    h("Icon", {
      ...(ICONS[name] ? { svg: ICONS[name] } : { name: ICON_NAMES[name] ?? name }),
      width: iconSize,
      height: iconSize,
      textColor: color ?? (active ? "text" : "textMuted"),
      ...(spinning
        ? {
            keyframes: {
              duration: 900,
              repeat: -1,
              ease: "linear",
              frames: [
                { at: 0, rotate: 0 },
                { at: 1, rotate: 360 },
              ],
            },
          }
        : {}),
    }),
  );
}

export function pill(text, hex, extra = "") {
  return T(text, {
    tw: `text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 text-[${hex}] bg-[${hex}1c] ${extra}`.trim(),
  });
}

export function kpiTile({
  key,
  label,
  value,
  valueHex,
  tintHex,
  sparkPoints,
  tooltip,
}) {
  return h(
    "Column",
    {
      key,
      tw: "grow basis-0 min-w-0 rounded-xl bg-surface border border-border px-2.5 py-2 gap-0.5",
      ...(tooltip ? { tooltip } : {}),
    },
    T(label, { tw: "text-[10px] font-medium text-textMuted truncate" }),
    T(value, {
      tw: `text-[15px] font-bold tabular-nums leading-tight truncate ${
        valueHex ? `text-[${valueHex}]` : "text-text"
      }`,
    }),
    sparkPoints && sparkPoints.length > 1
      ? h("Chart", {
          type: "area",
          height: 16,
          tw: "w-full h-[16px]",
          curve: "monotone",
          axes: false,
          grid: false,
          legend: false,
          hover: false,
          appear: false,
          strokeWidth: 1.5,
          series: [{ name: key, color: tintHex, fill: 0.2, points: sparkPoints }],
        })
      : null,
  );
}

export function sectionHeading(title, trailing) {
  return h(
    "Row",
    { tw: "items-center gap-2 w-full px-0.5 pt-1" },
    T(title, { tw: "text-[11px] font-semibold text-textMuted grow truncate" }),
    trailing ?? null,
  );
}