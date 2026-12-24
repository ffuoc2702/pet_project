import type { ReactNode } from 'react'
import { cn } from 'cn'

export type Column<Row> = {
  key: string
  header: string
  cell: (row: Row) => ReactNode
  align?: 'right'
  /** Cột nhận diện: ở điện thoại thành dòng tiêu đề, không có nhãn. */
  primary?: boolean
  /** Cột nút bấm: tiêu đề chỉ dành cho trình đọc màn hình. */
  actions?: boolean
}

/** Bảng quản trị. Dưới 768px mỗi dòng xếp dọc với nhãn cột, nên không phải cuộn ngang. */
export function DataTable<Row>(props: {
  caption: string
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
}) {
  return (
    // `display: block` làm mất vai trò bảng ở vài trình duyệt, nên khai báo role rõ ràng.
    <table role="table" className="w-full text-left text-sm max-md:block">
      <caption className="sr-only">{props.caption}</caption>
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row" className="border-b-2 border-foreground">
          {props.columns.map((column) => (
            <th
              key={column.key}
              role="columnheader"
              scope="col"
              className={cn('px-3 py-2.5 font-semibold first:pl-0 last:pr-0', column.align && 'text-right')}
            >
              {column.actions ? <span className="sr-only">{column.header}</span> : column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:block">
        {props.rows.map((row) => (
          <tr
            key={props.rowKey(row)}
            role="row"
            className="border-b transition-colors max-md:block max-md:py-4 md:hover:bg-secondary"
          >
            {props.columns.map((column) => (
              <td
                key={column.key}
                role="cell"
                className={cn(
                  'align-middle break-words max-md:flex max-md:items-start max-md:justify-between max-md:gap-4 max-md:py-1 md:px-3 md:py-3 md:first:pl-0 md:last:pr-0',
                  column.align && 'tabular-nums md:text-right',
                  column.primary && 'font-semibold max-md:text-base',
                  column.actions && 'max-md:pt-3 md:text-right',
                )}
              >
                {!column.primary && !column.actions && (
                  <span className="shrink-0 text-muted-foreground md:hidden" aria-hidden="true">
                    {column.header}
                  </span>
                )}
                <span className={cn('min-w-0', !column.primary && !column.actions && 'max-md:text-right')}>
                  {column.cell(row)}
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
