const VERSION = 1;
const COLORS = {
  light: {
    bg: '#eef1f4',
    surface1: '#ffffff',
    surface2: '#f6f8fa',
    surface3: '#e9edf1',
    surface4: '#dce2e8',
    ink: '#0f1a24',
    ink2: '#3b4856',
    ink3: '#596775',
    ink2Glass: '#2c3845',
    ink3Glass: '#45525f',
    primary: '#3a4cd0',
    primaryHover: '#3141b8',
    primaryInk: '#ffffff',
    success: '#12735a',
    warning: '#8f5400',
    danger: '#b93029',
    dangerInk: '#ffffff',
  },
  dark: {
    bg: '#0a0c11',
    surface1: '#13161d',
    surface2: '#1a1e26',
    surface3: '#222731',
    surface4: '#2c323e',
    ink: '#eef1f6',
    ink2: '#b9c2ce',
    ink3: '#8f99a8',
    ink2Glass: '#cdd4de',
    ink3Glass: '#a7b1be',
    primary: '#8e9cff',
    primaryHover: '#a5b0ff',
    primaryInk: '#0a0c11',
    success: '#4fd1a5',
    warning: '#f2b45a',
    danger: '#ff7a70',
    dangerInk: '#0a0c11',
  },
};
const TOKENS = {
  bg: 'bg',
  surface1: 'surface-1',
  surface2: 'surface-2',
  surface3: 'surface-3',
  surface4: 'surface-4',
  ink: 'ink',
  ink2: 'ink-2',
  ink3: 'ink-3',
  ink2Glass: 'ink-2-glass',
  ink3Glass: 'ink-3-glass',
  primary: 'primary',
  primaryHover: 'primary-hover',
  primaryInk: 'primary-ink',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  dangerInk: 'danger-ink',
  secondary: 'secondary',
  secondaryInk: 'secondary-ink',
};
const FONTS = {
  body: 'Inter, Vazirmatn, system-ui, sans-serif',
  display: 'Inter, Vazirmatn, system-ui, sans-serif',
  mono: 'JetBrains Mono, monospace',
  fa: 'Vazirmatn, Tahoma, sans-serif',
};
const RADII = { small: 8, medium: 14, large: 22, pill: 999 };
const fail = (message) => {
  throw new Error('Hyalo theme: ' + message);
};
function shape(value, keys, label) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value))
    fail(label + ' must be an object.');
  for (const key of Object.keys(value))
    if (!keys.includes(key)) fail('Unknown ' + label + ' key: ' + key);
  return value;
}
function color(value, label) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
    fail(label + ' must be #RRGGBB.');
  return value.toLowerCase();
}
function choice(value, options, label) {
  if (!options.includes(value)) fail(label + ' must be one of: ' + options.join(', '));
  return value;
}
function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function luminance(hex) {
  return rgb(hex)
    .map((v) => {
      const n = v / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    })
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function ratio(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function normalize(input) {
  const spec = shape(
    input,
    ['version', 'name', 'light', 'dark', 'typography', 'radius', 'density', 'material'],
    'specification',
  );
  if (spec.version !== VERSION) fail('Expected theme specification version 1.');
  const name = spec.name;
  if (typeof name !== 'string' || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) || name.length > 64)
    fail('name must be lowercase kebab-case (maximum 64 characters).');
  const result = { version: VERSION, name };
  for (const mode of ['light', 'dark']) {
    const overrides = shape(spec[mode], Object.keys(TOKENS), mode);
    const colors = { ...COLORS[mode], ...overrides };
    // A brand override must not retain an unrelated default hover color.
    if (overrides.primary && overrides.primary !== COLORS[mode].primary && !overrides.primaryHover)
      colors.primaryHover = overrides.primary;
    if (overrides.primary && overrides.primary !== COLORS[mode].primary && !overrides.primaryInk)
      colors.primaryInk =
        ratio(color(overrides.primary, mode + '.primary'), '#ffffff') >=
        ratio(color(overrides.primary, mode + '.primary'), '#000000')
          ? '#ffffff'
          : '#000000';
    // Defaults preserve the semantic secondary fallback even when no explicit brand is set.
    colors.secondary ??= colors.primary;
    colors.secondaryInk ??=
      colors.secondary === colors.primary
        ? colors.primaryInk
        : ratio(color(colors.secondary, mode + '.secondary'), '#ffffff') >=
            ratio(color(colors.secondary, mode + '.secondary'), '#000000')
          ? '#ffffff'
          : '#000000';
    result[mode] = Object.fromEntries(
      Object.keys(TOKENS).map((key) => [key, color(colors[key], mode + '.' + key)]),
    );
  }
  const fonts = { ...FONTS, ...shape(spec.typography, Object.keys(FONTS), 'typography') };
  result.typography = Object.fromEntries(
    Object.keys(FONTS).map((key) => {
      const value = fonts[key];
      // Deliberately allow font names, commas and spaces only. No CSS functions, URLs or escapes.
      if (
        typeof value !== 'string' ||
        !/^[\p{L}\p{N} ,-]+$/u.test(value) ||
        !value.trim() ||
        value.length > 160 ||
        value.split(',').some((name) => !name.trim())
      )
        fail('Invalid typography.' + key + ' font family list.');
      return [
        key,
        value
          .split(',')
          .map((name) => name.trim())
          .join(', '),
      ];
    }),
  );
  const radius = { ...RADII, ...shape(spec.radius, Object.keys(RADII), 'radius') };
  result.radius = Object.fromEntries(
    Object.keys(RADII).map((key) => {
      const value = radius[key];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 999)
        fail('radius.' + key + ' must be a number from 0 to 999 (px).');
      return [key, value];
    }),
  );
  result.density = choice(spec.density ?? 'comfortable', ['comfortable', 'compact'], 'density');
  result.material = choice(spec.material ?? 'glass', ['glass', 'solid'], 'material');
  return result;
}
function buildTheme(input) {
  const spec = normalize(input);
  const scope = "html:root[data-hy-custom-theme='" + spec.name + "']";
  const selector = scope + ',\n  ' + scope + ' .hy-theme-dark';
  const lines = [
    '/* Generated by Hyalo theme v1. Edit the JSON and regenerate. */',
    '@layer hy.tokens {',
    '  ' + selector + ' {',
  ];
  const emit = (key, value) => lines.push('    --hy-' + key + ': ' + value + ';');
  const modes = (format) =>
    'light-dark(' + format(spec.light, false) + ', ' + format(spec.dark, true) + ')';
  const alpha = (hex, opacity) => 'rgb(' + rgb(hex).join(' ') + ' / ' + opacity + ')';
  for (const [key, token] of Object.entries(TOKENS))
    emit(
      token,
      modes((colors) => colors[key]),
    );
  for (const name of ['primary', 'success', 'warning', 'danger'])
    emit(
      name + '-wash',
      modes((colors, dark) => alpha(colors[name], dark ? 0.16 : 0.12)),
    );
  emit(
    'line',
    modes((colors) => alpha(colors.ink, 0.12)),
  );
  emit(
    'line-strong',
    modes((colors, dark) => alpha(colors.ink, dark ? 0.26 : 0.24)),
  );
  emit(
    'glass-border',
    modes((colors, dark) => alpha(dark ? '#ffffff' : colors.ink, 0.08)),
  );
  for (const [key, value] of Object.entries(spec.typography)) emit('font-' + key, value);
  for (const [key, value] of Object.entries({
    s: spec.radius.small,
    m: spec.radius.medium,
    l: spec.radius.large,
    pill: spec.radius.pill,
  }))
    emit('radius-' + key, value + 'px');
  if (spec.density === 'compact')
    for (const [key, value] of [
      [2, 1],
      [3, 2],
      [4, 3],
      [6, 4],
    ])
      emit('density-space-' + key, 'var(--hy-space-' + value + ')');
  if (spec.material === 'solid') emit('field-bg', 'var(--hy-surface-1)');
  lines.push('  }');
  lines.push(
    '  ' + scope + ':is(:lang(fa), :lang(ar)),\n  ' + scope + ' :is(:lang(fa), :lang(ar)) {',
    '    --hy-font-body: var(--hy-font-fa);',
    '    --hy-font-display: var(--hy-font-fa);',
    '  }',
  );
  lines.push(
    '  @media (prefers-contrast: more) {',
    '    ' + scope + ',',
    '    ' + scope + ' .hy-theme-dark {',
    '      --hy-line: var(--hy-line-strong);',
    '      --hy-ink-3: var(--hy-ink-2);',
    '    }',
    '  }',
    '}',
  );
  if (spec.material === 'solid') {
    lines.push(
      '@layer hy.base {',
      '  :where(' + scope + ') .hy-glass {',
      '    --_fill: linear-gradient(var(--hy-surface-1), var(--hy-surface-1));',
      '    --hy-ink-2: inherit;',
      '    --hy-ink-3: inherit;',
      '    backdrop-filter: none;',
      '    -webkit-backdrop-filter: none;',
      '  }',
      '}',
    );
  }
  const warnings = [];
  for (const mode of ['light', 'dark']) {
    const colors = spec[mode];
    for (const [fg, bg] of [
      ['ink', 'bg'],
      ['ink', 'surface1'],
      ['ink2', 'surface1'],
      ['ink3', 'surface1'],
      ['primaryInk', 'primary'],
      ['secondaryInk', 'secondary'],
      ['dangerInk', 'danger'],
    ]) {
      const contrast = ratio(colors[fg], colors[bg]);
      if (contrast < 4.5)
        warnings.push(
          mode +
            ' ' +
            fg +
            '/' +
            bg +
            ': ' +
            contrast.toFixed(2) +
            ':1 (target 4.5:1 for normal text).',
        );
    }
  }
  return {
    spec,
    css: lines.join('\n') + '\n',
    json: JSON.stringify(spec, null, 2) + '\n',
    warnings,
  };
}
module.exports = { buildTheme };
