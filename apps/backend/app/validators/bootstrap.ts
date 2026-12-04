import vine from '@vinejs/vine'

/** The boot read's query: the open company and whether to include the company directory. */
export const showBootstrapValidator = vine.create({
  companyId: vine.string().minLength(1).optional(),
  includeCompanies: vine.enum(['0', '1'] as const).optional(),
})
