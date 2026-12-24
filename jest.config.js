// next/jest wires up the same SWC transform, path aliases and CSS/asset stubs the
// Next build uses, so tests see modules exactly as the app does.
const nextJest = require('next/jest')
const radixOneCopy = require('./radixOneCopy')

const createJestConfig = nextJest({ dir: './' })

/** @type {import('jest').Config} */
const config = {
  testEnvironment: 'jest-environment-jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // Keep Next's build output and deps out of test discovery.
  testPathIgnorePatterns: ['<rootDir>/.next/', '<rootDir>/node_modules/'],
  // Row 393: the same one copy in tests (see radixOneCopy.js). `^...$` = the exact package name.
  moduleNameMapper: Object.fromEntries(
    Object.entries(radixOneCopy).map(([name, folder]) => [`^${name}$`, folder]),
  ),
}

module.exports = createJestConfig(config)
