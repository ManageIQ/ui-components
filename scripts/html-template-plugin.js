const fs = require('fs');
const path = require('path');
const webpack = require('webpack');

const PLUGIN_NAME = 'HtmlTemplatePlugin';

// Minimal replacement for html-webpack-plugin. Emits an HTML file from a template,
// replacing %TITLE% with the `title` option, injecting the stylesheet tags for the given
// chunks just before </head> and the script tags just before </body>.
//
// Options:
//   template  path to the template, relative to the webpack context
//   filename  output file name, relative to the output path (default: index.html)
//   chunks    names of the entry chunks whose js and css files are injected
//   title     value substituted for %TITLE% in the template
//
// Only the files of the named entry chunks are injected, which is all this project needs
// since it does not use splitChunks or runtimeChunk.
class HtmlTemplatePlugin {
  constructor(options = {}) {
    this.options = {filename: 'index.html', chunks: [], ...options};
  }

  apply(compiler) {
    const {template, filename, chunks, title} = this.options;
    const templatePath = path.resolve(compiler.context, template);

    compiler.hooks.thisCompilation.tap(PLUGIN_NAME, (compilation) => {
      compilation.hooks.processAssets.tap(
        {name: PLUGIN_NAME, stage: webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_INLINE},
        () => {
          compilation.fileDependencies.add(templatePath);

          const publicPath = compilation.getAssetPath(compilation.outputOptions.publicPath || '', {});
          const files = chunks.flatMap((name) => {
            const chunk = compilation.namedChunks.get(name);
            return chunk ? [...chunk.files] : [];
          });
          const styles = files.filter((file) => /\.css$/.test(file))
            .map((file) => `<link href="${publicPath}${file}" rel="stylesheet">`);
          const scripts = files.filter((file) => /\.js$/.test(file))
            .map((file) => `<script defer src="${publicPath}${file}"></script>`);

          const content = fs.readFileSync(templatePath, 'utf8');
          if (!content.includes('</head>') || !content.includes('</body>')) {
            throw new Error(`${PLUGIN_NAME}: ${templatePath} needs </head> and </body> to inject assets into`);
          }

          // Replacer functions keep `$` sequences in the values from being treated as patterns
          const html = content
            .replace(/%TITLE%/g, () => title || '')
            .replace('</head>', () => `${styles.join('')}</head>`)
            .replace('</body>', () => `${scripts.join('')}</body>`);

          compilation.emitAsset(filename, new webpack.sources.RawSource(html));
        }
      );
    });
  }
}

module.exports = HtmlTemplatePlugin;
