const radixOneCopy = require('./radixOneCopy')

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Our AGENTS.md is written by hand. Without these two, `next dev` adds its own notes for AI tools to it, and a build
  // started by such a tool stops when Next has a security notice.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Phosphor ships every icon (in six weights) behind one index file. Without this, each
    // page compiles all ~4,500 of those modules to use a handful; with it, Next rewrites
    // `import { X } from '@phosphor-icons/react'` to load only the icons a file names.
    optimizePackageImports: ['@phosphor-icons/react'],
  },
  // No page uses next/image, so the server's picture resizer is off: /_next/image answers 404.
  images: { unoptimized: true },
  // A build without `--webpack` uses Next's other builder, Turbopack. This setting makes such a build stop with an error, so
  // never add a `turbopack` setting beside it (spec 0120).
  // Row 393: one copy of two Radix packages for the whole bundle (see radixOneCopy.js).
  webpack: (config) => {
    for (const [name, folder] of Object.entries(radixOneCopy)) {
      // `$` = only this exact name, not a path inside the package.
      config.resolve.alias[`${name}$`] = folder
    }
    return config
  },
}

module.exports = nextConfig
