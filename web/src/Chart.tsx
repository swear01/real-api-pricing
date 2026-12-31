import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import dmSansUrl from "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2?url";
import type { Group, Row, State, SiteData } from "./types";
import { BrandMarks, providerLogoUrl } from "./ProviderLogo";
import { wheelRange } from "./wheelZoom";
import {
  groups,
  pareto,
  displayPlan,
  accessLine,
  color,
  colorAlpha,
  price,
  priceName,
  priceUnit,
  unitSuffix,
  scoreText,
  unmeteredNote,
  scoreTag,
  isEstimateGroup,
  variantLabel,
  type Lock,
  searchCandidates,
  searchHits,
  metricLabel,
  modelNames,
} from "./domain";
import {
  type AnchorPoint,
  type ArenaPlacement,
  DOT_RADIUS,
  FRONTIER_RADIUS,
  LABEL_FONT,
  LABEL_FORCE_CAP,
  LOGO_SIZE,
  LONE_SIZE,
  badgeGroups,
  cardGroups,
  clearLabelSizeCache,
  fitLabel,
  leaderSegment,
  orderLabelGroups,
  placeTextLabels,
  placementRect,
  textLabelGroups,
} from "./chartLabels";
import {
  type Box,
  type View,
  boxToView,
  badgeLayout,
  frontierPixels,
  hitTest,
  homeView,
  inBox,
  loneGroups,
  makeBox,
  panBy,
  priceTicks,
  scoreTicks,
  toPixel,
  xPixel,
  zeroFence,
  zoomAt,
} from "./chartScene";
import { chartColors, dotColors, readableInk, type ChartColors } from "./palette";
import ChartSearch from "./ChartSearch";

export interface ChartHandle {
  download: (format: "png" | "svg") => Promise<void>;
}
const FONT = LABEL_FONT;

interface SceneProps {
  width: number;
  height: number;
  box: Box;
  view: View;
  colors: ChartColors;
  dark: boolean;
  gs: Group[];
  front: Group[];
  frontKeys: Set<string>;
  badges: Group[];
  layout: ReturnType<typeof badgeLayout>;
  placements: ArenaPlacement[];
  hits: Set<string>;
  highlight: string | null;
  hoverKey: string | null;
  showFrontier: boolean;
  zeroX: number | null;
  xTitle: string;
  yTitle: string;
  cheaper: string;
  unmetered: string;
  lang: string;
  mobile: boolean;
  clipId: string;
  zoomRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  header?: { title: string; subtitle: string } | null;
  keyRows?: { n: number; text: string; color: string }[];
  fontCss?: string;
  ariaLabel?: string;
}

/** The plans of one dot, from all names down to the first one shortened; the rest are counted. */
function planNames(g: Group, lang: string): string[] {
  const names = [...new Set(g.rows.map((r) => displayPlan(r.point.plan, lang)))];
  const rest = (shown: number) => (names.length > shown ? ` +${names.length - shown}` : "");
  const listed = names.map((_, i) => names.length - i).map((n) => names.slice(0, n).join(" / ") + rest(n));
  const cut = [...names[0]].map((_, i, all) => all.slice(0, all.length - 1 - i).join("").trimEnd() + "…" + rest(1));
  return [...listed, ...cut];
}

/**
 * The whole chart as one SVG tree with explicit colours. The page renders it
 * live; the exporter renders the very same component off-screen, so a
 * downloaded PNG/SVG matches what is on screen.
 */
function ChartScene(p: SceneProps) {
  const { box, view, colors: c } = p;
  const font = p.mobile ? 10 : 11;
  // Legend hover isolates a channel; an active search softly recedes the rest.
  const fade = (g: Group) =>
    p.highlight !== null
      ? g.rows[0].point.channel === p.highlight
        ? 1
        : 0.3
      : p.hits.size > 0 && !p.hits.has(g.key)
        ? 0.5
        : 1;
  const { badges, hidden } = p.layout;
  const lone = loneGroups(p.gs, p.front, p.hits, view, box, badges);
  const badgeKeys = new Set([...badges, ...lone].map((g) => g.key));
  // Non-overlapping fallback dots render below the logos.
  const tied = p.badges.filter((g) => !badgeKeys.has(g.key) && !hidden.has(g.key));
  const fence = p.zeroX !== null ? zeroFence(p.zeroX) : null;
  const xTicks = priceTicks(
    view,
    box,
    p.mobile ? 54 : 64,
    fence !== null ? Math.log10(fence) : -Infinity,
  );
  const yTicks = scoreTicks(view, box, p.lang);
  const line = p.showFrontier && p.front.length
    ? frontierPixels(p.front, view, box)
        .map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
        .join("")
    : "";
  const hovered = p.hoverKey ? p.gs.find((g) => g.key === p.hoverKey) : null;
  const zeroPx = p.zeroX !== null ? xPixel(view, box, p.zeroX) : null;
  const tiedKeys = new Set(tied.map((g) => g.key));
  const dots = p.gs.filter((g) => !badgeKeys.has(g.key) && !hidden.has(g.key));
  // Paint hits last, including hollow estimates next to a frontier fallback.
  if (p.hits.size) dots.sort((a, b) => Number(p.hits.has(a.key)) - Number(p.hits.has(b.key)));
  // Faded points first so emphasised ones stay on top.
  dots.sort((a, b) => fade(a) - fade(b));
  const titleY = box.bottom + 46;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={p.width}
      height={p.height}
      viewBox={`0 0 ${p.width} ${p.height}`}
      fontFamily={FONT}
      role="img"
      aria-label={p.ariaLabel}
      style={{ display: "block" }}
    >
      {p.fontCss && <style>{p.fontCss}</style>}
      <defs>
        <clipPath id={p.clipId}>
          <rect x={box.left} y={box.top} width={box.width} height={box.height} />
        </clipPath>
      </defs>
      {p.header && (
        <>
          <rect width={p.width} height={p.height} fill={c.surface} />
          <text x={box.left} y={34} fontSize={20} fontWeight={600} fill={c.ink} letterSpacing={-0.3}>
            {p.header.title}
          </text>
          <text x={box.left} y={56} fontSize={12} fill={c.text}>
            {p.header.subtitle}
          </text>
        </>
      )}
      <g>
        {/* grid */}
        {yTicks.map((t, i) => (
          <line key={`gy${i}`} x1={box.left} x2={box.right} y1={t.pos} y2={t.pos} stroke={c.grid} />
        ))}
        {xTicks.map((t) => (
          <line
            key={`gx${t.label}`}
            x1={t.pos}
            x2={t.pos}
            y1={box.top}
            y2={box.bottom}
            stroke={t.major ? c.gridMajor : c.grid}
          />
        ))}
        <line x1={box.left} x2={box.right} y1={box.bottom} y2={box.bottom} stroke={c.axis} />
        {fence !== null && inBox(box, xPixel(view, box, fence), box.top) && (
          <line
            x1={xPixel(view, box, fence)}
            x2={xPixel(view, box, fence)}
            y1={box.top}
            y2={box.bottom}
            stroke={c.fence}
            strokeDasharray="2 4"
          />
        )}
        {/* tick labels */}
        <g fontSize={p.mobile ? 10.5 : 11.5} fill={c.text} style={{ fontVariantNumeric: "tabular-nums" }}>
          {yTicks.map((t, i) =>
            t.pos >= box.top - 1 && t.pos <= box.bottom + 1 ? (
              <text key={`ty${i}`} x={box.left - 10} y={t.pos} textAnchor="end" dominantBaseline="central">
                {t.label}
              </text>
            ) : null,
          )}
          {xTicks.map((t) => (
            <text
              key={`tx${t.label}`}
              x={t.pos}
              y={box.bottom + 18}
              textAnchor="middle"
              fill={t.major ? c.ink : c.text}
            >
              {t.label}
            </text>
          ))}
          {zeroPx !== null && zeroPx >= box.left && zeroPx <= box.right && (
            <text x={zeroPx} y={box.bottom + 18} textAnchor="middle" fill={c.ink} fontWeight={600}>
              ≈$0
              <tspan x={zeroPx} dy="1.25em" fontSize={p.mobile ? 9.5 : 10} fontWeight={400} fill={c.text}>
                {p.unmetered}
              </tspan>
            </text>
          )}
        </g>
        {/* axis titles */}
        <text x={box.left + box.width / 2} y={titleY} textAnchor="middle" fontSize={12} fill={c.text}>
          {p.xTitle}
          <tspan dx={14} fontWeight={600} fill={c.ink}>
            {p.cheaper}
          </tspan>
        </text>
        <text
          transform={`translate(${p.mobile ? 12 : 16} ${box.top + box.height / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize={12}
          fill={c.text}
        >
          {p.yTitle}
        </text>
        {/* data */}
        <g clipPath={`url(#${p.clipId})`}>
          {line && <path d={line} fill="none" stroke={c.frontier} strokeWidth={1.7} strokeLinejoin="round" />}
          {dots.map((g) => {
            const { x, y } = toPixel(view, box, g.plotPrice, g.score);
            const col = dotColors(color(g.rows[0].point), p.dark);
            if (tiedKeys.has(g.key)) {
              return <circle key={g.key} cx={x} cy={y} r={4.4} fill={col.fill} opacity={fade(g)} stroke={c.surface} strokeWidth={1.5} />;
            }
            const f = fade(g);
            // Non-frontier dots are context: soft fill, a same-hue outline so
            // pale channels stay legible. An isolated channel returns to full strength.
            const isolated = p.highlight !== null && f === 1;
            const hollow = isEstimateGroup(g);
            return (
              <circle
                key={g.rows[0].key}
                cx={x.toFixed(1)}
                cy={y.toFixed(1)}
                r={hollow && p.hits.has(g.key) ? 5.5 : isolated ? 4.4 : 3.8}
                fill={hollow ? c.surface : col.fill}
                fillOpacity={isolated ? 0.9 : 0.85 * f}
                stroke={hollow ? col.fill : col.stroke}
                strokeOpacity={isolated ? 1 : 0.9 * f}
                strokeWidth={hollow ? 1.6 : 0.9}
              />
            );
          })}
          {hovered && !badgeKeys.has(hovered.key) && (() => {
            const { x, y } = toPixel(view, box, hovered.plotPrice, hovered.score);
            const col = dotColors(color(hovered.rows[0].point), p.dark);
            return (
              <circle
                className="point-halo"
                cx={x}
                cy={y}
                r={8}
                fill={col.fill}
                stroke={c.surface}
                strokeWidth={2.5}
              />
            );
          })()}
        </g>
        {/* leaders + names */}
        <g>
          {p.placements.map((pl) => {
            const { x, y } = toPixel(view, box, pl.price, pl.score);
            if (!inBox(box, x, y, -pl.radius)) return null;
            const rect = placementRect(pl, x, y);
            if (rect.right < box.left || rect.left > box.right || rect.bottom < box.top || rect.top > box.bottom)
              return null;
            const lead = leaderSegment(x, y, rect, pl.radius);
            return lead ? (
              <line
                key={`lead-${pl.key}`}
                x1={lead.x1}
                y1={lead.y1}
                x2={lead.x2}
                y2={lead.y2}
                stroke={c.leader}
                strokeDasharray="2 3"
              />
            ) : null;
          })}
        </g>
        {[...lone, ...badges].map((g) => {
          const { x, y } = toPixel(view, box, g.plotPrice, g.score);
          const size = lone.includes(g) ? LONE_SIZE : LOGO_SIZE;
          if (!inBox(box, x, y, -size / 2)) return null;
          const provider = g.rows[0].point.channel;
          const logo = providerLogoUrl(provider, p.dark ? "dark" : "light");
          const hit = p.hits.has(g.key);
          const hitColor = color(g.rows[0].point);
          const hover = p.hoverKey === g.key;
          const faded = p.highlight !== null && g.rows[0].point.channel !== p.highlight;
          const h = size / 2;
          const mark = size - 8;
          return (
            <g key={`badge-${g.rows[0].key}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={faded ? 0.3 : 1}>
              <g className={hover ? "chart-badge is-hovered" : "chart-badge"}>
                {hit && (
                  <rect x={-h - 3} y={-h - 3} width={size + 6} height={size + 6} fill={colorAlpha(g.rows[0].point, p.dark ? 0.45 : 0.3)} />
                )}
                <rect
                  x={-h + 0.5}
                  y={-h + 0.5}
                  width={size - 1}
                  height={size - 1}
                  fill={c.surface}
                  stroke={hit ? hitColor : "none"}
                  strokeWidth={1.6}
                />
                {logo ? (
                  <image href={logo} x={-mark / 2} y={-mark / 2} width={mark} height={mark} preserveAspectRatio="xMidYMid meet" />
                ) : (
                  <text textAnchor="middle" dominantBaseline="central" fontSize={9} fontWeight={600} fill={c.text}>
                    {provider.slice(0, 2)}
                  </text>
                )}
              </g>
            </g>
          );
        })}
        {p.placements.map((pl) => {
          const { x, y } = toPixel(view, box, pl.price, pl.score);
          if (!inBox(box, x, y, -pl.radius)) return null;
          const rect = placementRect(pl, x, y);
          if (rect.right < box.left || rect.left > box.right || rect.bottom < box.top || rect.top > box.bottom)
            return null;
          const g = p.gs.find((gg) => gg.key === pl.key);
          const hit = p.hits.has(pl.key);
          const front = p.frontKeys.has(pl.key);
          const faded = g && p.highlight !== null && g.rows[0].point.channel !== p.highlight;
          const hitColor = g ? color(g.rows[0].point) : c.frontier;
          const makerLogo = pl.maker ? providerLogoUrl(pl.maker, p.dark ? "dark" : "light") : undefined;
          const padX = p.mobile ? 6 : 7;
          const logoSize = p.mobile ? 11 : 12;
          const logoGap = p.mobile ? 3 : 4;
          return (
            <g key={`name-${pl.key}`} opacity={faded ? 0.3 : 1}>
              {hit && g && (
                <rect
                  x={rect.left - 3}
                  y={rect.top - 3}
                  width={rect.right - rect.left + 6}
                  height={rect.bottom - rect.top + 6}
                  fill={colorAlpha(g.rows[0].point, p.dark ? 0.4 : 0.25)}
                />
              )}
              <rect
                x={rect.left + 0.5}
                y={rect.top + 0.5}
                width={rect.right - rect.left - 1}
                height={rect.bottom - rect.top - 1}
                fill={c.surface}
                fillOpacity={0.85}
                stroke={hit ? hitColor : p.hoverKey === pl.key ? c.labelHover : "none"}
              />
              {makerLogo && (
                <image
                  href={makerLogo}
                  x={rect.left + padX}
                  y={(rect.top + rect.bottom) / 2 - logoSize / 2}
                  width={logoSize}
                  height={logoSize}
                  preserveAspectRatio="xMidYMid meet"
                />
              )}
              <text
                x={makerLogo ? rect.left + padX + logoSize + logoGap : (rect.left + rect.right) / 2}
                y={(rect.top + rect.bottom) / 2}
                textAnchor={makerLogo ? "start" : "middle"}
                dominantBaseline="central"
                fontSize={font}
                fontWeight={front ? 600 : 400}
                fill={c.ink}
              >
                {fitLabel(pl.label, p.mobile, makerLogo !== undefined)}
              </text>
            </g>
          );
        })}
        {p.zoomRect && (
          <rect
            x={Math.min(p.zoomRect.x0, p.zoomRect.x1)}
            y={Math.min(p.zoomRect.y0, p.zoomRect.y1)}
            width={Math.abs(p.zoomRect.x1 - p.zoomRect.x0)}
            height={Math.abs(p.zoomRect.y1 - p.zoomRect.y0)}
            fill={c.zoomFill}
            stroke={c.zoomStroke}
            strokeDasharray="4 3"
          />
        )}
        {p.keyRows && p.keyRows.length > 0 && (
          <g fontSize={12} fill={c.ink}>
            {p.keyRows.map((k, i) => {
              const col = i % 2;
              const rowI = Math.floor(i / 2);
              const x = box.left + col * ((p.width - box.left - 24) / 2);
              const y = box.bottom + 92 + rowI * 24;
              return (
                <g key={k.n} transform={`translate(${x} ${y})`}>
                  <circle cx={9} cy={-4} r={9} fill={k.color} />
                  <text
                    x={9}
                    y={-4}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={10}
                    fontWeight={700}
                    fill={readableInk(k.color)}
                  >
                    {k.n}
                  </text>
                  <text x={26} y={-4} dominantBaseline="central">
                    {k.text}
                  </text>
                </g>
              );
            })}
          </g>
        )}
      </g>
    </svg>
  );
}

let fontCssJob: Promise<string> | null = null;
/** The page font, embedded so exported files render with the same metrics. */
function exportFontCss(): Promise<string> {
  fontCssJob ??= fetch(dmSansUrl)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("font"))))
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              `@font-face{font-family:"DM Sans Variable";font-style:normal;font-weight:100 1000;src:url(${reader.result}) format("woff2");}`,
            );
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        }),
    )
    .catch(() => "");
  return fontCssJob;
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
function textWidth(text: string, size: number) {
  if (measureCtx === undefined)
    measureCtx =
      typeof document !== "undefined"
        ? document.createElement("canvas").getContext("2d")
        : null;
  if (!measureCtx) return text.length * size * 0.6;
  measureCtx.font = `${size}px ${FONT}`;
  return measureCtx.measureText(text).width;
}

function marginsFor(v: View, height: number, lang: string, mobile: boolean) {
  const probe = makeBox(600, height, { l: 60, r: 20, t: 20, b: 60 });
  const widest = Math.max(
    ...scoreTicks(v, probe, lang).map((t) => textWidth(t.label, mobile ? 10.5 : 11.5)),
    16,
  );
  return {
    l: Math.ceil(widest + (mobile ? 30 : 40)),
    r: mobile ? 14 : 22,
    t: 18,
    b: 64,
  };
}

function placeAll(
  labelGroups: Group[],
  gs: Group[],
  view: View,
  box: Box,
  frontKeys: Set<string>,
  hitSet: Set<string>,
  hitCount: number,
  mobile: boolean,
  lang: string,
  showFrontier: boolean,
) {
  if (!labelGroups.length) return [];
  const anchors = new Map<string, AnchorPoint>();
  const markers: AnchorPoint[] = [];
  const front = gs.filter((g) => frontKeys.has(g.key)).sort((a, b) => a.price - b.price);
  const lone = new Set(loneGroups(gs, front, hitSet, view, box).map((g) => g.key));
  for (const g of gs) {
    const { x, y } = toPixel(view, box, g.plotPrice, g.score);
    if (!inBox(box, x, y, 30)) continue;
    const marker = {
      key: g.key,
      x,
      y,
      // Hits carry a badge too, so other labels keep the badge clearance.
      r: frontKeys.has(g.key) || (hitSet.has(g.key) && !isEstimateGroup(g)) ? FRONTIER_RADIUS : lone.has(g.key) ? LONE_SIZE / 2 : DOT_RADIUS,
    };
    markers.push(marker);
    anchors.set(g.key, marker);
  }
  return placeTextLabels(
    labelGroups,
    anchors,
    markers,
    box,
    mobile,
    lang,
    hitCount <= LABEL_FORCE_CAP ? hitSet : undefined,
    showFrontier ? frontierPixels(front, view, box) : [],
  );
}

type Gesture =
  | { kind: "pan"; id: number; x: number; y: number; view: View; moved: boolean }
  | { kind: "zoom"; id: number; x: number; y: number; moved: boolean }
  | { kind: "pinch"; dist: number; cx: number; cy: number; view: View };

export default function Chart({
  rows,
  state,
  data,
  theme,
  highlight,
  onSelect,
  onSearch,
  handle,
}: {
  rows: Row[];
  state: State;
  data: SiteData;
  theme: "light" | "dark";
  highlight: string | null;
  onSelect: (rows: Row[], nearby?: Group[]) => void;
  onSearch: (find: string, lock: Lock | null) => void;
  handle: React.RefObject<ChartHandle | null>;
}) {
  const zh = state.lang === "zh";
  const dark = theme === "dark";
  const colors = chartColors(dark);
  const clipId = useId().replace(/:/g, "");
  const shell = useRef<HTMLDivElement>(null);
  const svgWrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const mobile = width > 0 && width < 600;
  const height = mobile ? 430 : Math.round(Math.min(600, Math.max(470, width * 0.44)));

  const gs = useMemo(() => groups(rows), [rows]);
  const front = useMemo(() => pareto(gs), [gs]);
  const frontKeys = useMemo(() => new Set(front.map((g) => g.key)), [front]);
  const signature = useMemo(() => gs.map((g) => g.key).join("|"), [gs]);
  const home = useMemo(() => homeView(gs), [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  const [view, setView] = useState<View>(home);
  const [settled, setSettled] = useState<View>(home);
  const [fontEpoch, setFontEpoch] = useState(0);
  const [pointerKey, setHoverKey] = useState<string | null>(null);
  const [tableKey, setTableKey] = useState<string | null>(null);
  const hoverKey = pointerKey ?? tableKey;
  useLayoutEffect(() => setHoverKey(null), [view, width, height]);
  const [zoomRect, setZoomRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [grabbing, setGrabbing] = useState(false);

  const prevBoard = useRef(state.board);
  const prevHome = useRef(home);
  const structureKey = `${state.board}|${gs.length}`;
  const prevStructure = useRef(structureKey);
  useLayoutEffect(() => {
    const ph = prevHome.current;
    const wasAtHome =
      Math.abs(view.xl - ph.xl) < 1e-6 &&
      Math.abs(view.xr - ph.xr) < 1e-6 &&
      Math.abs(view.yt - ph.yt) < 1e-6 &&
      Math.abs(view.yb - ph.yb) < 1e-6;
    const boardChanged = prevBoard.current !== state.board;
    const allOutside =
      gs.length > 0 &&
      gs.every((g) => {
        const lx = Math.log10(g.plotPrice);
        return lx > view.xl || lx < view.xr || g.score > view.yt || g.score < view.yb;
      });
    prevBoard.current = state.board;
    prevHome.current = home;
    if (boardChanged || wasAtHome || allOutside) {
      setView(home);
      if (prevStructure.current !== structureKey) {
        prevStructure.current = structureKey;
        setSettled(home);
      }
    }
  }, [home, structureKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Names re-solve once a gesture or continuous slider drag settles.
  useEffect(() => {
    if (gesture.current) return;
    const t = setTimeout(() => setSettled(view), 110);
    return () => clearTimeout(t);
  }, [view]);

  useLayoutEffect(() => {
    const el = shell.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!document.fonts) return;
    const done = () => {
      clearLabelSizeCache();
      setFontEpoch((n) => n + 1);
    };
    void document.fonts.ready.then(done);
    document.fonts.addEventListener("loadingdone", done);
    return () => document.fonts.removeEventListener("loadingdone", done);
  }, []);

  const margins = useMemo(
    () => marginsFor(home, height, state.lang, mobile),
    [home, height, state.lang, mobile, fontEpoch], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const box = useMemo(() => makeBox(width || 800, height, margins), [width, height, margins]);

  const candidates = useMemo(
    () => searchCandidates(gs, state.find, state.lang),
    [gs, state.find, state.lang],
  );
  const hits = useMemo(
    () => searchHits(gs, state.find, state.lock, state.lang),
    [gs, state.find, state.lock, state.lang],
  );
  const hitList = useMemo(() => gs.filter((g) => hits.keys.has(g.key)), [gs, hits]);
  // A logo would hide that a point is hollow, so estimates that match a search stay dots.
  const badges = useMemo(() => badgeGroups(hitList.filter((g) => !isEstimateGroup(g)), front), [front, hitList]);
  const labelGroups = useMemo(
    // With one plan per model and effort the dots are few enough to name each one that has room.
    () => orderLabelGroups(textLabelGroups(gs, front, state.labels, state.cheapest), hitList),
    [gs, front, state.labels, state.cheapest, hitList],
  );
  const tagged = (g: Group) => {
    const tag = scoreTag(g.rows[0].mapping, state.lang);
    return tag ? ` · ${tag}` : "";
  };
  const placements = useMemo(
    () =>
      width
        ? placeAll(labelGroups, gs, settled, box, frontKeys, hits.keys, hitList.length, mobile, state.lang, state.frontier)
        : [],
    // fontEpoch: widths measured before the web font arrived are stale.
    [labelGroups, gs, settled, box, frontKeys, hits, hitList.length, mobile, state.lang, state.frontier, width, fontEpoch], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const cardList = useMemo(
    () =>
      state.cheapest
        ? [...gs].sort((a, b) => b.score - a.score || a.price - b.price)
        : cardGroups(gs, front, state.labels, hitList),
    [gs, front, state.labels, state.cheapest, hitList],
  );
  const zeroGroup = gs.find((g) => g.price === 0);
  const zeroX = zeroGroup ? zeroGroup.plotPrice : null;

  const board = data.boards[state.board];
  const unit = priceUnit(data, state);
  const unpriced = new Set(rows.filter((r) => r.score !== null && r.price === null).map((r) => r.point.id)).size;
  const suffix = unitSuffix(unit, state.lang);
  const name = priceName(unit, state.lang);
  const xTitle = zh ? `${name}（$${suffix}）` : `${name} ($${suffix})`;
  const cheaper = zh ? "更便宜 →" : "Cheaper →";
  const unmetered = zh ? "不計額度" : "unmetered";
  const layout = useMemo(() => badgeLayout(gs, badges, view, box, hoverKey, hits.keys), [gs, badges, view, box, hoverKey, hits]);
  const shownBadges = layout.badges;
  const loneKeys = useMemo(
    () => new Set(loneGroups(gs, front, hits.keys, view, box, shownBadges).map((g) => g.key)),
    [gs, front, hits, view, box, shownBadges],
  );
  const markable = useMemo(
    () =>
      gs.map((g) => {
        const { x, y } = toPixel(view, box, g.plotPrice, g.score);
        const badge = shownBadges.some((b) => b.key === g.key);
        // Route taps at a covered point to its visible logo, even near a corner.
        return { key: layout.hidden.get(g.key) ?? g.key, x, y, r: badge ? FRONTIER_RADIUS + 3 : loneKeys.has(g.key) ? LONE_SIZE / 2 + 3 : 9 };
      }),
    [gs, view, box, shownBadges, loneKeys, layout],
  );

  const local = (e: { clientX: number; clientY: number }) => {
    const r = svgWrap.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const setViewSafe = (next: View) => {
    // Refuse degenerate windows (a runaway zoom would lose all precision).
    const spanX = next.xl - next.xr;
    const spanY = next.yt - next.yb;
    if (!(spanX > 1e-4 && spanX < 40 && spanY > 1e-6 && Number.isFinite(spanY))) return;
    setView(next);
  };
  const reset = () => {
    setView(home);
    setSettled(home);
  };
  // Double-click resets only on empty plot space: over a point or badge the
  // click is a selection gesture, not a view reset.
  const onDoubleClick = (e: React.MouseEvent) => {
    const pt = local(e);
    if (!hitTest(markable, pt.x, pt.y)) reset();
  };
  const zoomBy = (factor: number) =>
    setViewSafe(zoomAt(view, box, box.left + box.width / 2, box.top + box.height / 2, factor));

  // Wheel zoom inside the plot rectangle only; page scroll elsewhere.
  const viewRef = useRef(view);
  viewRef.current = view;
  const boxRef = useRef(box);
  boxRef.current = box;
  useEffect(() => {
    const el = svgWrap.current;
    if (!el) return;
    let frame = 0;
    let pending: View | null = null;
    const wheel = (event: WheelEvent) => {
      const b = boxRef.current;
      const r = el.getBoundingClientRect();
      const x = event.clientX - r.left;
      const y = event.clientY - r.top;
      if (!inBox(b, x, y)) return;
      event.preventDefault();
      const delta =
        event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? b.height : 1);
      if (!delta) return;
      const v = pending ?? viewRef.current;
      const fx = (x - b.left) / b.width;
      const fy = (b.bottom - y) / b.height;
      const [xl, xr] = wheelRange([v.xl, v.xr], fx, delta);
      const [yb, yt] = wheelRange([v.yb, v.yt], fy, delta);
      pending = { xl, xr, yb, yt };
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (pending) setViewSafe(pending);
          pending = null;
        });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      cancelAnimationFrame(frame);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const pt = local(e);
    pointers.current.set(e.pointerId, pt);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = {
        kind: "pinch",
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        cx: (a.x + b.x) / 2,
        cy: (a.y + b.y) / 2,
        view,
      };
      setZoomRect(null);
      return;
    }
    if (!inBox(box, pt.x, pt.y)) return;
    gesture.current =
      e.shiftKey && e.pointerType === "mouse"
        ? { kind: "zoom", id: e.pointerId, x: pt.x, y: pt.y, moved: false }
        : { kind: "pan", id: e.pointerId, x: pt.x, y: pt.y, view, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const pt = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, pt);
    const g = gesture.current;
    if (g?.kind === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      setViewSafe(zoomAt(g.view, box, g.cx, g.cy, g.dist / dist));
      return;
    }
    if (g && (g.kind === "pan" || g.kind === "zoom") && g.id === e.pointerId) {
      const dx = pt.x - g.x;
      const dy = pt.y - g.y;
      if (!g.moved && Math.hypot(dx, dy) > 4) {
        g.moved = true;
        setHoverKey(null);
        if (g.kind === "pan") setGrabbing(true);
      }
      if (!g.moved) return;
      if (g.kind === "pan") setViewSafe(panBy(g.view, box, dx, dy));
      else
        setZoomRect({
          x0: g.x,
          y0: g.y,
          x1: Math.max(box.left, Math.min(box.right, pt.x)),
          y1: Math.max(box.top, Math.min(box.bottom, pt.y)),
        });
      return;
    }
    if (e.pointerType !== "mouse") return;
    const target = inBox(box, pt.x, pt.y, 6) ? hitTest(markable, pt.x, pt.y) : null;
    const key = target?.key ?? null;
    if (key !== pointerKey) setHoverKey(key);
  };
  const endGesture = (e: React.PointerEvent, cancelled = false) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      if (pointers.current.size < 2) {
        gesture.current = null;
        setSettled(viewRef.current);
      }
      return;
    }
    if (g.id !== e.pointerId) return;
    gesture.current = null;
    setGrabbing(false);
    if (cancelled) {
      setZoomRect(null);
      return;
    }
    if (!g.moved) {
      const pt = local(e);
      const target = hitTest(markable, pt.x, pt.y);
      const group = target && gs.find((gg) => gg.key === target.key);
      if (group) onSelect(group.rows, layout.covered.get(group.key));
      return;
    }
    if (g.kind === "zoom" && zoomRect) {
      const w = Math.abs(zoomRect.x1 - zoomRect.x0);
      const h = Math.abs(zoomRect.y1 - zoomRect.y0);
      if (w > 8 && h > 8)
        setViewSafe(boxToView(view, box, zoomRect.x0, zoomRect.y0, zoomRect.x1, zoomRect.y1));
      setZoomRect(null);
    }
    setSettled(viewRef.current);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = 0.12;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [box.width * step, 0],
      ArrowRight: [-box.width * step, 0],
      ArrowUp: [0, box.height * step],
      ArrowDown: [0, -box.height * step],
    };
    if (moves[e.key]) {
      e.preventDefault();
      setViewSafe(panBy(view, box, ...moves[e.key]));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(0.8);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomBy(1.25);
    } else if (e.key === "0") {
      e.preventDefault();
      reset();
    }
  };

  const ariaLabel = zh
    ? `${board.name}：${gs.length} 個點，前沿 ${front.length} 個。下方表格可逐一查看。`
    : `${board.name}: ${gs.length} points, ${front.length} on the frontier. Use the table below to inspect each.`;
  const sceneBase = {
    view,
    colors,
    dark,
    gs,
    front,
    frontKeys,
    badges,
    hits: hits.keys,
    showFrontier: state.frontier,
    zeroX,
    xTitle,
    yTitle: metricLabel(board.metric, state.lang),
    cheaper,
    unmetered,
    lang: state.lang,
  };

  // Keep the latest render inputs for the exporter without re-binding it.
  const exportInputs = useRef({ sceneBase, labelGroups, hitList, cardList, board, gs });
  exportInputs.current = { sceneBase, labelGroups, hitList, cardList, board, gs };
  useEffect(() => {
    handle.current = {
      download: async (format) => {
        const { sceneBase: base, labelGroups: lg, hitList: hl, cardList: cards, board: b, gs: all } =
          exportInputs.current;
        const W = 1200;
        const top = 78;
        const plotH = 560;
        const m = marginsFor(base.view, plotH, state.lang, false);
        const exportBox = makeBox(W, top + plotH, { ...m, t: top });
        // A key row must end before the next column or the edge of the picture.
        const keyWidth = (W - exportBox.left - 24) / 2 - 38;
        const ruler = document.createElement("canvas").getContext("2d")!;
        ruler.font = `12px ${FONT}`;
        const fits = (text: string) => ruler.measureText(text).width <= keyWidth;
        const keyText = (g: Group, plan = "") =>
          `${modelNames(g.rows, state.lang)}${plan && ` · ${plan}`} · ${price(g.price)}${suffix}${g.price === 0 ? " · " + unmeteredNote(g.rows[0].point, state.lang) : ""} · ${scoreText(g.score, state.lang)}${tagged(g)}`;
        const keyRows = cards.map((g, i) => {
          const rows = state.cheapest ? planNames(g, state.lang).map((plan) => keyText(g, plan)) : [];
          return { n: i + 1, color: color(g.rows[0].point), text: rows.find(fits) ?? keyText(g) };
        });
        const keyH = keyRows.length ? 70 + Math.ceil(keyRows.length / 2) * 24 : 20;
        const H = exportBox.bottom + m.b + keyH;
        const exportPlacements = placeAll(
          lg,
          all,
          base.view,
          exportBox,
          base.frontKeys,
          base.hits,
          hl.length,
          false,
          state.lang,
          base.showFrontier,
        );
        const fontCss = await exportFontCss();
        const host = document.createElement("div");
        const root = createRoot(host);
        flushSync(() =>
          root.render(
            <ChartScene
              {...base}
              layout={badgeLayout(base.gs, base.badges, base.view, exportBox, null, base.hits)}
              width={W}
              height={H}
              box={exportBox}
              placements={exportPlacements}
              highlight={null}
              hoverKey={null}
              mobile={false}
              clipId="export-clip"
              header={{
                title: `${b.name} × ${zh ? name : name.toLowerCase()}`,
                subtitle: `${metricLabel(b.metric, state.lang)} · ${zh ? "快照" : "Snapshot"} ${b.snapshot} ${all.some(isEstimateGroup) ? (zh ? " · 空心點為估計值" : " · Hollow points are estimates") : ""} · Real API Pricing · realapipricing.com`,
              }}
              keyRows={keyRows}
              fontCss={fontCss}
            />,
          ),
        );
        const svgText = '<?xml version="1.0" encoding="UTF-8"?>\n' + host.innerHTML;
        root.unmount();
        const filename = `real-api-pricing-${state.board}-${state.lang}.${format}`;
        const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
        if (format === "svg") return download(svgBlob, filename);
        const url = URL.createObjectURL(svgBlob);
        try {
          const img = new Image();
          img.src = url;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = W * 2;
          canvas.height = H * 2;
          const ctx = canvas.getContext("2d")!;
          ctx.scale(2, 2);
          ctx.drawImage(img, 0, 0, W, H);
          const png = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png"),
          );
          download(png, filename);
        } finally {
          URL.revokeObjectURL(url);
        }
      },
    };
    return () => {
      handle.current = null;
    };
  }, [handle, state.lang, state.board, state.cheapest, zh]);

  const hoverGroup = hoverKey ? gs.find((g) => g.key === hoverKey) : undefined;
  const hoverPoint = hoverGroup?.rows[0]?.point;
  const hoverBadge = hoverGroup ? shownBadges.some((b) => b.key === hoverGroup.key) : false;
  const CARD_WIDTH = 256;
  const nearby = hoverGroup ? layout.covered.get(hoverGroup.key) : undefined;
  const CARD_HEIGHT = nearby ? 178 : 150;
  const hoverCard =
    hoverGroup && width
      ? (() => {
          const { x, y } = toPixel(view, box, hoverGroup.plotPrice, hoverGroup.score);
          const gap = (hoverBadge ? FRONTIER_RADIUS : DOT_RADIUS) + 10;
          const left = x + gap + CARD_WIDTH > box.right - 4 ? x - gap - CARD_WIDTH : x + gap;
          const top = y + gap + CARD_HEIGHT > box.bottom - 4 ? y - gap - CARD_HEIGHT : y + gap;
          return {
            left: Math.max(4, Math.min(left, width - CARD_WIDTH - 4)),
            top: Math.max(4, Math.min(top, height - CARD_HEIGHT - 4)),
          };
        })()
      : null;
  const zoomed =
    Math.abs(view.xl - home.xl) + Math.abs(view.xr - home.xr) > 1e-6 ||
    Math.abs(view.yt - home.yt) + Math.abs(view.yb - home.yb) > 1e-6;

  const controls = (
    <div className="plot-controls" role="toolbar" aria-label={zh ? "圖表操作" : "Chart navigation"}>
      {zoomed && (
        <button className="text-button" onClick={reset}>
          <ArrowCounterClockwise size={14} />
          {zh ? "重設縮放" : "Reset zoom"}
        </button>
      )}
      <div className="chart-search-slot">
        <ChartSearch
          query={state.find}
          lock={state.lock}
          candidates={candidates}
          hits={hits}
          lang={state.lang}
          onSearch={onSearch}
        />
      </div>
    </div>
  );

  return (
    <>
      <div className="chart-shell" ref={shell}>
        {controls}
        <div
          ref={svgWrap}
          className={`plot${zoomRect ? " is-zoom" : ""}${grabbing ? " is-grabbing" : ""}${hoverKey ? " is-over-point" : ""}`}
          style={{ height }}
          tabIndex={0}
          aria-describedby="chart-help"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endGesture(e)}
          onPointerCancel={(e) => endGesture(e, true)}
          onPointerLeave={() => !gesture.current && setHoverKey(null)}
          onDoubleClick={onDoubleClick}
          onKeyDown={onKeyDown}
        >
          {width > 0 && (
            <ChartScene
              {...sceneBase}
              layout={layout}
              width={width}
              height={height}
              box={box}
              placements={placements}
              highlight={highlight}
              hoverKey={hoverKey}
              mobile={mobile}
              clipId={`clip-${clipId}`}
              zoomRect={zoomRect}
              ariaLabel={ariaLabel}
            />
          )}
        </div>
        <p id="chart-help" className="sr-only">
          {zh
            ? "滑鼠：滾輪縮放、拖曳平移、Shift+拖曳框選放大、連點兩下重設。鍵盤：方向鍵平移、+/- 縮放、0 重設。"
            : "Mouse: scroll to zoom, drag to pan, Shift-drag to box-zoom, double-click to reset. Keyboard: arrow keys pan, +/- zoom, 0 resets."}
        </p>
        {hoverCard && hoverGroup && hoverPoint && (
          <div className="point-hover-card" style={hoverCard} aria-hidden="true">
            <div className="hover-title">
              <BrandMarks point={hoverPoint} size={20} />
              <b>{modelNames(hoverGroup.rows, state.lang)}</b>
            </div>
            <div className="hover-plan">
              {displayPlan(hoverPoint.plan, state.lang)} · {accessLine(hoverPoint)}
            </div>
            {hoverGroup.rows[0]?.mapping?.variant && (
              <div className="hover-variant">
                {variantLabel(hoverGroup.rows[0].mapping.variant, state.lang)}
              </div>
            )}
            <div className="hover-stats">
              <span>
                <small>{name}</small>
                {price(hoverGroup.price)} <i>{suffix}</i>
                {hoverGroup.price === 0 && <i> · {unmeteredNote(hoverPoint, state.lang)}</i>}
              </span>
              <span>
                <small>{zh ? "分數" : "Score"}</small>
                {scoreText(hoverGroup.score, state.lang)}
                <i>{tagged(hoverGroup)}</i>
              </span>
            </div>
            {nearby && (
              <div className="hover-variant">
                {zh ? "重疊：" : "Also here: "}{modelNames(nearby[0].rows, state.lang)}{tagged(nearby[0])}
                {nearby.length > 1 && " +" + (nearby.length - 1)}
              </div>
            )}
            <div className="hover-foot">
              {hoverGroup.rows.length > 1
                ? `+${hoverGroup.rows.length - 1} ${zh ? "筆其他來源 · " : "more sources · "}`
                : ""}
              {zh ? "點擊查看來源" : "Click to inspect sources"}
            </div>
          </div>
        )}
      </div>
      {gs.some(isEstimateGroup) && (
        <p className="chart-note">
          {zh
            ? "空心點是估計值：依 Vals AI 的推理強度研究換算，不計入前沿。"
            : "Hollow points are estimates scaled from Vals AI's reasoning-effort study. They do not count for the frontier."}
        </p>
      )}
      {unpriced > 0 && (
        <p className="chart-note">
          {zh
            ? `另有 ${unpriced} 個方案缺少成本或 API 標價，算不出每題花費，沒有畫在圖上。`
            : `${unpriced} more plans are not plotted: their cost per task is unknown.`}
        </p>
      )}
      {cardList.length > 0 && (
        <table className="frontier-table" aria-label={state.cheapest ? (zh ? "各模型最便宜的方案" : "Cheapest plan of each model") : zh ? "前沿與標註模型" : "Frontier and marked models"}>
          <thead>
            <tr>
              <th>{state.cheapest ? (zh ? "模型" : "Model") : zh ? "前沿模型" : "Frontier model"}</th>
              <th>{zh ? "最便宜的方案" : "Cheapest plan"}</th>
              <th className="numeric">${suffix}</th>
              <th className="numeric">{zh ? "分數" : "Score"}</th>
            </tr>
          </thead>
          <tbody>
            {cardList.map((g) => {
              const p = g.rows[0].point;
              return (
                <tr
                  key={g.key}
                  className={hits.keys.has(g.key) ? "is-hit" : undefined}
                  onClick={() => onSelect(g.rows)}
                  onMouseEnter={() => setTableKey(g.key)}
                  onMouseLeave={() => setTableKey(null)}
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="link-button"
                      onFocus={() => setTableKey(g.key)}
                      onBlur={() => setTableKey(null)}
                    >
                      {modelNames(g.rows, state.lang)}
                    </button>
                  </th>
                  <td>
                    {[...new Map(g.rows.map((r) => [r.point.plan, r.point])).values()].map((q) => (
                      <div key={q.plan}>
                        <i className="vendor-dot" style={{ background: dotColors(color(q), dark).fill }} />
                        {displayPlan(q.plan, state.lang)}
                      </div>
                    ))}
                  </td>
                  <td className="numeric">
                    {price(g.price)}
                    {g.price === 0 ? ` · ${unmeteredNote(p, state.lang)}` : ""}
                  </td>
                  <td className="numeric">
                    {scoreText(g.score, state.lang)}
                    {tagged(g)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
