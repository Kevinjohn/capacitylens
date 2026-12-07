import { test } from '@japa/runner'
import { foldText } from '#services/fold_text'

test.group('foldText', () => {
  test('folds accents and case, including letters whose case changes their length', ({
    assert,
  }) => {
    assert.equal(foldText('Élodie'), foldText('ELODIE'))
    assert.equal(foldText('Straße'), foldText('STRASSE'))
  })
})
