const path = require('path');
const HTMLWebpackPlugin = require('html-webpack-plugin');

module.exports = {
    entry: './src/js/index.js',
    output: {
        filename: '[contenthash].js',
        path: path.resolve(__dirname, 'dist'),
        clean: true,
        publicPath: '',
    },
    module: {
        rules: [
            { test: /\.s[ac]ss$/, use: ['style-loader', 'css-loader', 'sass-loader'] },
            { test: /\.css$/, use: ['style-loader', 'css-loader'] },
            { test: /LICENSE$/, type: 'asset/source' },
            { test: /\.(svg|woff2?|mp3)$/, type: 'asset/resource' },
        ],
    },
    // The score is fetched on demand after a player starts Story with music on.
    performance: { assetFilter: filename => !filename.endsWith('.mp3') },
    mode: 'development',
    devServer: {
        port: 8081,
        static: false,
        proxy: { '/api': { target: 'http://127.0.0.1:8080', changeOrigin: false } },
    },
    plugins: [new HTMLWebpackPlugin({ template: 'src/template.html', inject: false })],
};
