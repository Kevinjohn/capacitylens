import { BaseModel, column } from '@adonisjs/lucid/orm'
import { booleanColumn } from '#services/models/scalar_column'

/** A model with a renamed, a hidden and a converted column, which no product model has together. */
export class Booking extends BaseModel {
  @column({ isPrimary: true }) declare id: string
  @column({ serializeAs: 'from' }) declare startDate: string
  @column({ serializeAs: null }) declare secret: string
  @column(booleanColumn('bookings', 'is_open')) declare isOpen: boolean | null
}
