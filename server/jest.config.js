module.exports = {
  testEnvironment: 'node',
  maxWorkers: 1,
  testTimeout: 15000,
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  globalSetup: '<rootDir>/tests/globalSetup.js',
};
