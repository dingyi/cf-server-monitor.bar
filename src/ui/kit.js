import { h as vueH } from "vue";
import { ago as formatAgo, clock as formatClock } from "../cfsm/format.js";
import { ICON_NAMES, ICONS } from "./icons.js";

export function h(type, props, ...children) {
  const flat = children
    .flat()
    .filter(
      (child) => child !== null && child !== undefined && child !== false && child !== true,
    );
  return vueH(type, props ?? null, flat.length ? flat : undefined);
}

export function T(text, props = {}) {
  return h("Text", { text: String(text), ...props });
}

export function Icon(name, size = 14, color) {
  const svg = ICONS[name];
  return h("Icon", {
    ...(svg ? { svg } : { name: ICON_NAMES[name] ?? name }),
    width: size,
    height: size,
    ...(color ? { textColor: color } : {}),
  });
}

export function clock(ts) {
  return formatClock(ts);
}

export function ago(ts, lang) {
  return formatAgo(ts, lang);
}

export function splitSeries(points) {
  const runs = [];
  let current = [];
  for (const point of points) {
    if (point.y !== null && Number.isFinite(point.y)) {
      current.push(point);
    } else if (current.length) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length) runs.push(current);
  return runs;
}