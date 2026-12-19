// Runs steps one at a time, in the order they were asked for. A step that fails rejects its own
// promise and the next one still runs.
export type Queue = <T>(step: () => T | Promise<T>) => Promise<T>

export const queue = (): Queue => {
  let tail: Promise<unknown> = Promise.resolve()
  return <T>(step: () => T | Promise<T>): Promise<T> => {
    const result = tail.then(step)
    tail = result.catch(() => {})
    return result
  }
}
