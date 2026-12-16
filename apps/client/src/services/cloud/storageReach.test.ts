import { beforeEach, describe, expect, test, vi } from 'vitest'
import { report_storage_failure, reset_storage_reach, storage_reach, type Probe } from './storageReach'

const FILE = 'https://s3.eu-central-003.backblazeb2.com/pile-commander-eu/ws/file.png?X-Amz-Signature=x'
const STORAGE = 'https://s3.eu-central-003.backblazeb2.com'

/** Answers for storage and for every other origin (the backend) */
function probe_of(storage: boolean, backend: boolean) {
	return vi.fn<Probe>(async origin => (origin === STORAGE ? storage : backend))
}

describe('report_storage_failure', () => {
	beforeEach(() => reset_storage_reach())

	test('storage silent while the backend answers: the network blocks storage', async () => {
		const probe = probe_of(false, true)
		await report_storage_failure(FILE, new TypeError('Failed to fetch'), probe)
		expect(storage_reach.blocked).toBe(true)
		expect(probe).toHaveBeenCalledWith(STORAGE)
	})

	test('both silent is being offline, not a block', async () => {
		await report_storage_failure(FILE, new TypeError('Failed to fetch'), probe_of(false, false))
		expect(storage_reach.blocked).toBe(false)
	})

	test('storage answering means a passing blip', async () => {
		await report_storage_failure(FILE, new TypeError('Failed to fetch'), probe_of(true, true))
		expect(storage_reach.blocked).toBe(false)
	})

	test('a request the caller aborted is not checked', async () => {
		const probe = probe_of(false, true)
		await report_storage_failure(FILE, new DOMException('stop', 'AbortError'), probe)
		expect(probe).not.toHaveBeenCalled()
		expect(storage_reach.blocked).toBe(false)
	})

	test('only https storage addresses are checked', async () => {
		const probe = probe_of(false, true)
		await report_storage_failure('blob:http://localhost/123', undefined, probe)
		await report_storage_failure('not a url', undefined, probe)
		expect(probe).not.toHaveBeenCalled()
	})

	test('a minute after storage answered, failures are not checked again', async () => {
		let clock = 1_000_000
		const now = () => clock
		const answering = probe_of(true, true)
		await report_storage_failure(FILE, undefined, answering, now)
		clock += 30_000
		const blocked = probe_of(false, true)
		await report_storage_failure(FILE, undefined, blocked, now)
		expect(blocked).not.toHaveBeenCalled()
		clock += 31_000
		await report_storage_failure(FILE, undefined, blocked, now)
		expect(storage_reach.blocked).toBe(true)
	})

	test('failures during a check wait for it, and a found block is not checked again', async () => {
		const pending: (() => void)[] = []
		const slow = vi.fn<Probe>(origin => new Promise(resolve => {
			pending.push(() => resolve(origin !== STORAGE))
		}))
		const first = report_storage_failure(FILE, undefined, slow)
		await report_storage_failure(FILE, undefined, slow)
		// the second failure started no check of its own
		expect(slow).toHaveBeenCalledTimes(2)
		for (const release of pending) release()
		await first
		expect(storage_reach.blocked).toBe(true)
		const after = probe_of(false, true)
		await report_storage_failure(FILE, undefined, after)
		expect(after).not.toHaveBeenCalled()
	})
})
