const { join } = require('path');

/**
 * @type {import("puppeteer").Configuration}
 */
module.exports = {
  // Le decimos a Puppeteer que guarde Chrome dentro de la carpeta del proyecto
  // en lugar de una carpeta temporal del sistema que Render puede borrar.
  cacheDirectory: join(__dirname, '.cache', 'puppeteer'),
};