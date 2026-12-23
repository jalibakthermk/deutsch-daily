const DAY_STARTS_AT_HOUR = 4 // local time

export function startOfLearningDay(now: Date): Date {
  const start = new Date(now)
  if (start.getHours() < DAY_STARTS_AT_HOUR) start.setDate(start.getDate() - 1)
  start.setHours(DAY_STARTS_AT_HOUR, 0, 0, 0)
  return start
}

export function nextLearningDay(now: Date): Date {
  const next = startOfLearningDay(now)
  next.setDate(next.getDate() + 1) // not 24 hours: some days are longer or shorter
  return next
}
