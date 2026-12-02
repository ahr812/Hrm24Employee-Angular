module.exports = { '/api/**': { target: 'http://127.0.0.1:8017', secure: false, changeOrigin: false, pathRewrite: { '^/api': '' } } };
