import vine from '@vinejs/vine'

/** The boot read's query: the company the page is in, when it is in one. Other fields are ignored. */
export const showBootstrapValidator = vine.create({
  companyId: vine.string().minLength(1).optional(),
})
