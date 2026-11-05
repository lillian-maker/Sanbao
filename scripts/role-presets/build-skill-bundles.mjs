#!/usr/bin/env node
// Forwarding entrypoint so both `scripts/experts/build-skill-bundles.mjs` and `scripts/role-presets/build-skill-bundles.mjs` work.
import { pathToFileURL } from 'node:url'
import { runCli } from '../experts/build-skill-bundles.mjs'
export * from '../experts/build-skill-bundles.mjs'

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli()
}
