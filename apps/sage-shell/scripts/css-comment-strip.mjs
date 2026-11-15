/**
 * Build-time removal of CSS comments from the desktop style sheets.
 *
 * The sheets are TypeScript template strings, so a CSS comment is part of a string literal and
 * the minifier keeps it: about 7 KB of rationale shipped in every renderer bundle, against a byte
 * budget with a 2.5 KB margin (paper-tiger census, Wave 51-54). The comments stay in the source —
 * they say why a rule exists — and are dropped only from what the bundler reads.
 *
 * Only a comment that starts its own line is removed. Every comment in the sheets has that
 * shape; a slash-star inside a declaration value is left alone.
 */
import { readFile } from 'node:fs/promises'

// esbuild compiles this filter as a Go regular expression, which rejects the `u` flag.
const STYLE_SHEET = /[\\/]product[\\/]app[\\/]desktop[\\/]styles(?:-[a-z]+)?\.ts$/
const LINE_COMMENT = /^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\r?\n/gmu

export function stripCssComments(source) {
  return source.replace(LINE_COMMENT, '')
}

export function cssCommentStripPlugin() {
  return {
    name: 'sage-css-comment-strip',
    setup(build) {
      build.onLoad({ filter: STYLE_SHEET }, async (args) => ({
        contents: stripCssComments(await readFile(args.path, 'utf8')),
        loader: 'ts',
      }))
    },
  }
}
