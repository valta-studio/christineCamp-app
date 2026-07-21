'use client';

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import { ResponsiveTable, type CardRole } from './responsive-table';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Placement of the column in the phone card layout (see ResponsiveTable). */
    card?: CardRole;
    /** Extra classes for the body cells of this column. */
    cellClassName?: string;
  }
}

type DataTableProps<TData> = {
  columns: Array<ColumnDef<TData>>;
  data: TData[];
  getRowId?: (row: TData) => string;
  /** Applied to every body row, e.g. for Playwright selectors. */
  rowTestId?: string;
  emptyMessage?: React.ReactNode;
  hideHeader?: boolean;
};

export function DataTable<TData>({
  columns,
  data,
  getRowId,
  rowTestId,
  emptyMessage,
  hideHeader = false,
}: DataTableProps<TData>) {
  const table = useReactTable<TData>({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: getRowId && ((row) => getRowId(row)),
  });

  const headers = table.getHeaderGroups().flatMap((group) => group.headers);

  return (
    <ResponsiveTable
      minWidthClassName="lg:min-w-[720px]"
      hideHeader={hideHeader}
      rowTestId={rowTestId}
      emptyMessage={emptyMessage}
      columns={headers.map((header) => ({
        id: header.id,
        header: header.isPlaceholder
          ? null
          : flexRender(header.column.columnDef.header, header.getContext()),
        card: header.column.columnDef.meta?.card,
        cellClassName: header.column.columnDef.meta?.cellClassName,
      }))}
      rows={table.getRowModel().rows.map((row) => ({
        id: row.id,
        cells: row
          .getVisibleCells()
          .map((cell) => flexRender(cell.column.columnDef.cell, cell.getContext())),
      }))}
    />
  );
}
