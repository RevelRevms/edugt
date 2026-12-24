// Apoyo de "npm run movil": dirección de esta computadora en la red, certificado propio y QR en la terminal.
// La cámara del teléfono solo funciona con https; por eso se crea aquí un certificado de prueba, sin instalar nada.
import { createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { BlockList } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import path from 'node:path'

// Primero las redes de casa u oficina; los adaptadores virtuales quedan fuera
export function direcciones() {
  const l = Object.entries(networkInterfaces()).flatMap(([nombre, ds]) => ds.filter((d) => d.family === 'IPv4' && !d.internal && !d.address.startsWith('169.254.')).map((d) => ({ nombre, ip: d.address })))
  const reales = l.filter((x) => !/vethernet|wsl|virtual|vmware|vbox|docker|hyper-v|loopback|tailscale|zerotier|vpn/i.test(x.nombre)), peso = (x) => (/^192\.168\./.test(x.ip) ? 0 : 1) + (/wi-?fi|wlan|inal/i.test(x.nombre) ? 0 : 0.5)
  return (reales.length ? reales : l).sort((a, b) => peso(a) - peso(b)).map((x) => x.ip)
}
// Solo se atiende a equipos de la misma red que esta computadora
export function deLaRed(ip = '') {
  const red = new BlockList(), v4 = ip.replace(/^::ffff:/i, '').split('%')[0]
  Object.values(networkInterfaces()).flat().forEach((d) => { if (d.cidr) red.addSubnet(d.address.split('%')[0], +d.cidr.split('/')[1], d.family.toLowerCase()) })
  return red.check(v4, v4.includes(':') ? 'ipv6' : 'ipv4')
}

const der = (tipo, ...partes) => { const c = Buffer.concat(partes), n = c.length; const largo = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]; return Buffer.concat([Buffer.from([tipo, ...largo]), c]) }
const oid = (hex) => der(6, Buffer.from(hex, 'hex')), sec = (...p) => der(0x30, ...p), utc = (f) => der(0x17, Buffer.from(f.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z'))
function crear(ips) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' }), firma = sec(oid('2a8648ce3d040302')), nombre = sec(der(0x31, sec(oid('550403'), der(12, Buffer.from('Gestor escolar (prueba local)')))))
  const desde = new Date(Date.now() - 864e5), hasta = new Date(Date.now() + 90 * 864e5), serie = randomBytes(12); serie[0] = (serie[0] & 0x7f) | 1
  const ext = (id, valor, critica) => sec(oid(id), ...(critica ? [der(1, Buffer.from([255]))] : []), der(4, valor))
  const nombres = sec(der(0x82, Buffer.from('localhost')), ...['127.0.0.1', ...ips].map((ip) => der(0x87, Buffer.from(ip.split('.').map(Number)))))
  const cuerpo = sec(der(0xa0, der(2, Buffer.from([2]))), der(2, serie), firma, nombre, sec(utc(desde), utc(hasta)), nombre, publicKey.export({ type: 'spki', format: 'der' }),
    der(0xa3, sec(ext('551d13', sec(), true), ext('551d0f', der(3, Buffer.from([7, 0x80])), true), ext('551d25', sec(oid('2b06010505070301'))), ext('551d11', nombres))))
  const cert = sec(cuerpo, firma, der(3, Buffer.from([0]), sign('sha256', cuerpo, privateKey)))
  return { ips, vence: hasta.getTime(), key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` }
}
// Se guarda en la carpeta temporal del sistema, fuera del proyecto, para que el teléfono no pida aceptarlo cada vez
export async function certificado(ips) {
  const archivo = path.join(tmpdir(), 'gestor-nube-movil.json')
  try { const c = JSON.parse(await readFile(archivo, 'utf8')); createPrivateKey(c.key); if (c.vence > Date.now() + 864e5 && ips.every((ip) => c.ips.includes(ip))) return c } catch { /* se crea uno nuevo */ }
  const c = crear(ips); await writeFile(archivo, JSON.stringify(c), { mode: 0o600 }).catch(() => {}); return c
}

export async function qr(texto, raiz) {
  const q = new Function((await readFile(path.join(raiz, 'lib', 'qrcode.js'), 'utf8')) + '\nreturn qrcode')()(0, 'L'); q.addData(texto); q.make()
  const n = q.getModuleCount(), o = (y, x) => y >= 0 && x >= 0 && y < n && x < n && q.isDark(y, x); let s = ''
  for (let y = -2; y < n + 2; y += 2) { s += '    \x1b[30;107m'; for (let x = -2; x < n + 2; x++) s += o(y, x) ? (o(y + 1, x) ? '█' : '▀') : o(y + 1, x) ? '▄' : ' '; s += '\x1b[0m\n' }
  return s
}
