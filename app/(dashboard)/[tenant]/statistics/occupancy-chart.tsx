import { getLocale, getTranslations } from 'next-intl/server';
import { formatDateISO } from '@/lib/time';

// SVG geometry. viewBox units ≈ rendered px at desktop card width, so the
// bar-thickness cap and font sizes hold roughly 1:1 on screen.
const WIDTH = 1200;
const HEIGHT = 240;
const PAD_LEFT = 34;
const PAD_RIGHT = 8;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;
const PLOT_W = WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = HEIGHT - PAD_TOP - PAD_BOTTOM;
const BASELINE = PAD_TOP + PLOT_H;

/** Clean tick step (1/2/5 × 10^k) sized for ~4 ticks. */
function tickStep(max: number): number {
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1)));
  for (const m of [1, 2, 5, 10]) {
    if (m * pow >= raw) return m * pow;
  }
  return 10 * pow;
}

/** Bar with a rounded data-end (top) and a square baseline. */
function barPath(x: number, width: number, height: number): string {
  const r = Math.min(4, width / 2, height);
  const top = BASELINE - height;
  return [
    `M${x} ${BASELINE}`,
    `V${top + r}`,
    `Q${x} ${top} ${x + r} ${top}`,
    `H${x + width - r}`,
    `Q${x + width} ${top} ${x + width} ${top + r}`,
    `V${BASELINE}`,
    'Z',
  ].join('');
}

/** Persons on site per night of the month — server-rendered, no client JS. */
export async function OccupancyChart({ days }: { days: { date: string; persons: number }[] }) {
  const t = await getTranslations('statistics');
  const locale = await getLocale();

  const peak = days.reduce((max, d) => Math.max(max, d.persons), 0);
  const step = tickStep(Math.max(peak, 1));
  const yMax = Math.max(step, Math.ceil(Math.max(peak, 1) / step) * step);
  const ticks = [];
  for (let v = 0; v <= yMax; v += step) ticks.push(v);

  const band = PLOT_W / days.length;
  const barW = Math.min(24, band - 2);
  const yFor = (persons: number) => (persons / yMax) * PLOT_H;

  return (
    <>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full" aria-hidden="true">
        {ticks.map((v) => {
          const y = BASELINE - yFor(v);
          return (
            <g key={v}>
              <line
                x1={PAD_LEFT}
                x2={WIDTH - PAD_RIGHT}
                y1={y}
                y2={y}
                className="stroke-neutral-200"
                strokeWidth={1}
              />
              <text
                x={PAD_LEFT - 6}
                y={y + 3}
                textAnchor="end"
                fontSize={10}
                className="fill-neutral-500"
              >
                {v}
              </text>
            </g>
          );
        })}
        {days.map((day, i) => {
          const x = PAD_LEFT + i * band;
          const barX = x + (band - barW) / 2;
          const dayOfMonth = Number(day.date.slice(8));
          const showLabel = dayOfMonth === 1 || dayOfMonth % 5 === 0;
          return (
            <g key={day.date} className="group">
              <title>
                {t('occupancyPersonsOnSite', {
                  date: formatDateISO(day.date, locale),
                  count: day.persons,
                })}
              </title>
              <rect x={x} y={PAD_TOP} width={band} height={PLOT_H} fill="transparent" />
              {day.persons > 0 && (
                <path
                  d={barPath(barX, barW, yFor(day.persons))}
                  className="fill-camp-600 transition-colors group-hover:fill-camp-500"
                />
              )}
              {showLabel && (
                <text
                  x={x + band / 2}
                  y={BASELINE + 14}
                  textAnchor="middle"
                  fontSize={10}
                  className="fill-neutral-500"
                >
                  {dayOfMonth}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <table className="sr-only">
        <caption>{t('occupancyTitle')}</caption>
        <thead>
          <tr>
            <th>{t('occupancyDate')}</th>
            <th>{t('occupancyPersons')}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{formatDateISO(day.date, locale)}</td>
              <td>{day.persons}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
