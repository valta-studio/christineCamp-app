import type { ReactNode } from 'react';

export type CardRole = 'title' | 'field' | 'action' | 'hidden';

export type ResponsiveTableColumn = {
  id: string;
  header?: ReactNode;
  /**
   * Placement in the phone card layout (below `lg` each row renders as a
   * card, like the arrivals board): 'title' tops the card in display type,
   * 'field' shows under a small label from `header`, 'action' sits at the
   * card bottom, 'hidden' only exists in the desktop table.
   */
  card?: CardRole;
  headerClassName?: string;
  cellClassName?: string;
};

export type ResponsiveTableRowData = {
  id: string;
  cells: ReactNode[];
};

type ResponsiveTableProps = {
  columns: ResponsiveTableColumn[];
  rows: ResponsiveTableRowData[];
  /** Applied to every body row, e.g. for Playwright selectors. */
  rowTestId?: string;
  emptyMessage?: ReactNode;
  hideHeader?: boolean;
  /**
   * Phone layout: 'cards' (default) renders each row as a standalone card,
   * 'flat' as divided rows for tables already sitting inside a panel.
   */
  variant?: 'cards' | 'flat';
  /** Wrap the desktop table in the panel chrome (default true). */
  panel?: boolean;
  /** Desktop-only min width to keep the table scrollable, e.g. 'lg:min-w-[720px]'. */
  minWidthClassName?: string;
  /** Totals row: renders as tfoot on desktop, summary card fields on phones. */
  footer?: { cells: ReactNode[]; testId?: string };
};

const CARD_CHROME =
  'max-lg:rounded-2xl max-lg:border max-lg:border-black/[0.07] max-lg:bg-white/90 max-lg:shadow-[0_1px_2px_rgba(20,50,38,0.04),0_10px_28px_rgba(20,50,38,0.05)]';
const ROW_LAYOUT = 'max-lg:flex max-lg:flex-wrap max-lg:gap-x-8 max-lg:gap-y-3';

function hasLabel(header: ReactNode): boolean {
  return header != null && header !== '';
}

function BodyCell({
  column,
  children,
  skipOnCard = false,
}: {
  column: ResponsiveTableColumn;
  children: ReactNode;
  /** Hide this cell in the card layout (used for blank footer cells). */
  skipOnCard?: boolean;
}) {
  const role = skipOnCard ? 'hidden' : (column.card ?? 'field');
  const extra = column.cellClassName ? ` ${column.cellClassName}` : '';
  switch (role) {
    case 'hidden':
      return <td className={`data-table-cell max-lg:hidden${extra}`}>{children}</td>;
    case 'title':
      return (
        <td
          className={`data-table-cell max-lg:order-first max-lg:block max-lg:w-full max-lg:border-b max-lg:border-neutral-100 max-lg:p-0 max-lg:pb-3 max-lg:text-sm${extra}`}
        >
          {children}
        </td>
      );
    case 'action':
      return (
        <td
          className={`data-table-cell max-lg:order-last max-lg:block max-lg:w-full max-lg:border-t max-lg:border-neutral-100 max-lg:p-0 max-lg:pt-3 max-lg:text-sm max-lg:empty:hidden${extra}`}
        >
          {children}
        </td>
      );
    default:
      return (
        <td
          className={`data-table-cell max-lg:block max-lg:min-w-0 max-lg:max-w-full max-lg:break-words max-lg:p-0 max-lg:text-sm${extra}`}
        >
          {hasLabel(column.header) && (
            <span className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-wide text-neutral-400 lg:hidden">
              {column.header}
            </span>
          )}
          {children}
        </td>
      );
  }
}

export function ResponsiveTable({
  columns,
  rows,
  rowTestId,
  emptyMessage,
  hideHeader = false,
  variant = 'cards',
  panel = true,
  minWidthClassName,
  footer,
}: ResponsiveTableProps) {
  const cards = variant === 'cards';
  return (
    <div
      className={
        panel
          ? 'table-panel lg:overflow-x-auto max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none'
          : 'lg:overflow-x-auto'
      }
    >
      <table
        className={`w-full border-collapse text-sm lg:text-[0.8125rem] max-lg:block ${minWidthClassName ?? ''}`}
      >
        <thead className={hideHeader ? 'hidden' : 'max-lg:hidden'}>
          <tr className="data-table-header-row">
            {columns.map((col) => (
              <th
                key={col.id}
                className={`data-table-header-cell${col.headerClassName ? ` ${col.headerClassName}` : ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cards ? 'max-lg:flex max-lg:flex-col max-lg:gap-4' : 'max-lg:block'}>
          {rows.map((row) => (
            <tr
              key={row.id}
              data-testid={rowTestId}
              className={`data-table-row ${ROW_LAYOUT} ${cards ? `max-lg:p-4 ${CARD_CHROME}` : 'max-lg:py-4'}`}
            >
              {columns.map((col, i) => (
                <BodyCell key={col.id} column={col}>
                  {row.cells[i]}
                </BodyCell>
              ))}
            </tr>
          ))}
          {rows.length === 0 && emptyMessage != null && (
            <tr className={`max-lg:block${cards ? ` ${CARD_CHROME}` : ''}`}>
              <td colSpan={columns.length} className="data-table-empty max-lg:block">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
        {footer && rows.length > 0 && (
          <tfoot className="max-lg:block">
            <tr
              data-testid={footer.testId}
              className={`border-t border-camp-200 bg-camp-50 font-semibold text-camp-950 ${ROW_LAYOUT} ${cards ? `max-lg:p-4 ${CARD_CHROME}` : 'max-lg:p-4'}`}
            >
              {columns.map((col, i) => {
                const cell = footer.cells[i];
                return (
                  <BodyCell
                    key={col.id}
                    column={i === 0 ? { ...col, card: 'title' } : col}
                    skipOnCard={i !== 0 && (cell == null || cell === '')}
                  >
                    {cell}
                  </BodyCell>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
