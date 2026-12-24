// Row 376: every notice and screen shows one order code. The backend's `orderCodeOf` and adminweb's `shortId` must
// agree, so this loads the backend's own function and compares them.
import fs from 'fs'
import path from 'path'
import { getBackendPaths, loadBackendSharedFile, warnBackendAbsentOnce } from '@/test-utils/backendCopies'
import { shortId } from './shortId'

const { backendDir, backendSharedTypesDir } = getBackendPaths()
const file = path.join(backendSharedTypesDir, 'notification.ts')
const present = fs.existsSync(file)
if (!present) warnBackendAbsentOnce(backendDir, 'the order code check')

;(present || process.env.REQUIRE_BACKEND === '1' ? it : it.skip)("shortId is the backend's orderCodeOf", () => {
  const { orderCodeOf } = loadBackendSharedFile<{ orderCodeOf: (id: string) => string }>(file)

  for (const id of ['cmy1bdo7a01adnp8ns3gpabc12', 'del-1', '']) {
    expect(shortId(id)).toBe(orderCodeOf(id))
  }
})
