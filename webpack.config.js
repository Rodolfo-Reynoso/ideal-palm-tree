const path = require('path');
const HTMLWebpackPlugin = require('html-webpack-plugin');

module.exports = {
    entry: './src/js/index.js',
    output: {
        filename: 'bundle.js',
        path: path.resolve(__dirname, 'dist'),
        publicPath: '',
    },
    module: {
        rules: [
            { test: /\.s[ac]ss$/, use: ['style-loader', 'css-loader', 'sass-loader'] },
            { test: /\.css$/, use: ['style-loader', 'css-loader'] },
            { test: /LICENSE$/, type: 'asset/source' },
            { test: /\.(svg|woff2?)$/, type: 'asset/resource' },
        ],
    },
    mode: 'development',
    devServer: {
        port: 8081,
        static: false,
        proxy: { '/api': { target: 'http://127.0.0.1:8080', changeOrigin: false } },
    },
    plugins: [new HTMLWebpackPlugin({ template: 'src/template.html' })],
};
