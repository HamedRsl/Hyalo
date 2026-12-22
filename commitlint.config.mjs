export default {
  extends: ['@commitlint/config-conventional'],
  // Accept tracker prefixes while keeping conventional commits from existing branches valid.
  parserPreset: {
    parserOpts: {
      headerPattern: /^(?:[A-Z][A-Z0-9]*-\d+ )?(\w+)(?:\(([^)]+)\))?!?: (.+)$/,
      headerCorrespondence: ['type', 'scope', 'subject'],
    },
  },
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'build',
        'chore',
        'ci',
        'docs',
        'feat',
        'feature',
        'fix',
        'perf',
        'refactor',
        'revert',
        'style',
        'test',
      ],
    ],
    'body-leading-blank': [0],
  },
};
