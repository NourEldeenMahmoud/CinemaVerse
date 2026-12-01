const target = process.env.CINEMAVERSE_DEV_API || 'http://localhost:5073';

module.exports = [
  { context: ['/api/**', '/uploads/**'], target, changeOrigin: true },
];
