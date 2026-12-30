# Contributing

Create a branch from master and open a pull request on GitHub. Describe the change, testing and limitations.

Use Node.js 24 and Yarn 1.22.22. Run yarn install --frozen-lockfile, yarn typecheck, yarn test:ci and yarn dist:win. Actions uploads a Windows x64 archive after successful checks.

Preserve the CC0 license and original project attribution. Keep generated builds, credentials and bundled drivers out of Git. Power management changes should retain validation, original settings and rollback.

Describe Linux testing separately. The current workflow runs on Windows.
