const { createRequire } = require('node:module');

const styleDirectory = '@hyalo/angular/styles/';
const stylesheet = 'node_modules/' + styleDirectory + 'hyalo.css';

function isHyaloStylesheet(style) {
  const input = typeof style === 'string' ? style : style.input;
  const path = input.replaceAll('\\', '/').replace(/^(\.\/)?(node_modules\/)?/, '');
  return path === styleDirectory + 'hyalo.css' || path === styleDirectory + 'hyalo-core.css';
}

function addStylesheet(options) {
  const styles = options.styles ?? [];
  if (!styles.some(isHyaloStylesheet)) {
    options.styles = [stylesheet, ...styles];
  }
}

function ngAdd({ project }) {
  // Resolve through the CLI so its dependencies can stay nested in isolated installs.
  const cliManifest = require.resolve('@angular/cli/package.json', {
    paths: [process.cwd(), require.main?.path ?? __dirname],
  });
  const requireFromCli = createRequire(cliManifest);
  const { updateWorkspace } = requireFromCli('@schematics/angular/utility');

  return updateWorkspace((workspace) => {
    const applications = [...workspace.projects].filter(
      ([, definition]) => definition.extensions.projectType === 'application',
    );
    if (project === undefined && applications.length !== 1) {
      throw new Error('Select an Angular application with --project.');
    }

    const [name, application] =
      project === undefined
        ? applications[0]
        : (applications.find(([name]) => name === project) ?? [project]);
    if (!application) {
      throw new Error('Project "' + name + '" is not an Angular application.');
    }

    const build = application.targets.get('build');
    if (!build) {
      throw new Error('Project "' + name + '" has no build target.');
    }

    build.options ??= {};
    addStylesheet(build.options);

    // A configuration with its own styles array replaces the base array.
    for (const options of Object.values(build.configurations ?? {})) {
      if (Array.isArray(options?.styles)) {
        addStylesheet(options);
      }
    }
  });
}

module.exports = { ngAdd };
