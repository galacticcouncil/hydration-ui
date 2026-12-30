import { SortDirection } from "@tanstack/react-table"

import { CaretDown, ChevronRight } from "@/assets/icons"

export type { TableProps, TableSize, TableVariant } from "./Table.styled"
export {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHeader,
  TableRow,
  TableRowOverride,
} from "./Table.styled"

import { ComponentProps, FC } from "react"

import { Button, ButtonTransparent } from "@/components/Button"
import { Flex } from "@/components/Flex"
import { Icon } from "@/components/Icon"
import { getToken } from "@/utils"

import {
  SExpandedTableRowHorizontalSeparator,
  TableHead as TableHeadPrimitive,
  TableHeadSortIndicator,
} from "./Table.styled"

export type TableHeadProps = React.ComponentPropsWithoutRef<
  typeof TableHeadPrimitive
> & {
  canSort?: boolean
  sortDirection?: false | SortDirection
  onSort?: (event: unknown) => void
}

export const TableHead: React.FC<TableHeadProps> = ({
  canSort = false,
  sortDirection = false,
  onSort,
  children,
  ...props
}) => {
  const ascColor =
    sortDirection === "asc" ? getToken("text.medium") : getToken("text.low")
  const descColor =
    sortDirection === "desc" ? getToken("text.medium") : getToken("text.low")

  return (
    <TableHeadPrimitive
      {...props}
      canSort={canSort}
      isSorting={!!sortDirection}
      onClick={onSort}
    >
      {children}
      {canSort && (
        <TableHeadSortIndicator>
          <CaretDown
            sx={{
              color: descColor,
              opacity: sortDirection === "asc" ? 0.25 : 1,
            }}
          />
          <CaretDown
            sx={{
              color: ascColor,
              opacity: sortDirection === "desc" ? 0.25 : 1,
            }}
          />
        </TableHeadSortIndicator>
      )}
    </TableHeadPrimitive>
  )
}

export const ExpandedTableRowHorizontalSeparator: FC<
  Omit<
    ComponentProps<typeof SExpandedTableRowHorizontalSeparator>,
    "orientation"
  >
> = (props) => {
  return (
    <SExpandedTableRowHorizontalSeparator orientation="horizontal" {...props} />
  )
}

export const TableRowAction: FC<
  ComponentProps<typeof Button> & { readonly allowPropagation?: boolean }
> = ({ children, allowPropagation, onClick, ...props }) => {
  return (
    <Button
      variant="tertiary"
      outline
      onClick={(e) => {
        if (!allowPropagation) {
          e.stopPropagation()
        }

        onClick?.(e)
      }}
      {...props}
    >
      {children}
    </Button>
  )
}

export const TableRowDetailsExpand: FC<
  ComponentProps<typeof Button> & { readonly containerClassName?: string }
> = ({ children, sx, containerClassName, onClick, ...props }) => {
  return (
    <Flex
      gap="base"
      align="center"
      justify="flex-end"
      sx={{ overflow: "hidden" }}
      className={containerClassName}
    >
      {children}
      <ButtonTransparent
        sx={{ flexShrink: 0, size: "m", ...sx }}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onClick?.(e)
        }}
        {...props}
      >
        <Icon component={ChevronRight} size="m" />
      </ButtonTransparent>
    </Flex>
  )
}
