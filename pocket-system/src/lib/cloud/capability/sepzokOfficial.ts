/**
 * Sepzok official CloudCapabilityProvider.
 * Live library / process-host product surfaces are retired — use SaaS peers.
 * Account session is still required for export-once and other official gates.
 */

import { isCloudEnabled, requireCloud } from '../commercial-core.ts'
import { getCloudSessionToken } from '../prefs.ts'
import { ensureOfficialLegalAccepted } from '../../legal/reconsent.ts'
import { cloudCapLibraryRetired, cloudCapLoginRequired } from './errors.ts'
import type { CloudCapabilityProvider } from './types.ts'

/** Official no longer advertises live library / process-host product surfaces. */
const CAPABILITIES = [] as const

function assertLibraryOpen(): never {
  throw cloudCapLibraryRetired()
}

async function ensureSession(): Promise<void> {
  if (!isCloudEnabled()) throw cloudCapLoginRequired()
  requireCloud('sync')
  const token = getCloudSessionToken()
  if (!token) throw cloudCapLoginRequired()
  await ensureOfficialLegalAccepted('sync')
}

export const sepzokOfficialProvider: CloudCapabilityProvider = {
  id: 'sepzok-official',
  label: '随造',
  capabilities: CAPABILITIES,

  async ensureAuth() {
    await ensureSession()
  },

  async listApps() {
    await ensureSession()
    assertLibraryOpen()
  },

  async putApp(_input) {
    await ensureSession()
    assertLibraryOpen()
  },

  async getApp(_id) {
    await ensureSession()
    assertLibraryOpen()
  },

  async deleteApp(_id) {
    await ensureSession()
    assertLibraryOpen()
  },

  async listData(_packageKey) {
    await ensureSession()
    assertLibraryOpen()
  },

  async putData(_row) {
    await ensureSession()
    assertLibraryOpen()
  },

  async getData(_packageKey, _key) {
    await ensureSession()
    assertLibraryOpen()
  },

  async listProcesses() {
    await ensureSession()
    assertLibraryOpen()
  },

  async createProcess(_input) {
    await ensureSession()
    assertLibraryOpen()
  },

  async startProcess(_id) {
    await ensureSession()
    assertLibraryOpen()
  },

  async stopProcess(_id) {
    await ensureSession()
    assertLibraryOpen()
  },

  async processStatus(_id) {
    await ensureSession()
    assertLibraryOpen()
  },

  async admit(_processId) {
    await ensureSession()
    assertLibraryOpen()
  },

  async listNodes() {
    await ensureSession()
    assertLibraryOpen()
  },
}
