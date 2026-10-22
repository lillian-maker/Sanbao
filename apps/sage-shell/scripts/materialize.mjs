import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { ensureSageDirectories, resolveSagePaths } from '../lib/profile/paths.js'
import { materializeProfile } from '../lib/profile/materialize.js'
import {
  compareArtifactSetDigest,
  readRecordedArtifactSetDigest,
} from '../lib/profile/artifact-set-recording.js'

const shellRoot = fileURLToPath(new URL('..', import.meta.url))
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url))
const root = process.env.SAGE_ROOT
const paths = resolveSagePaths({
  home: homedir(),
  ...(root === undefined ? {} : { root }),
})

await ensureSageDirectories(paths)
const profile = await materializeProfile({
  seedDir: `${shellRoot}seed`,
  shellRoot,
  paths,
})
process.stdout.write(`sage shell: profile ${profile.generation} ready at ${profile.profileDir}\n`)
process.stdout.write(`sage shell: host entry ${profile.hostEntry}\n`)

// The digest this root will report at boot must still be the one the shipped compatibility matrix
// was published against. Without this, a drifting install only shows up later as
// `matrix-pair-not-found` on a send — which is how the same failure was found four times.
//
// This warns rather than refusing: a developer root is not a shippable artifact, and blocking
// `materialize` would make the check something people route around. The packaging chain is where
// the same comparison refuses.
const recorded = readRecordedArtifactSetDigest(
  (relPath) => {
    try {
      return readFileSync(join(repoRoot, relPath), 'utf8')
    } catch {
      return null
    }
  },
)
if (recorded === undefined) {
  process.stdout.write(
    'sage shell: the compatibility recording is missing; the runtime pair cannot be checked\n',
  )
} else {
  const mismatch = compareArtifactSetDigest(profile.artifactSetDigest, recorded)
  if (mismatch === null) {
    process.stdout.write(`sage shell: runtime pair matches the recording (${profile.artifactSetDigest})\n`)
  } else {
    process.stdout.write(`sage shell: WARNING — ${mismatch}\n`)
  }
}
