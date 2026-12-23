import type { Review } from '../types'

const VERSION = 1
const REVIEWS = 'reviews'

export interface ReviewStore {
  all(): Promise<Review[]>
  add(review: Review): Promise<void> // rejects if the review could not be saved
}

export async function openReviewStore(name = 'deutsch-daily'): Promise<ReviewStore> {
  const db = await openDatabase(name)
  return {
    all: () =>
      new Promise((resolve, reject) => {
        const request = db.transaction(REVIEWS).objectStore(REVIEWS).getAll()
        request.onsuccess = () => resolve(request.result as Review[])
        request.onerror = () => reject(request.error)
      }),
    add: (review) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(REVIEWS, 'readwrite')
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error) // still empty at the `error` event
        transaction.objectStore(REVIEWS).add(review) // not `put`, which would overwrite
      }),
  }
}

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, VERSION)
    request.onupgradeneeded = () => request.result.createObjectStore(REVIEWS, { keyPath: 'id' })
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close() // let a newer version in another tab upgrade
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  })
}
