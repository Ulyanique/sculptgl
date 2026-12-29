const CopyWebpackPlugin = require('copy-webpack-plugin');
const path = require('path');

module.exports = function (env) {
  env = env || {};

  const isRelease = Boolean(env.release || env.website);

  const config = {
    entry: './main.js',
    output: {
      library: 'sculptgl',
      libraryTarget: 'umd',
      // NOTE: `app/` also holds hand-written resources (css/, resources/,
      // worker/), so webpack must never clean this directory.
      path: path.resolve(__dirname, 'app'),
      filename: 'sculptgl.js',
      // webpack < 5.54 defaulted to md4, which OpenSSL 3 (Node >= 17)
      // refuses: ERR_OSSL_EVP_UNSUPPORTED. xxhash64 is built in since
      // webpack 5.54 and keeps the build working on modern Node.
      hashFunction: 'xxhash64'
    },
    resolve: {
      modules: [
        path.join(__dirname, 'src'),
        path.join(__dirname, 'lib'),
        path.join(__dirname, 'node_modules')
      ]
    },
    module: {
      rules: [{
        // webpack 5 native replacement for the deprecated raw-loader.
        test: /\.glsl$/,
        type: 'asset/source'
      }]
    },
    plugins: []
  };

  config.mode = isRelease ? 'production' : 'development';
  if (!isRelease) {
    config.devtool = 'eval-cheap-module-source-map';
  }

  let indexFile;
  if (env.release) {
    indexFile = 'tools/index.release.html';
  } else if (env.website) {
    indexFile = 'tools/index.website.html';
  } else {
    indexFile = 'tools/index.dev.html';
  }

  config.plugins.push(new CopyWebpackPlugin({
    patterns: [
      { from: 'tools/authSuccess.html', to: 'authSuccess.html' },
      { from: indexFile, to: 'index.html' }
    ]
  }));

  if (env.release) {
    config.module.rules.push({
      test: /\.js$/,
      use: [{
        loader: 'babel-loader',
        options: {
          presets: ['@babel/preset-env']
        }
      }]
    });
  }

  return config;
};
