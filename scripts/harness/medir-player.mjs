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
//        [--out=docs/melhoria/player/medicao-r0] [--url=http://localhost:3011] [--reconexao]
//   --url: se informado e respondendo, reaproveita o servidor (nao sobe nem encerra).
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
const OUT = path.resolve(ROOT, arg('out', 'docs/melhoria/player/medicao-r0'))
const PORT = 3011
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
function gerarFala() {
  const aiff = path.join(os.tmpdir(), `harness-fala-${RUN}.aiff`), wav = path.join(os.tmpdir(), `harness-fala-${RUN}.wav`)
  const txt = 'Conversamos aqui sobre o que muda quando o ciclo pede outro gesto. Vamos olhar a missão com calma, uma parte de cada vez, e ver o que o seu negócio pede agora. '.repeat(4)
  const a = spawnSync('say', ['-v', 'Luciana', '-o', aiff, txt]); if (a.status !== 0) return null
  const b = spawnSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16@48000', '-c', '1', aiff, wav]); return b.status === 0 ? wav : null
}
const FALA = gerarFala()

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
  const log = { heartbeats: 0, leaves: 0, tokens: 0 }
  await ctx.route(/\/api\/sessions\/[^/]+\/rooms\/[^/]+\/token/, async route => {
    log.tokens++
    const token = await mint(s.user.id, `Teste ${n}`, roomName)
    await route.fulfill({ json: { token, wsUrl: env.LIVEKIT_URL, roomName, anchorPrompt: room.anchor_prompt, expiresIn: 120 } })
  })
  await ctx.route(/\/api\/sessions\/[^/]+\/counts/, r => r.fulfill({ json: { allRooms: [room], initialCounts: [{ roomId: rid, count: 0 }] } }))
  await ctx.route(/\/api\/sessions\/[^/]+\/heartbeat/, r => { log.heartbeats++; return r.fulfill({ json: { ok: true } }) })
  await ctx.route(/\/api\/sessions\/[^/]+\/leave/, r => { log.leaves++; return r.fulfill({ json: { ok: true } }) })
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
const MEDIR = ({ roomName, anchor }) => {
  const R = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }
  const vw = innerWidth, vh = innerHeight
  const main = document.querySelector('main'); const mr = main ? R(main) : null
  const tiles = [...document.querySelectorAll('.lk-participant-tile')].filter(t => t.getBoundingClientRect().width > 0).map(t => {
    const r = R(t); const v = t.querySelector('video'); let crop = null
    if (v && v.videoWidth) { const sc = Math.max(r.w / v.videoWidth, r.h / v.videoHeight); crop = +(1 - (r.w * r.h) / (v.videoWidth * sc * v.videoHeight * sc)).toFixed(3) }
    return { ...r, local: t.getAttribute('data-lk-local-participant') === 'true', speaking: t.getAttribute('data-lk-speaking') === 'true',
      screen: t.getAttribute('data-lk-source') === 'screen_share', videoOk: !!(v && v.videoWidth), crop }
  })
  const local = tiles.find(t => t.local)
  const area = r => r.w * r.h
  const bar = document.querySelector('button[title="Sair"]')?.parentElement
  const botoes = bar ? [...bar.querySelectorAll('button')].map(b => {
    const r = R(b); return { ...r, aria: b.getAttribute('aria-label'), title: b.getAttribute('title'), texto: (b.textContent || '').trim() }
  }) : []
  const txt = document.body.innerText
  const gl = document.querySelector('.lk-grid-layout')
  return {
    viewport: { vw, vh }, main: mr,
    tiles: tiles.length, tilesComVideo: tiles.filter(t => t.videoOk).length,
    colunas: gl ? getComputedStyle(gl).gridTemplateColumns.split(' ').length : null,
    modoLayout: document.querySelector('.lk-focus-layout') ? 'foco' : 'grade',
    autoVisualizacao: local ? { w: local.w, h: local.h, pctDaAreaDeVideo: mr ? +(area(local) / area(mr)).toFixed(3) : null, crop: local.crop } : null,
    menorTile: tiles.length ? Math.min(...tiles.map(area)) : null,
    cropMedio: (() => { const c = tiles.map(t => t.crop).filter(x => x != null); return c.length ? +(c.reduce((a, b) => a + b, 0) / c.length).toFixed(3) : null })(),
    falando: tiles.filter(t => t.speaking).length,
    controles: {
      total: botoes.length, menorLado: botoes.length ? Math.min(...botoes.map(b => Math.min(b.w, b.h))) : null,
      abaixoDe44: botoes.filter(b => Math.min(b.w, b.h) < 44).length,
      semNomeAcessivel: botoes.filter(b => !b.aria && !b.texto).length,
      soComTitle: botoes.filter(b => !b.aria && !b.texto && b.title).length,
      transbordaHorizontal: botoes.some(b => b.x + b.w > vw || b.x < 0),
      altura: bar ? R(bar).h : null,
    },
    rolagemHorizontal: document.documentElement.scrollWidth > vw + 1,
    nomeDaSalaVisivel: txt.includes(roomName), promptVisivel: txt.includes(anchor.slice(0, 20)),
    reconectandoVisivel: /Tentando de novo/.test(txt),
    travessaoVisivel: /[—–]/.test(txt),
    fundoBody: getComputedStyle(document.body).backgroundColor,
    fonteBody: getComputedStyle(document.body).fontFamily.slice(0, 60),
    emIframe: window.self !== window.top,
  }
}

// estatisticas WebRTC recebidas (resolucao, fps, kbps) em 2 amostras
const STATS = async () => {
  const snap = async () => {
    const out = { bytes: 0, flows: [] }
    for (const pc of window.__pcs ?? []) {
      let rep; try { rep = await pc.getStats() } catch { continue }
      rep.forEach(s => {
        if (s.type === 'inbound-rtp' && s.kind === 'video') { out.bytes += s.bytesReceived || 0; out.flows.push({ id: s.id, w: s.frameWidth, h: s.frameHeight, fps: Math.round(s.framesPerSecond || 0), perdidos: s.packetsLost || 0 }) }
      })
    }
    return out
  }
  const a = await snap(); const t0 = performance.now(); await new Promise(r => setTimeout(r, 3000)); const b = await snap()
  const dt = (performance.now() - t0) / 1000
  return { fluxosDeVideoRecebidos: b.flows.length, resolucoes: b.flows.map(f => `${f.w}x${f.h}@${f.fps}`), kbpsTotalRecebido: Math.round(((b.bytes - a.bytes) * 8) / dt / 1000) }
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

async function rodarCenario(browser, modo, vp, resultados) {
  const roomName = `harness-${RUN}-${modo}-${vp}`
  const ids = { roomName, sid: crypto.randomUUID(), rid: crypto.randomUUID() }
  const { ctx, api } = await novoContexto(browser, 1, vp, ids, { viewer: true })
  const eventos = []
  const page = await ctx.newPage()
  const erros = []
  const urlsComToken = []
  page.on('pageerror', e => erros.push('pageerror: ' + e.message.slice(0, 300)))
  page.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)) })
  page.on('request', r => { if (/[?&]at=/.test(r.url())) urlsComToken.push(r.url().replace(/at=[^&]+/, 'at=<jwt>')) })
  page.on('requestfailed', r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) erros.push(`requestfailed ${r.url().slice(0, 90)} ${r.failure()?.errorText}`) })
  let frame = page
  const t0 = Date.now()
  if (modo.startsWith('embed')) {
    await ctx.route(HOST + '**', r => r.fulfill({ contentType: 'text/html', body:
      `<!doctype html><body style="margin:0;background:#000"><script>window.__msgs=[];addEventListener('message',e=>{if(e.data&&e.data.type)window.__msgs.push({t:Date.now(),...e.data})})</script>` +
      `<iframe id=pl allow="camera; microphone; display-capture" style="border:0;width:100vw;height:100vh" src="${playerUrl(ids, api.s)}"></iframe></body>` }))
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
    let nHelpers = 0
    for (const N of NS) {
      if ((modo.startsWith('embed') || modo.includes('camoff')) && N > 2) continue
      while (nHelpers < N - 1) {
        helpers.push(await entrarHelper(browser, 2 + nHelpers, ids)); nHelpers++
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
      const m = await frame.evaluate(MEDIR, { roomName: 'Sala de teste do harness', anchor: 'Conversamos aqui sobre o que muda quando o ciclo pede outro gesto.' })
      const stats = await frame.evaluate(STATS)
      const captura = await shot(page, `${prefix}-n${N}`)
      res.passos.push({ N, msAteVerTodos, captura, ...m, stats })
      console.log(`${prefix} N=${N}: tiles=${m.tiles} auto=${m.autoVisualizacao?.pctDaAreaDeVideo} cols=${m.colunas} kbps=${stats.kbpsTotalRecebido}`)
    }
    // chat: abre e ve se aparece o painel
    await frame.click('button[title="Chat"]').catch(() => {})
    await dorme(500)
    res.chat = await frame.evaluate(() => { const a = document.querySelector('aside[aria-label="Chat da sala"]'); const r = a?.getBoundingClientRect(); return { painelVisivel: !!(r && r.width > 0), largura: r ? Math.round(r.width) : 0 } })
    await shot(page, `${prefix}-chat-aberto`)
    await frame.click('button[title="Chat"]').catch(() => {})
    if (flag('reconexao') && modo === 'standalone' && vp > 500) {
      const t2 = Date.now(); await ctx.setOffline(true); await dorme(8000)
      const durante = await frame.evaluate(() => /Tentando de novo/.test(document.body.innerText))
      await shot(page, `${prefix}-offline`)
      await ctx.setOffline(false)
      let volta = -1
      for (let i = 0; i < 60; i++) { const c = await frame.evaluate(() => document.querySelectorAll('.lk-participant-tile video').length); if (c >= 1 && !(await frame.evaluate(() => /Tentando de novo/.test(document.body.innerText)))) { volta = Date.now() - t2 - 8000; break } await dorme(500) }
      res.reconexao = { avisoVisivelDuranteQueda: durante, msParaVoltar: volta }
    }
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
    resultados.push(res)
  } finally {
    for (const h of helpers) await h.ctx.close().catch(() => {})
    await ctx.close().catch(() => {})
  }
}

// ---------- main ----------
const resultados = []
let browser
try {
  await subirServidor()
  browser = await chromium.launch({ headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessSendPreflights', ...(FALA ? [`--use-file-for-fake-audio-capture=${FALA}`] : [])] })
  for (const modo of MODOS) for (const vp of VPS) {
    console.log(`== ${modo} ${vp}px`)
    try { await rodarCenario(browser, modo, vp, resultados) } catch (e) { console.error('falhou', modo, vp, e.message); resultados.push({ modo, vp, falha: e.message }) }
  }
} finally {
  fs.writeFileSync(path.join(OUT, 'medicao.json'), JSON.stringify({ run: RUN, quando: new Date().toISOString(), resultados }, null, 2))
  if (browser) await browser.close().catch(() => {})
  pararServidor()
  console.log('salvo em', path.join(OUT, 'medicao.json'))
}
process.exit(0)
