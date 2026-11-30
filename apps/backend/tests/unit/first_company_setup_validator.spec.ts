import { test } from '@japa/runner'
import {
  createFirstCompanyValidator,
  firstCompanySetupMessage,
} from '#validators/first_company_setup'
import { answeredThrown } from '#tests/helpers/unit/error_answers'
import { errorBody } from '#tests/helpers/http_errors'

/** The route parameters and headers `validateUsing` places beside the body. */
const request = { params: {}, headers: {} }

test.group('first company setup validator', () => {
  test('keeps the canonical name and leaves the calendar defaults to the caller', async ({
    assert,
  }) => {
    assert.deepEqual(
      await createFirstCompanyValidator.validate({ ...request, name: '  Wayne   Enterprises ' }),
      { name: 'Wayne Enterprises' }
    )
    assert.deepEqual(
      await createFirstCompanyValidator.validate({
        ...request,
        name: 'Wayne Enterprises',
        weekStartsOn: 0,
        timeZone: 'America/New_York',
      }),
      { name: 'Wayne Enterprises', weekStartsOn: 0, timeZone: 'America/New_York' }
    )
  })

  test('a name or time zone the setup rules refuse answers the one setup sentence', async ({
    assert,
  }) => {
    for (const body of [
      { name: ' ' },
      { name: 'x'.repeat(200) },
      { name: 'Wayne Enterprises', timeZone: 'Gotham/Invalid' },
      { name: 'Wayne Enterprises', timeZone: '+01:00' },
      { name: 'Wayne Enterprises', timeZone: `Europe/${'x'.repeat(130)}` },
      { name: ' ', timeZone: 'Gotham/Invalid' },
    ]) {
      assert.deepEqual(
        await answeredThrown(() => createFirstCompanyValidator.validate({ ...request, ...body })),
        { status: 422, body: errorBody('E_VALIDATION_REFUSAL', firstCompanySetupMessage) },
        JSON.stringify(body)
      )
    }
  })

  test('a malformed body answers its field errors alone, even beside a refused name', async ({
    assert,
  }) => {
    assert.deepEqual(
      await answeredThrown(() =>
        createFirstCompanyValidator.validate({ ...request, name: ' ', weekStartsOn: 2 })
      ),
      {
        status: 422,
        body: {
          errors: [
            {
              code: 'E_VALIDATION_ERROR',
              message: 'The selected weekStartsOn is invalid',
              rule: 'enum',
              field: 'weekStartsOn',
              meta: { choices: [0, 1] },
            },
          ],
        },
      }
    )
  })
})
