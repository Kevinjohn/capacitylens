import type { Allocation, TimeOff } from '@capacitylens/shared/types/entities'

export const omit = <Row extends object, Key extends keyof Row>(row: Row, keys: readonly Key[]) =>
  Object.fromEntries(
    Object.entries(row).filter(([key]) => !(keys as readonly string[]).includes(key))
  ) as Omit<Row, Key>

/** The fields a restore sends back: the row without what the server owns. */
export const restorable = <Row extends Allocation | TimeOff>(row: Row) =>
  omit(row, ['companyId', 'createdAt', 'updatedAt'])

/** Row timestamps by id, as a group delete names them. */
export const updatedAts = (rows: ReadonlyArray<{ id: string; updatedAt: string }>) =>
  Object.fromEntries(rows.map((row) => [row.id, row.updatedAt]))

export const byStart = (left: { startDate: string }, right: { startDate: string }) =>
  left.startDate.localeCompare(right.startDate)
