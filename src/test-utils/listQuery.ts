// What the list pages read of an RTK Query hook's answer (spec 0099). A test says the little it cares about
// (`data`, `isError`) and gets the rest as the real hook would give it.
export type FakeQueryAnswer = {
  data?: unknown
  currentData?: unknown
  error?: unknown
  isError?: boolean
  isLoading?: boolean
  isFetching?: boolean
  fulfilledTimeStamp?: number
  refetch?: () => unknown
}

export type FakeListQuery = FakeQueryAnswer & {
  isFetching: boolean
  refetch: () => unknown
}

export function listQuery(answer: FakeQueryAnswer): FakeListQuery {
  // A test that names `currentData`, even as undefined, means it: that is a list still loading.
  const currentData = 'currentData' in answer ? answer.currentData : answer.data
  return {
    isFetching: false,
    refetch: () => undefined,
    ...answer,
    currentData,
    error: answer.error ?? (answer.isError ? { status: 500 } : undefined),
    fulfilledTimeStamp: answer.fulfilledTimeStamp ?? (currentData === undefined ? undefined : Date.parse('2026-12-23T18:14:00Z')),
  }
}
