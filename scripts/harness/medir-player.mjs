#!/usr/bin/env node
// Harness de medicao do Player (melhoria/player). Sobe o Player deste worktree em
// http://localhost:3011, entra numa sala LiveKit ISOLADA com 1, 2, 4 e 8 participantes
// fake (Chromium com camera e microfone falsos) e mede o layout em 1440 e 390.
//
// O QUE NAO TOCA: nenhuma escrita no Supabase. As rotas /token, /counts, /heartbeat e
// /leave do Player sao interceptadas no navegador (page.route) e respondidas aqui, com
// um token LiveKit mintado localmente para uma sala "harness-<runid>" que nao existe no
// banco. Assim nao ha linha em mentorados.study_presence, nem sessao ou sala de estudos
// criada, e nada aparece no mapa das Salas. O unico acesso ao Supabase e o login das contas
// mundo-teste-N@overlens-test.dev (Auth admin generateLink + verifyOtp), como em
// area-secreta-vila/scripts/mundo-teste/_cc/lib.mjs. Custo: alguns minutos de
// participante no projeto LiveKit Cloud da Overlens por rodada.
//
// Uso:
//   node scripts/harness/medir-player.mjs [--ns=1,2,4,8] [--vps=1440,390] [--modos=standalone,embed,standalone-camoff]
//        [--out=docs/melhoria/player/medicao-r1] [--url=http://localhost:3011] [--reconexao]
//        [--fala=30] [--tela=1] [--permanencia=0]
//   --url: se informado e respondendo, reaproveita o servidor (nao sobe nem encerra).
//   --fala=S: segundos de amostragem de fala alternada (LAY-03), em cenarios com N>=3; 0 desliga.
//   --tela=1: publica um canvas como ScreenShare e mede foco e volta (LAY-04); 0 desliga.
//   --permanencia=S: segundos extras na sala antes de sair, para medir o intervalo dos heartbeats.
//   --reconexao: room.simulateScenario('resume-reconnect' e 'full-reconnect') e mede aviso e volta (CTL-01).
//   Ver scripts/harness/README.md.
// Variaveis: PLAYER_ENV_FILE (default ../player-overlens/env.local), PLAYWRIGHT_FROM
// (package.json de um projeto com playwright; default area-secreta-vila).
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import os from 'node:os'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.split('=').slice(1).join('=') : d }
const flag = k => process.argv.includes(`--${k}`)
const NS = arg('ns', '1,2,4,8').split(',').map(Number)
const VPS = arg('vps', '1440,390').split(',').map(Number)
const MODOS = arg('modos', 'standalone,embed,standalone-camoff').split(',')
const OUT = path.resolve(ROOT, arg('out', 'docs/melhoria/player/medicao-r1'))
const PORT = 3011
const FALA_S = Number(arg('fala', '30'))
const TELA = arg('tela', '1') !== '0'
const PERMANENCIA_S = Number(arg('permanencia', '0'))
const BASE = arg('url', `http://localhost:${PORT}`)
const ENV_FILE = process.env.PLAYER_ENV_FILE ?? path.resolve(ROOT, '../player-overlens/env.local')
const PW_FROM = process.env.PLAYWRIGHT_FROM ?? path.resolve(ROOT, '../../membros/area-secreta-vila/package.json')
// origem da area-secreta (so no navegador, via route; o servidor real na 3003 nunca recebe a requisicao)
const HOST = 'http://localhost:3003/__harness_host'
const RUN = crypto.randomBytes(3).toString('hex')

const reqRoot = createRequire(path.join(ROOT, 'package.json'))
const reqPw = createRequire(PW_FROM)
const { chromium } = reqPw('playwright')
const { createClient } = reqRoot('@supabase/supabase-js')
const { AccessToken } = reqRoot('livekit-server-sdk')

const env = Object.fromEntries(fs.readFileSync(ENV_FILE, 'utf8').split('\n').filter(l => /^[A-Z_]+=/.test(l))
  .map(l => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')] }))
const dorme = ms => new Promise(r => setTimeout(r, ms))
fs.mkdirSync(path.join(OUT, 'capturas'), { recursive: true })

// fala sintetica (macOS: say + afconvert) para o detector de voz do LiveKit; o bipe padrao do
// Chromium nao conta como fala. Sem `say`, segue com o bipe e `falando` fica sempre 0.
// Um arquivo POR PAPEL, num ciclo de 10 s: o helper A fala em 0-5 s e o B em 5-10 s; o espectador
// e os demais helpers ficam mudos. O arquivo de captura falsa e flag do navegador, entao cada papel
// com fala roda em seu proprio Chromium (ver `navegadorDe`). Assim `falando` <= 1 e da para dizer
// QUEM fala (LAY-03).
function gerarFalas() {
  const aiff = path.join(os.tmpdir(), `harness-fala-${RUN}.aiff`), wav = path.join(os.tmpdir(), `harness-fala-${RUN}.wav`)
  const txt = 'Conversamos aqui sobre o que muda quando o ciclo pede outro gesto. Vamos olhar a missão com calma, uma parte de cada vez, e ver o que o seu negócio pede agora. '.repeat(4)
  const a = spawnSync('say', ['-v', 'Luciana', '-o', aiff, txt]); if (a.status !== 0) return null
  const b = spawnSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@48000', '-c', '1', aiff, wav]); if (b.status !== 0) return null
  const buf = fs.readFileSync(wav)
  let off = 12, pcm = null
  while (off + 8 <= buf.length) { const id = buf.toString('ascii', off, off + 4), sz = buf.readUInt32LE(off + 4); if (id === 'data') { pcm = buf.subarray(off + 8, off + 8 + sz); break } off += 8 + sz + (sz % 2) }
  if (!pcm) return null
  const SEG = 48000 * 2 * 5 // 5 s, 16 bit mono
  if (pcm.length < SEG) return null
  const fala = pcm.subarray(0, SEG), mudo = Buffer.alloc(SEG)
  const wavDe = (nome, data) => {
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16)
    h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(48000, 24); h.writeUInt32LE(96000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34)
    h.write('data', 36); h.writeUInt32LE(data.length, 40)
    const f = path.join(os.tmpdir(), `harness-fala-${RUN}-${nome}.wav`); fs.writeFileSync(f, Buffer.concat([h, data])); return f
  }
  return { A: wavDe('A', Buffer.concat([fala, mudo])), B: wavDe('B', Buffer.concat([mudo, fala])), mudo: wavDe('mudo', Buffer.concat([mudo, mudo])) }
}
const FALAS = gerarFalas()
// quem fala: helper de indice 0 (mundo-teste-2) e 1 (mundo-teste-3); o resto fica mudo
const PAPEL_DO_HELPER = i => (i === 0 ? 'A' : i === 1 ? 'B' : 'mudo')
const NOME_DO_HELPER = i => `Teste ${2 + i}`

// ---------- servidor ----------
let server = null
async function up(url) { try { const r = await fetch(url + '/encerrado'); return r.status < 500 } catch { return false } }
async function subirServidor() {
  if (await up(BASE)) { console.log('reaproveitando servidor em', BASE); return }
  if (arg('url')) throw new Error(`--url ${BASE} nao responde`)
  console.log('subindo next dev na porta', PORT)
  server = spawn('npx', ['next', 'dev', '--port', String(PORT)], {
    cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env, NEXT_PUBLIC_PLAYER_URL: BASE },
  })
  server.stdout.on('data', () => {}); server.stderr.on('data', () => {})
  const t = Date.now()
  while (Date.now() - t < 180000) { if (await up(BASE)) return; await dorme(1000) }
  throw new Error('servidor nao subiu em 180 s')
}
function pararServidor() { if (server) { try { process.kill(-server.pid, 'SIGTERM') } catch {} server = null } }

// ---------- contas de teste (so mundo-teste-N) ----------
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const sessoes = {}
async function sessao(n) {
  if (!(n >= 1 && n <= 8)) throw new Error('so contas mundo-teste-1..8')
  if (sessoes[n]) return sessoes[n]
  const email = `mundo-teste-${n}@overlens-test.dev`
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (error) throw new Error('generateLink ' + error.message)
  const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const v = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: data.properties.hashed_token })
  if (v.error) throw new Error('verifyOtp ' + v.error.message)
  return (sessoes[n] = v.data.session)
}

// ---------- sala fake (so no LiveKit) ----------
async function mint(userId, nome, roomName) {
  const t = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, { identity: userId, name: nome, ttl: 900 })
  t.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true, canUpdateOwnMetadata: true })
  return t.toJwt()
}
async function mockApis(ctx, { n, roomName, sid, rid }) {
  const s = await sessao(n)
  const room = { id: rid, name: 'Sala de teste do harness', anchor_prompt: 'Conversamos aqui sobre o que muda quando o ciclo pede outro gesto.', max_members: 20 }
  const log = { heartbeats: 0, leaves: 0, tokens: 0, hbT: [], leaveT: [], tokenT: [] }
  await ctx.route(/\/api\/sessions\/[^/]+\/rooms\/[^/]+\/token/, async route => {
    log.tokens++; log.tokenT.push(Date.now())
    const token = await mint(s.user.id, `Teste ${n}`, roomName)
    await route.fulfill({ json: { token, wsUrl: env.LIVEKIT_URL, roomName, anchorPrompt: room.anchor_prompt, expiresIn: 120 } })
  })
  await ctx.route(/\/api\/sessions\/[^/]+\/counts/, r => r.fulfill({ json: { allRooms: [room], initialCounts: [{ roomId: rid, count: 0 }] } }))
  await ctx.route(/\/api\/sessions\/[^/]+\/heartbeat/, r => { log.heartbeats++; log.hbT.push(Date.now()); return r.fulfill({ json: { ok: true } }) })
  await ctx.route(/\/api\/sessions\/[^/]+\/leave/, r => { log.leaves++; log.leaveT.push(Date.now()); return r.fulfill({ json: { ok: true } }) })
  return { s, room, log }
}

const INIT_PC = () => {
  const P = window.RTCPeerConnection
  window.__pcs = []
  const W = function (...a) { const pc = new P(...a); window.__pcs.push(pc); return pc }
  W.prototype = P.prototype
  Object.setPrototypeOf(W, P)
  window.RTCPeerConnection = W
}

// ---------- medicao (roda dentro do frame do Player) ----------
const MEDIR = ({ anchor }) => {
  const R = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }
  const inter = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const area = r => r.w * r.h
  const vw = innerWidth, vh = innerHeight
  const vpR = { x: 0, y: 0, w: vw, h: vh }
  const main = document.querySelector('main'); const mr = main ? R(main) : null
  const areaMain = mr ? inter(mr, vpR) : 0 // area de video visivel (main recortada pela viewport)
  const nomeDe = t => (t.querySelector('.lk-participant-name')?.textContent || '').trim()
  const tilesTodos = [...document.querySelectorAll('.lk-participant-tile')].filter(t => t.getBoundingClientRect().width > 0)
  const tiles = tilesTodos.map(t => {
    const r = R(t); const v = t.querySelector('video'); let crop = null, imagem = null
    if (v && v.videoWidth) {
      const rv = R(v), fit = getComputedStyle(v).objectFit
      const sc = fit === 'contain' || fit === 'scale-down' ? Math.min(rv.w / v.videoWidth, rv.h / v.videoHeight) : fit === 'fill' ? null : Math.max(rv.w / v.videoWidth, rv.h / v.videoHeight)
      if (sc == null) { crop = 0; imagem = rv.w * rv.h } else {
        const iw = v.videoWidth * sc, ih = v.videoHeight * sc, vis = Math.min(iw, rv.w) * Math.min(ih, rv.h)
        crop = +(1 - vis / (iw * ih)).toFixed(3); imagem = Math.round(vis)
      }
    }
    return { nome: nomeDe(t), ...r, local: t.getAttribute('data-lk-local-participant') === 'true', speaking: t.getAttribute('data-lk-speaking') === 'true',
      screen: t.getAttribute('data-lk-source') === 'screen_share', videoOk: !!(v && v.videoWidth), crop, imagem,
      naViewport: +(inter(r, vpR) / Math.max(1, area(r))).toFixed(2), areaNaMain: mr ? inter(r, mr) : 0 }
  })
  const local = tiles.find(t => t.local)
  const camTiles = tiles.filter(t => !t.screen)
  const bar = document.querySelector('button[title="Sair"]')?.parentElement
  // nome acessivel computado de forma simples: aria-label, aria-labelledby, title, texto, alt de imagem filha
  const nomeAcessivel = b => {
    const por = (b.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).map(id => (document.getElementById(id)?.textContent || '').trim()).join(' ').trim()
    return { ariaLabel: (b.getAttribute('aria-label') || '').trim(), labelledby: por, title: (b.getAttribute('title') || '').trim(),
      texto: (b.textContent || '').trim(), alt: (b.querySelector('img[alt]')?.getAttribute('alt') || '').trim() }
  }
  const botoes = bar ? [...bar.querySelectorAll('button')].map(b => {
    const n = nomeAcessivel(b)
    return { ...R(b), ...n, pressed: b.getAttribute('aria-pressed'), temNome: !!(n.ariaLabel || n.labelledby || n.title || n.texto || n.alt), soTitle: !!n.title && !(n.ariaLabel || n.labelledby || n.texto || n.alt) }
  }) : []
  const txt = document.body.innerText
  const gl = document.querySelector('.lk-grid-layout')
  const tela = tiles.find(t => t.screen)
  const cobTiles = camTiles.reduce((s, t) => s + t.areaNaMain, 0)
  const cobImg = camTiles.reduce((s, t) => s + (t.imagem ? Math.min(t.imagem, t.areaNaMain) : 0), 0)
  const crops = camTiles.map(t => t.crop).filter(x => x != null)
  const menor = camTiles.length ? camTiles.reduce((m, t) => (area(t) < area(m) ? t : m)) : null
  return {
    viewport: { vw, vh }, main: mr, dpr: devicePixelRatio,
    tiles: tiles.length, tilesComVideo: tiles.filter(t => t.videoOk).length,
    colunas: gl ? getComputedStyle(gl).gridTemplateColumns.split(' ').length : null,
    // foco = layout de foco do LiveKit OU uma tela compartilhada no palco (o layout do produto pode nao usar .lk-focus-layout)
    modoLayout: document.querySelector('.lk-focus-layout') || tela ? 'foco' : 'grade',
    autoVisualizacao: local ? { w: local.w, h: local.h, pctDaAreaDeVideo: areaMain ? +(local.areaNaMain / areaMain).toFixed(3) : null, crop: local.crop } : null,
    // menor tile por lado (LAY-02 pede w >= 160 e h >= 90), nao por area
    menorTile: camTiles.length ? { menorLargura: Math.min(...camTiles.map(t => t.w)), menorAltura: Math.min(...camTiles.map(t => t.h)),
      doMenorPorArea: { nome: menor.nome, w: menor.w, h: menor.h } } : null,
    cobertura: { tilesSobreMain: areaMain ? +(cobTiles / areaMain).toFixed(3) : null, imagemSobreMain: areaMain ? +(cobImg / areaMain).toFixed(3) : null },
    cropMedio: crops.length ? +(crops.reduce((a, b) => a + b, 0) / crops.length).toFixed(3) : null,
    piorCrop: crops.length ? Math.max(...crops) : null,
    tilesDetalhe: tiles.map(({ nome, w, h, x, y, local, speaking, screen, videoOk, crop, imagem, naViewport }) => ({ nome, w, h, x, y, local, speaking, screen, videoOk, crop, imagem, naViewport })),
    tela: tela ? { w: tela.w, h: tela.h, pctLarguraDaMain: mr ? +(tela.w / mr.w).toFixed(3) : null } : null,
    carrosselTiles: tela ? (document.querySelector('.lk-carousel') ? [...document.querySelectorAll('.lk-carousel .lk-participant-tile')].filter(t => t.getBoundingClientRect().width > 0).length : camTiles.filter(t => t.naViewport >= 0.9).length) : 0,
    falando: tiles.filter(t => t.speaking).length, falandoNomes: tiles.filter(t => t.speaking).map(t => t.nome),
    controles: {
      total: botoes.length, menorLado: botoes.length ? Math.min(...botoes.map(b => Math.min(b.w, b.h))) : null,
      abaixoDe44: botoes.filter(b => Math.min(b.w, b.h) < 44).length,
      semNomeAcessivel: botoes.filter(b => !b.temNome).length,
      semNomeLista: botoes.filter(b => !b.temNome).map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
      soComTitle: botoes.filter(b => b.soTitle).length,
      comAriaPressed: botoes.filter(b => b.pressed != null).length,
      transbordaHorizontal: botoes.some(b => b.x + b.w > vw || b.x < 0),
      altura: bar ? R(bar).h : null,
      botoes: botoes.map(b => ({ w: b.w, h: b.h, nome: b.ariaLabel || b.labelledby || b.title || b.texto || b.alt || null, pressed: b.pressed })),
    },
    rolagemHorizontal: document.documentElement.scrollWidth > vw + 1,
    // (o nome da sala dentro do iframe e do host; o criterio nao cobra mais, campo removido)
    promptVisivel: txt.includes(anchor.slice(0, 20)),
    reconectandoVisivel: /Tentando de novo/.test(txt),
    travessaoVisivel: /[—–]/.test(txt),
    fundoBody: getComputedStyle(document.body).backgroundColor,
    fonteBody: getComputedStyle(document.body).fontFamily.slice(0, 60),
    emIframe: window.self !== window.top,
  }
}

// estatisticas WebRTC recebidas em 2 amostras (5 s), com cada fluxo ligado ao tile em que aparece:
// inbound-rtp.trackIdentifier == id da MediaStreamTrack do <video> do tile (MID-01).
const STATS = async () => {
  const dpr = devicePixelRatio
  const tilePorTrack = {}
  for (const t of document.querySelectorAll('.lk-participant-tile')) {
    const v = t.querySelector('video'); const tr = v?.srcObject?.getVideoTracks?.()[0]; if (!tr) continue
    const r = t.getBoundingClientRect(); const vr = v.getBoundingClientRect()
    tilePorTrack[tr.id] = { nome: (t.querySelector('.lk-participant-name')?.textContent || '').trim(), tileW: Math.round(r.width), tileH: Math.round(r.height),
      videoW: Math.round(vr.width), tela: t.getAttribute('data-lk-source') === 'screen_share',
      naViewport: r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && r.width > 0 }
  }
  const snap = async () => {
    const out = { bytes: 0, flows: {} }
    for (const pc of window.__pcs ?? []) {
      let rep; try { rep = await pc.getStats() } catch { continue }
      rep.forEach(s => {
        if (s.type === 'inbound-rtp' && s.kind === 'video') {
          out.bytes += s.bytesReceived || 0
          out.flows[`${s.id}`] = { track: s.trackIdentifier, ssrc: s.ssrc, w: s.frameWidth, h: s.frameHeight, fps: Math.round(s.framesPerSecond || 0), perdidos: s.packetsLost || 0, bytes: s.bytesReceived || 0 }
        }
      })
    }
    return out
  }
  const a = await snap(); const t0 = performance.now(); await new Promise(r => setTimeout(r, 5000)); const b = await snap()
  const dt = (performance.now() - t0) / 1000
  const fluxos = Object.entries(b.flows).map(([id, f]) => {
    const tile = tilePorTrack[f.track] ?? null
    const kbps = Math.round(((f.bytes - (a.flows[id]?.bytes ?? f.bytes)) * 8) / dt / 1000)
    return { id, resolucao: `${f.w}x${f.h}@${f.fps}`, w: f.w, h: f.h, kbps, perdidos: f.perdidos,
      tile: tile && { nome: tile.nome, tileW: tile.tileW, tileH: tile.tileH, naViewport: tile.naViewport, tela: tile.tela },
      // razao: largura recebida / (largura do tile em pixels de dispositivo); MID-01 pede <= 1,5
      razaoLargura: tile && tile.tileW ? +(f.w / (tile.tileW * dpr)).toFixed(2) : null }
  })
  return {
    fluxosDeVideoRecebidos: fluxos.length, resolucoes: fluxos.map(f => f.resolucao),
    kbpsTotalRecebido: Math.round(((b.bytes - a.bytes) * 8) / dt / 1000),
    fluxos, semTile: fluxos.filter(f => !f.tile).length,
    foraDaVistaComBytes: fluxos.filter(f => (!f.tile || !f.tile.naViewport) && f.kbps > 5).length,
    maiorRazaoLargura: fluxos.some(f => f.razaoLargura != null) ? Math.max(...fluxos.map(f => f.razaoLargura ?? 0)) : null,
  }
}

// Fala alternada (LAY-03): amostra a ordem dos tiles e quem fala a cada 500 ms; mede o contraste do anel do falante
// contra o fundo ao redor do tile (nao contra o video).
const AMOSTRAR_FALA = async ({ ms }) => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return d }
  // fillStyle com cor que o canvas nao entende fica '#000'; cores modernas (oklch, color()) o Chromium aceita
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const contraste = (c1, c2) => { const a = lum(c1), b = lum(c2); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) }
  const fundoAoRedor = el => {
    for (let e = el.parentElement; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) return [c, getComputedStyle(e).backgroundColor, e.className?.toString().slice(0, 40) || e.tagName] }
    return [[255, 255, 255, 255], 'padrao (branco)', 'html']
  }
  const anelDe = t => {
    const cands = []
    for (const ps of [null, '::after', '::before']) {
      const cs = getComputedStyle(t, ps); if (ps && cs.content === 'none') continue
      const bw = parseFloat(cs.borderTopWidth) || 0
      if (bw > 0 && cs.borderTopStyle !== 'none') cands.push({ fonte: `${ps ?? 'tile'} border`, cor: cs.borderTopColor, largura: bw })
      const ow = parseFloat(cs.outlineWidth) || 0
      if (ow > 0 && cs.outlineStyle !== 'none') cands.push({ fonte: `${ps ?? 'tile'} outline`, cor: cs.outlineColor, largura: ow })
      const m = cs.boxShadow !== 'none' && cs.boxShadow.match(/(rgba?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|color\([^)]+\))\s+([-\d.]+px)\s+([-\d.]+px)\s+([-\d.]+px)?\s*([-\d.]+px)?/)
      if (m) cands.push({ fonte: `${ps ?? 'tile'} box-shadow`, cor: m[1], largura: parseFloat(m[5] ?? m[4] ?? '0') || 0 })
    }
    return cands
  }
  const amostras = []; let anel = null; let anelRepouso = null
  const t0 = performance.now()
  while (performance.now() - t0 < ms) {
    const ts = [...document.querySelectorAll('.lk-participant-tile')].filter(t => t.getBoundingClientRect().width > 0)
    const nomes = ts.map(t => (t.querySelector('.lk-participant-name')?.textContent || '').trim())
    const falando = ts.filter(t => t.getAttribute('data-lk-speaking') === 'true')
    if (!anelRepouso) { const rep = ts.find(t => t.getAttribute('data-lk-speaking') !== 'true' && !t.getAttribute('data-lk-source')?.includes('screen')); if (rep) anelRepouso = anelDe(rep) }
    if (!anel && falando.length) {
      const t = falando[0]; const cands = anelDe(t); const [bgC, bgStr, bgOnde] = fundoAoRedor(t)
      anel = { candidatos: cands.map(c => { const k = rgba(c.cor); const a = k[3] / 255; const mix = [0, 1, 2].map(i => Math.round(k[i] * a + bgC[i] * (1 - a))); return { ...c, contrasteComFundo: contraste(mix, bgC) } }), fundo: bgStr, fundoOnde: bgOnde, emRepouso: anelRepouso }
    }
    amostras.push({ t: Math.round(performance.now() - t0), ordem: nomes, falando: falando.map(t => (t.querySelector('.lk-participant-name')?.textContent || '').trim()) })
    await new Promise(r => setTimeout(r, 500))
  }
  return { amostras, anel }
}

// CTL-01: derruba a conexao por simulateScenario e mede aviso e volta, em ms desde a chamada
// A Room vem do gancho do produto (window.__playerRoom, so fora de producao) ou, sem ele, do Provider do
// RoomContext pela fibra do React. Nao exige mudanca em src/.
const RECONECTAR = async ({ cenario }) => {
  const ok = r => r && typeof r.simulateScenario === 'function'
  const achar = () => {
    if (ok(window.__playerRoom)) return window.__playerRoom
    const el = document.querySelector('.lk-participant-tile') || document.querySelector('main') || document.body
    const k = Object.keys(el).find(x => x.startsWith('__reactFiber$')); if (!k) return null
    for (let f = el[k]; f; f = f.return) { const p = f.memoizedProps; if (!p) continue; if (ok(p.value)) return p.value; if (ok(p.room)) return p.room }
    return null
  }
  const room = achar()
  if (!room) return { semRoom: true }
  const avisoTexto = () => /Tentando de novo/.test(document.body.innerText)
  const avisoStatus = () => [...document.querySelectorAll('[role="status"]')].some(e => /Tentando de novo/.test(e.textContent || ''))
  const t0 = performance.now(); const estados = []; let viu = false
  room.on('connectionStateChanged', s => { estados.push({ s, ms: Math.round(performance.now() - t0) }); if (s !== 'connected') viu = true })
  let tAviso = null, tVolta = null, roleStatus = false
  room.simulateScenario(cenario).catch(() => {})
  while (performance.now() - t0 < 40000) {
    if (tAviso == null && avisoTexto()) { tAviso = Math.round(performance.now() - t0); roleStatus = avisoStatus() }
    if (viu && room.state === 'connected' && !avisoTexto()) { tVolta = Math.round(performance.now() - t0); break }
    await new Promise(r => setTimeout(r, 50))
  }
  const videos = [...document.querySelectorAll('.lk-participant-tile video')].filter(v => v.videoWidth > 0).length
  return { cenario, msAteAviso: tAviso, avisoEmRoleStatus: roleStatus, msAteVoltar: tVolta, estados, videosAposVoltar: videos, estadoFinal: room.state }
}

// ---------- cenarios ----------
const shot = async (p, nome) => {
  for (const f of p.frames()) await f.addStyleTag({ content: 'nextjs-portal{display:none!important}' }).catch(() => {})
  const f = path.join('capturas', nome + '.png'); await p.screenshot({ path: path.join(OUT, f) }); return f }

async function novoContexto(browser, n, vp, ids, { viewer }) {
  const mobile = vp <= 500
  const ctx = await browser.newContext({
    viewport: viewer ? { width: vp, height: mobile ? 844 : 900 } : { width: 480, height: 360 },
    isMobile: viewer && mobile, hasTouch: viewer && mobile, deviceScaleFactor: 1, permissions: ['camera', 'microphone'],
  })
  const api = await mockApis(ctx, { n, ...ids })
  if (viewer) await ctx.addInitScript(INIT_PC)
  return { ctx, api }
}
const hashDe = s => `#at=${encodeURIComponent(s.access_token)}&rt=${encodeURIComponent(s.refresh_token)}`
const playerUrl = (ids, s, extra = '') => `${BASE}/s/${ids.sid}/r/${ids.rid}${extra}${hashDe(s)}`

async function entrarHelper(browser, n, ids) {
  const { ctx, api } = await novoContexto(browser, n, 480, ids, { viewer: false })
  await ctx.addInitScript(() => { try { sessionStorage.setItem('player-cam-on', 'true'); sessionStorage.setItem('player-mic-on', 'true') } catch {} })
  const p = await ctx.newPage()
  await p.goto(playerUrl(ids, api.s, '?skipPreview=1'), { waitUntil: 'domcontentloaded', timeout: 120000 })
  return { ctx, p }
}

// LAY-04: um participante publica um canvas como faixa ScreenShare pelo livekit-client (UMD do node_modules,
// servido por route numa origem que nunca chega a rede); nao depende de getDisplayMedia.
async function iniciarCompartilhamento(browser, ids) {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } })
  const origem = `${BASE}/__harness_share`
  await ctx.route(origem, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body><canvas id=c width=1280 height=720></canvas></body>' }))
  await ctx.route(origem + '.js', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.resolve(ROOT, 'node_modules/livekit-client/dist/livekit-client.umd.js')) }))
  const page = await ctx.newPage()
  await page.goto(origem); await page.addScriptTag({ url: origem + '.js' })
  const token = await mint(`harness-tela-${RUN}`, 'Tela de teste', ids.roomName)
  await page.evaluate(async ({ url, token }) => {
    const { Room, Track } = window.LivekitClient
    const c = document.getElementById('c'), g = c.getContext('2d'); let f = 0
    setInterval(() => { g.fillStyle = '#1d3557'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#f1faee'; g.font = '64px sans-serif'; g.fillText('Tela compartilhada ' + (f++), 60, 360) }, 66)
    const room = new Room(); await room.connect(url, token)
    const track = c.captureStream(15).getVideoTracks()[0]
    await room.localParticipant.publishTrack(track, { source: Track.Source.ScreenShare, name: 'tela', simulcast: false })
    window.__share = { room, track }
  }, { url: env.LIVEKIT_URL, token })
  return {
    async parar() { await page.evaluate(async () => { await window.__share.room.localParticipant.unpublishTrack(window.__share.track) }) },
    async fechar() { await page.evaluate(() => window.__share?.room.disconnect()).catch(() => {}); await ctx.close().catch(() => {}) },
  }
}

async function rodarCenario(browser, modo, vp, resultados, navegadorDe) {
  const roomName = `harness-${RUN}-${modo}-${vp}`
  const ids = { roomName, sid: crypto.randomUUID(), rid: crypto.randomUUID() }
  const { ctx, api } = await novoContexto(browser, 1, vp, ids, { viewer: true })
  const eventos = []
  const page = await ctx.newPage()
  const erros = []
  const urlsComToken = []
  page.on('crash', () => erros.push('PAGE CRASH')); page.on('close', () => erros.push('page close'))
  page.on('pageerror', e => erros.push('pageerror: ' + e.message.slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)) })
  page.on('request', r => { if (/[?&]at=/.test(r.url())) urlsComToken.push(r.url().replace(/at=[^&]+/, 'at=<jwt>')) })
  page.on('requestfailed', r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) erros.push(`requestfailed ${r.url().slice(0, 90)} ${r.failure()?.errorText}`) })
  let frame = page
  const t0 = Date.now()
  if (modo.startsWith('embed')) {
    await ctx.route(HOST + '**', r => r.fulfill({ contentType: 'text/html', body:
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;background:#000"><script>window.__msgs=[];addEventListener('message',e=>{if(e.data&&e.data.type)window.__msgs.push({t:Date.now(),...e.data})})</script>` +
      `<iframe id=pl allow="camera; microphone; display-capture" style="border:0;width:100vw;height:100vh" src="${playerUrl(ids, api.s)}"></iframe></body></html>` }))
    await page.goto(HOST)
    await page.waitForSelector('#pl')
    frame = await (await page.$('#pl')).contentFrame()
  } else {
    await page.goto(playerUrl(ids, api.s), { waitUntil: 'domcontentloaded', timeout: 120000 })
  }
  const helpers = []
  try {
    await frame.waitForSelector('button:has-text("Entrar na sala")', { timeout: 90000 }).catch(async e => { await shot(page, `${modo}-${vp}-falha`).catch(() => {}); console.error('frame url:', frame.url(), '| erros:', erros.slice(0, 5)); throw e })
    await dorme(1500)
    const prefix = `${modo}-${vp}`
    // camera e microfone do espectador: ligados no preview, exceto no cenario *-camoff
    if (!modo.includes('camoff')) {
      await frame.click('button[title="Ligar câmera"]').catch(() => {})
      await frame.click('button[title="Ativar microfone"]').catch(() => {})
      await dorme(1500)
    }
    const preview = await shot(page, `${prefix}-preview`)
    const previewMsLoad = Date.now() - t0
    const tClick = Date.now()
    await frame.click('button:has-text("Entrar na sala")')
    await frame.waitForSelector('.lk-participant-tile', { timeout: 60000 })
    const res = { modo, vp, preview, previewMsLoad, msCliqueAteTile: Date.now() - tClick, passos: [], tokenCalls: api.log.tokens }
    resultados.push(res) // entra cedo: se um bloco opcional falhar, o que ja foi medido nao se perde
    let nHelpers = 0
    for (const N of NS) {
      if ((modo.startsWith('embed') || modo.includes('camoff')) && N > 2) continue
      while (nHelpers < N - 1) {
        helpers.push(await entrarHelper(navegadorDe(PAPEL_DO_HELPER(nHelpers)), 2 + nHelpers, ids)); nHelpers++
        await dorme(400)
      }
      const t1 = Date.now()
      for (let i = 0; i < 60; i++) {
        const c = await frame.evaluate(() => [...document.querySelectorAll('.lk-participant-tile')].filter(t => t.getBoundingClientRect().width > 0).length)
        const v = await frame.evaluate(() => [...document.querySelectorAll('.lk-participant-tile video')].filter(v => v.videoWidth > 0).length)
        if (c >= N && v >= N - (modo.includes('camoff') ? 1 : 0)) break
        await dorme(500)
      }
      const msAteVerTodos = Date.now() - t1
      await dorme(3500) // assenta o layout e deixa o falante ativo aparecer
      const m = await frame.evaluate(MEDIR, { anchor: 'Conversamos aqui sobre o que muda quando o ciclo pede outro gesto.' })
      const stats = await frame.evaluate(STATS)
      const captura = await shot(page, `${prefix}-n${N}`)
      res.passos.push({ N, msAteVerTodos, captura, ...m, stats })
      console.log(`${prefix} N=${N}: tiles=${m.tiles} auto=${m.autoVisualizacao?.pctDaAreaDeVideo} cols=${m.colunas} kbps=${stats.kbpsTotalRecebido} maiorRazao=${stats.maiorRazaoLargura} menor=${m.menorTile?.menorLargura}x${m.menorTile?.menorAltura} cob=${m.cobertura.tilesSobreMain}`)
    }
    // LAY-03: fala alternada entre 2 helpers (A e B), com 3+ pessoas na sala
    if (FALA_S > 0 && FALAS && nHelpers >= 2) {
      const { amostras, anel } = await frame.evaluate(AMOSTRAR_FALA, { ms: FALA_S * 1000 })
      const quemFala = [...new Set(amostras.flatMap(a => a.falando))]
      let mudancas = 0; const idxMud = []
      for (let i = 1; i < amostras.length; i++) if (amostras[i].ordem.join('|') !== amostras[i - 1].ordem.join('|')) { mudancas++; idxMud.push(amostras[i].t) }
      // maior numero de mudancas de ordem em qualquer janela de 10 s
      const maxJanela10s = idxMud.reduce((m, t) => Math.max(m, idxMud.filter(u => u >= t && u < t + 10000).length), 0)
      const presenca = {}
      for (const i of [0, 1]) { const n = NOME_DO_HELPER(i); presenca[n] = { naTela: +(amostras.filter(a => a.ordem.includes(n)).length / amostras.length).toFixed(2), falouVisto: amostras.filter(a => a.falando.includes(n)).length } }
      res.fala = { segundos: FALA_S, amostras: amostras.length, quemFalou: quemFala, maxFalandoJuntos: Math.max(...amostras.map(a => a.falando.length)),
        mudancasDeOrdem: mudancas, maxMudancasEm10s: maxJanela10s, presenca, anel, ordemFinal: amostras.at(-1)?.ordem }
      console.log(`${prefix} fala: falou=${quemFala.join(',')} mud10s=${maxJanela10s} anel=${anel?.candidatos?.map(c => c.contrasteComFundo).join('/')}`)
    }
    // LAY-04: compartilhamento de tela por canvas (so standalone; no embed N fica <= 2)
    if (TELA && !modo.startsWith('embed') && !modo.includes('camoff')) {
      let share = null
      try {
        share = await iniciarCompartilhamento(navegadorDe('mudo'), ids)
        let foco = false; for (let i = 0; i < 100; i++) { if (await frame.evaluate(() => !!document.querySelector('[data-lk-source="screen_share"] video'))) { foco = true; break } await dorme(200) }
        await dorme(2500)
        const durante = await frame.evaluate(MEDIR, { anchor: 'x' })
        await shot(page, `${prefix}-tela`)
        const antesTiles = durante.tiles
        await share.parar(); const tP = Date.now(); let volta = -1
        for (let i = 0; i < 200; i++) { if (await frame.evaluate(() => !document.querySelector('[data-lk-source="screen_share"]'))) { volta = Date.now() - tP; break } await dorme(50) }
        await dorme(500)
        const depois = await frame.evaluate(MEDIR, { anchor: 'x' })
        res.tela = { apareceu: foco, modoDuranteTela: durante.modoLayout, tela: durante.tela, carrosselTiles: durante.carrosselTiles, tilesDurante: antesTiles,
          msParaVoltarAGrade: volta, modoDepois: depois.modoLayout, tilesDepois: depois.tiles, telaFantasma: depois.tela != null }
        console.log(`${prefix} tela: foco=${foco} pct=${durante.tela?.pctLarguraDaMain} carrossel=${durante.carrosselTiles} volta=${volta}ms`)
      } catch (e) { res.tela = { falha: e.message.slice(0, 200) } } finally { await share?.fechar() }
    }
    // chat: abre e ve se aparece o painel
    await frame.click('button[title="Chat"]').catch(() => {})
    await dorme(500)
    res.chat = await frame.evaluate(() => { const a = document.querySelector('aside[aria-label="Chat da sala"]'); const r = a?.getBoundingClientRect(); return { painelVisivel: !!(r && r.width > 0), largura: r ? Math.round(r.width) : 0 } })
    await shot(page, `${prefix}-chat-aberto`)
    await frame.click('button[title="Chat"]').catch(() => {})
    // CTL-01: queda por room.simulateScenario (setOffline do Chromium nao derruba o WebRTC), em qualquer modo
    if (flag('reconexao')) {
      res.reconexao = []
      for (const cenario of ['resume-reconnect', 'full-reconnect']) {
        const r = await frame.evaluate(RECONECTAR, { cenario }).catch(e => ({ cenario, falha: e.message.slice(0, 160) }))
        if (r.falha) { res.reconexao.push(r); break }
        if (!r.semRoom) await shot(page, `${prefix}-reconexao-${cenario}`).catch(() => {})
        res.reconexao.push(r); console.log(`${prefix} ${cenario}: aviso=${r.msAteAviso}ms status=${r.avisoEmRoleStatus} volta=${r.msAteVoltar}ms${r.semRoom ? ' (Room nao achada)' : ''}`)
        await dorme(1500)
      }
    }
    // permanencia extra para medir o intervalo dos heartbeats (SEG-02)
    if (PERMANENCIA_S > 0) await dorme(PERMANENCIA_S * 1000)
    // saida: tempo ate o host saber (embed) e chamadas ao /leave
    if (modo.startsWith('embed')) {
      const tS = Date.now()
      await frame.click('button[title="Sair"]')
      await dorme(1500)
      const msgs = await page.evaluate(() => window.__msgs)
      res.mensagensDoHost = msgs.map(m => ({ tipo: m.type, intentional: m.intentional, msDepoisDoClique: m.t - tS }))
      res.leaveChamado = api.log.leaves
    }
    res.hashLimpoNoIframe = await frame.evaluate(() => window.location.hash === '')
    await page.close({ runBeforeUnload: true }).catch(() => {}); await dorme(500)
    res.urlsComToken = urlsComToken
    res.erros = erros.slice(0, 15)
    res.heartbeats = api.log.heartbeats
    const hb = api.log.hbT, tk = api.log.tokenT[0]
    res.heartbeat = { n: hb.length, primeiroAposTokenS: hb.length && tk ? +((hb[0] - tk) / 1000).toFixed(1) : null,
      intervalosS: hb.slice(1).map((t, i) => +((t - hb[i]) / 1000).toFixed(1)), permanenciaS: tk ? +(((api.log.leaveT[0] ?? Date.now()) - tk) / 1000).toFixed(1) : null }
  } catch (e) {
    const r = resultados.find(x => x.modo === modo && x.vp === vp); if (r) r.falha = e.message; else throw e
    console.error('falhou', modo, vp, e.message)
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {})
    await ctx.close().catch(() => {})
  }
}

// ---------- main ----------
const resultados = []
const ARGS = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights']
// um Chromium por papel de audio (a captura falsa e flag do navegador): 'mudo' (espectador e demais helpers), 'A', 'B'
const navegadores = {}
const lanca = async papel => chromium.launch({ headless: true, args: [...ARGS, ...(FALAS ? [`--use-file-for-fake-audio-capture=${FALAS[papel]}`] : [])] })
const precisaFala = FALAS && FALA_S > 0 && NS.some(n => n >= 3)
let navegadorDe
try {
  await subirServidor()
  navegadores.mudo = await lanca('mudo')
  if (precisaFala) { navegadores.A = await lanca('A'); navegadores.B = await lanca('B') }
  navegadorDe = papel => navegadores[papel] ?? navegadores.mudo
  for (const modo of MODOS) for (const vp of VPS) {
    console.log(`== ${modo} ${vp}px`)
    try { await rodarCenario(navegadores.mudo, modo, vp, resultados, navegadorDe) } catch (e) { console.error('falhou', modo, vp, e.message); resultados.push({ modo, vp, falha: e.message }) }
  }
} finally {
  fs.writeFileSync(path.join(OUT, 'medicao.json'), JSON.stringify({ run: RUN, quando: new Date().toISOString(), fala: !!FALAS, resultados }, null, 2))
  for (const b of Object.values(navegadores)) await b.close().catch(() => {})
  pararServidor()
  console.log('salvo em', path.join(OUT, 'medicao.json'))
}
process.exit(0)
