// next/jest wires up the same SWC transform, path aliases and CSS/asset stubs the
// Next build uses, so tests see modules exactly as the app does.
const nextJest = require('next/jest')
const radixOneCopy = require('./radixOneCopy')

const createJestConfig = nextJest({ dir: './' })

/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jest-environment-jsdom',
  // Two test processes, not Jest's default of 15 on a 16 thread machine: measured 2026-12-27 in adminweb, the default
  // used over twice the CPU and three times the memory. `--maxWorkers=N` still overrides it.
  maxWorkers: 2,
  // On disk: Jest's own choice is /tmp, which is emptied at every restart, so everything was compiled again.
  cacheDirectory: '<rootDir>/node_modules/.cache/jest',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Keep Next's build output and deps out of test discovery.
  testPathIgnorePatterns: ['<rootDir>/.next/', '<rootDir>/node_modules/'],
  // Row 393: the same one copy in tests (see radixOneCopy.js). `^...$` = the exact package name.
  moduleNameMapper: Object.fromEntries(
    Object.entries(radixOneCopy).map(([name, folder]) => [`^${name}$`, folder]),
  ),
}

module.exports = createJestConfig(config)
