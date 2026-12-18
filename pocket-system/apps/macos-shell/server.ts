/**
 * Run + store Open App host for the Mac Node stand-in.
 * No Studio surface. This process does not mount cross-device replica or LAN discovery.
 */
import { createMacosHost, holdMacosProcess, listenMacosHost } from './host.ts'

const started = createMacosHost(process.env)
holdMacosProcess(started.releaseLock)
listenMacosHost(started.host, started.releaseLock)
