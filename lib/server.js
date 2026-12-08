'use strict';
/* PN4 web board server: serves the board page and the engine script.
 * The engine runs in the browser; this server only serves two static files. */

const http = require('http');
const fs = require('fs');
const path = require('path');

function createServer() {
  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const engineJs = fs.readFileSync(path.join(__dirname, 'chess.js'), 'utf8');
  return http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(indexHtml);
    } else if (url === '/chess.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      res.end(engineJs);
    } else if (url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, name: 'pn4' }));
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
    }
  });
}

function start(port) {
  const server = createServer();
  server.listen(port, () => {
    console.log(`PN4 web board: http://localhost:${port}`);
  });
  return server;
}

module.exports = { createServer, start };
