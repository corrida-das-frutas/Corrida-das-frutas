const express = require('express');
const http = require('http');
const path = require('path');
const { WebSocketServer } = require('ws');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

const usuario = (process.env.TIKTOK_USER || '').replace('@', '').trim();
const PRESENTES = { 'white rose': 'rosa', 'rose': 'rosinha', 'finger heart': 'coracao', 'gg': 'turbo', 'doughnut': 'raio', 'galaxy': 'galaxia' };

const app = express();
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let status = usuario ? 'Esperando a live abrir' : 'Falta configurar TIKTOK_USER';
const enviar = (msg) => wss.clients.forEach((c) => c.readyState === 1 && c.send(JSON.stringify(msg)));
const avisar = (texto) => { status = texto; console.log(texto); enviar({ aviso: texto }); };
wss.on('connection', (c) => c.send(JSON.stringify({ aviso: status })));

const nomeDe = (u) => '@' + (u?.displayId || u?.uniqueId || u?.nickname || 'alguem');

const live = usuario ? new TikTokLiveConnection(usuario, {}) : null;
let tentando = false;
async function conectar() {
  if (!live || tentando || live.isConnected) return;
  tentando = true;
  try {
    await live.connect();
    avisar('Live conectada! Envie uma Rosa Branca');
  } catch (e) {
    avisar('Sem conexão com a live, tentando de novo');
    console.log(e.message);
  }
  tentando = false;
}

if (live) {
  live.on(WebcastEvent.LIKE, (d) => enviar({ tipo: 'curtida', nome: nomeDe(d.user) }));
  live.on(WebcastEvent.GIFT, (d) => {
    // presentes em sequência: conta só no final
    if (d.gift?.type === 1 && !d.repeatEnd) return;
    const nomePresente = String(d.gift?.name || '');
    const tipo = PRESENTES[nomePresente.toLowerCase()];
    if (tipo) enviar({ tipo, nome: nomeDe(d.user) });
    else enviar({ aviso: 'Presente sem efeito: ' + nomePresente });
  });
  live.on(ControlEvent.DISCONNECTED, () => avisar('A live desconectou, tentando de novo'));
  live.on(ControlEvent.ERROR, (e) => console.log('Erro:', e?.info || e));
  conectar();
  setInterval(conectar, 30000);
}

server.listen(process.env.PORT || 3000, () => console.log('Jogo no ar'));
