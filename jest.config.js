const nextJest = require('next/jest')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'node', // 使用 node 环境，因为配置测试不需要 DOM
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  testMatch: ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/__tests__/**',
  ],
  extensionsToTreatAsEsm: ['.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      useESM: true,
    }],
  },
  transformIgnorePatterns: [
    'node_modules/(?!(pdf-parse|detect-language|debug|p-limit|yocto-queue|remark|remark-html|unified|unist-util|mdast|micromark|decode-named-character-reference|character-entities|vfile|vfile-message|unist-util-stringify-position|unist-util-position|unist-util-visit|unist-util-is|unist-util-visit-parents|unist-util-filter|bail|extend|is-plain-obj|trough|escape-string-regexp|ccount)/)',
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^detect-language$': '<rootDir>/src/__mocks__/detect-language.ts',
    '^pdf-parse$': '<rootDir>/src/__mocks__/pdf-parse.ts',
  },
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(customJestConfig)
