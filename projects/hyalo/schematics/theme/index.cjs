const { createRequire } = require('node:module');
const { buildTheme } = require('./generator.cjs');

function path(value, extension) {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 240 ||
    !value
      .split('/')
      .every((part) => /^[a-zA-Z0-9_.-]+$/.test(part) && part !== '.' && part !== '..') ||
    value.startsWith('/') ||
    value.split('/').some((part) => part.toLowerCase() === 'node_modules') ||
    value.split('/').some((part) => part.startsWith('.'))
  )
    throw new Error('Hyalo theme: expected a safe workspace-relative output/config path.');
  if (extension && !value.endsWith(extension))
    throw new Error('Hyalo theme: expected a ' + extension + ' path.');
  return value;
}
function wire(project, cssPath) {
  const cliManifest = require.resolve('@angular/cli/package.json', {
    paths: [process.cwd(), require.main?.path ?? __dirname],
  });
  const requireFromCli = createRequire(cliManifest);
  const { updateWorkspace } = requireFromCli('@schematics/angular/utility');
  return updateWorkspace((workspace) => {
    const apps = [...workspace.projects].filter(
      ([, p]) => p.extensions.projectType === 'application',
    );
    if (!project && apps.length !== 1)
      throw new Error('Select an Angular application with --project.');
    const [name, app] = project ? (apps.find(([name]) => name === project) ?? [project]) : apps[0];
    if (!app) throw new Error('Project "' + name + '" is not an Angular application.');
    const build = app.targets.get('build');
    if (!build) throw new Error('Project "' + name + '" has no build target.');
    const append = (options) => {
      const styles = options.styles ?? [];
      if (!Array.isArray(styles)) throw new Error('Expected build styles to be an array.');
      if (
        !styles.some(
          (style) =>
            (typeof style === 'string' ? style : style.input)?.replace(/^\.\//, '') === cssPath,
        )
      )
        options.styles = [...styles, cssPath];
    };
    build.options ??= {};
    append(build.options);
    for (const options of Object.values(build.configurations ?? {}))
      if (Array.isArray(options?.styles)) append(options);
  });
}
function theme(options) {
  return (tree, context) => {
    let source;
    if (options.config) {
      const file = path(options.config, '.json');
      const content = tree.read('/' + file);
      if (!content) throw new Error('Hyalo theme: config not found: ' + file);
      source = JSON.parse(content.toString('utf8'));
    } else {
      source = {
        version: 1,
        name: options.name ?? 'custom',
        light: { primary: options.lightPrimary ?? '#3a4cd0' },
        dark: { primary: options.darkPrimary ?? '#8e9cff' },
        density: options.density,
        material: options.material,
      };
    }
    const result = buildTheme(source);
    const directory = path(options.outputPath ?? 'src/themes');
    const cssPath = path(options.cssPath ?? directory + '/' + result.spec.name + '.css', '.css');
    const jsonPath = path(
      options.jsonPath ?? directory + '/' + result.spec.name + '.json',
      '.json',
    );
    if (options.config === jsonPath)
      throw new Error('Hyalo theme: config and generated JSON paths must be different.');
    for (const [name, content] of [
      [cssPath, result.css],
      [jsonPath, result.json],
    ]) {
      const existing = tree.read('/' + name);
      if (existing && existing.toString('utf8') !== content)
        throw new Error(
          'Hyalo theme: refusing to overwrite ' + name + '. Choose another output path.',
        );
    }
    for (const [name, content] of [
      [cssPath, result.css],
      [jsonPath, result.json],
    ])
      if (!tree.exists('/' + name)) tree.create('/' + name, content);
    for (const warning of result.warnings) context.logger.warn('Hyalo contrast: ' + warning);
    if (result.warnings.length)
      context.logger.warn(
        'Contrast checks are guidance only; verify real surfaces and interaction states.',
      );
    context.logger.info("Activate via data-hy-custom-theme='" + result.spec.name + "' on <html>.");
    return options.wire ? wire(options.project, cssPath)(tree, context) : tree;
  };
}
module.exports = { theme };
