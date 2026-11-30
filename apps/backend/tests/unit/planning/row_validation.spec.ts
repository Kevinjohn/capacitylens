import { test } from '@japa/runner'
import { errors } from '@vinejs/vine'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import { RowValidationService } from '#services/planning/row_validation_service'

const rowValidation = new RowValidationService()

test.group('stored row validation', () => {
  /** The refusals a row validation threw, in the order it reported them. */
  async function refusals(run: () => unknown) {
    try {
      await run()
    } catch (error) {
      if (error instanceof errors.E_VALIDATION_ERROR) return error.messages
      throw error
    }
    throw new Error('The row was accepted.')
  }

  test('keeps only the listed fields that hold a value', async ({ assert }) => {
    const validated = rowValidation.validateRow('disciplines', {
      id: 'discipline-1',
      companyId: 'a-studio',
      name: 'Design',
      color: null,
      sortOrder: 2,
      createdAt: undefined,
      unlisted: 'dropped',
    })
    assert.deepEqual(validated, {
      id: 'discipline-1',
      companyId: 'a-studio',
      name: 'Design',
      sortOrder: 2,
    })
  })

  test('reports every refused field in field order and the first message leads', async ({
    assert,
  }) => {
    assert.deepEqual(
      await refusals(() =>
        rowValidation.validateRow('disciplines', {
          sortOrder: 'last',
          name: null,
          id: 'discipline-1',
        })
      ),
      [
        { message: 'name cannot be null.', rule: 'entityField', field: 'name' },
        { message: 'sortOrder must be a finite number.', rule: 'entityField', field: 'sortOrder' },
      ]
    )
  })

  test('applies the row facts that change a field rule', async ({ assert }) => {
    const resource = { id: 'resource-1', companyId: 'a-studio', name: 'Ace Chemicals' }
    rowValidation.validateRow('resources', {
      ...resource,
      kind: 'external',
      color: NEUTRAL_COLOR,
    })
    assert.deepEqual(
      await refusals(() =>
        rowValidation.validateRow('resources', {
          ...resource,
          kind: 'person',
          color: NEUTRAL_COLOR,
        })
      ),
      [{ message: 'color must be a preset colour.', rule: 'entityField', field: 'color' }]
    )
  })
})
