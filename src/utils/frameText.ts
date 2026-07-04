/**
 * Shared helpers for drawing the message + capture date onto the final
 * four-cut collage canvas (used by both Result and SummerResult).
 */

const FONT_STACK = '"Jua", "Apple SD Gothic Neo", sans-serif';

/**
 * Draws the bottom message.
 * - Vertical frame (A) → the caller passes 2 lines.
 * - Horizontal frame (B) → the caller passes 1 line (auto-shrinks to fit width).
 * Text is drawn with a soft drop shadow so it stays readable on any strip color.
 */
export function drawFrameMessage(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  canvasW: number,
  stripY: number,
  textH: number,
  isA: boolean,
  pad: number,
  fill: string
) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let fSize = isA ? 28 : 38;
  ctx.font = `700 ${fSize}px ${FONT_STACK}`;

  // Single-line horizontal frame: shrink font until it fits the width.
  if (!isA && lines.length === 1) {
    const maxW = canvasW - pad * 2 - 24;
    while (fSize > 20 && ctx.measureText(lines[0]).width > maxW) {
      fSize -= 2;
      ctx.font = `700 ${fSize}px ${FONT_STACK}`;
    }
  }

  const lineH = fSize * 1.4;
  const totalH = lines.length * lineH;
  const startY = stripY + (textH - totalH) / 2 + lineH / 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 2;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = fill;

  lines.forEach((line, i) => {
    ctx.fillText(line, canvasW / 2, startY + i * lineH);
  });

  ctx.restore();
}

/** Draws a tiny yyyy.mm.dd. capture date in the bottom-right corner. */
export function drawFrameDate(
  ctx: CanvasRenderingContext2D,
  canvasW: number,
  canvasH: number,
  isA: boolean
) {
  const d = new Date();
  const dateStr =
    `${d.getFullYear()}.` +
    `${String(d.getMonth() + 1).padStart(2, '0')}.` +
    `${String(d.getDate()).padStart(2, '0')}.`;

  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${isA ? 15 : 19}px ${FONT_STACK}`;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.fillText(dateStr, canvasW - (isA ? 12 : 18), canvasH - (isA ? 10 : 14));
  ctx.restore();
}
