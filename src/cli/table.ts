import Table from 'cli-table3';

export interface FittedTableOptions {
  head: string[];
  maxWidth?: number;
  minColWidths?: number[];
}

/**
 * Returns the effective terminal column width, defaulting to 100 when stdout is not a TTY.
 */
export function getTerminalWidth(columns: number | undefined = process.stdout.columns): number {
  if (typeof columns === 'number' && Number.isFinite(columns) && columns > 0) {
    return Math.floor(columns);
  }
  return 100;
}

/**
 * Computes column widths so that sum(colWidths) + (colCount + 1) <= maxWidth.
 */
export function computeColumnWidths(
  colCount: number,
  maxWidth: number,
  minColWidths?: number[],
): number[] {
  const borderWidth = colCount + 1;
  const available = Math.max(colCount * 4, maxWidth - borderWidth);

  if (colCount === 2) {
    const firstMin = minColWidths?.[0] ?? 20;
    const first = Math.min(firstMin + 8, Math.max(12, Math.floor(available * 0.3)));
    const second = Math.max(12, available - first);
    return [first, second];
  }

  const mins = minColWidths && minColWidths.length === colCount
    ? [...minColWidths]
    : Array.from({ length: colCount }, () => 10);

  const minSum = mins.reduce((acc, w) => acc + w, 0);
  if (minSum > available) {
    // Scale proportionally when terminal is narrower than sum of minimums
    const widths = mins.map((w) => Math.max(4, Math.floor((w / minSum) * available)));
    let diff = available - widths.reduce((acc, w) => acc + w, 0);
    for (let i = widths.length - 1; i >= 0 && diff !== 0; i--) {
      const step = diff > 0 ? 1 : -1;
      if (widths[i] + step >= 4) {
        widths[i] += step;
        diff -= step;
      }
    }
    return widths;
  }

  // Distribute remaining space, favoring the last (message/value) column
  const extra = available - minSum;
  const widths = [...mins];
  widths[widths.length - 1] += extra;
  return widths;
}

/**
 * Creates a cli-table3 instance with word wrapping and column widths fitted to terminal width.
 */
export function createFittedTable(options: FittedTableOptions): Table.Table {
  const maxWidth = getTerminalWidth(options.maxWidth);
  const colWidths = computeColumnWidths(options.head.length, maxWidth, options.minColWidths);
  return new Table({
    head: options.head,
    colWidths,
    wordWrap: true,
    wrapOnWordBoundary: true,
  });
}
