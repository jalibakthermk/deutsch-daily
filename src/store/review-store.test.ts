import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { review } from '../test-helpers'
import { openReviewStore } from './review-store'

test('reviews are still there after reopening', async () => {
  const saved = review()
  await (await openReviewStore('reopen')).add(saved)
  expect(await (await openReviewStore('reopen')).all()).toEqual([saved])
})
test('an existing review is never overwritten', async () => {
  const store = await openReviewStore('append-only')
  const original = review({ grade: 'Good' })
  await store.add(original)
  await expect(store.add({ ...original, grade: 'Again' })).rejects.toBeTruthy()
  expect(await store.all()).toEqual([original])
})
