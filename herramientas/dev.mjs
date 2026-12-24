// Servidor local para trabajar en el proyecto: npm run dev
// No necesita npm install. Solo atiende a esta computadora y recarga la página al guardar un archivo.
// npm run movil hace lo mismo, pero también atiende a los teléfonos de la misma red mientras está abierto.
import { createServer } from 'node:http'
import { createServer as createServerSeguro } from 'node:https'
import { readFile, stat } from 'node:fs/promises'
import { watch } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { certificado, deLaRed, direcciones, qr } from './red.mjs'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
// No se sirven por el navegador: archivos ocultos y estas carpetas de la raíz
const PRIVADO = /(^|[\\/])\.|^(node_modules|supabase|herramientas|docs|datos|respaldos)([\\/]|$)/i
const navegadores = new Set()

// Va en un archivo aparte porque la política de seguridad de la página no permite código escrito dentro del HTML
const RECARGA = "new EventSource('/__cambios').onmessage = () => location.reload();"

const RED = process.argv.includes('--red'), CODIGO = process.argv.slice(2).find((x) => /^[a-z0-9-]{2,40}$/i.test(x) && !x.startsWith('-')) || '', ips = RED ? direcciones() : []
if (RED && !ips.length) { console.error('\n  Esta computadora no está conectada a ninguna red. Conéctala al mismo wifi que el teléfono.\n'); process.exit(1) }

const atender = async (pedido, respuesta) => {
  if (RED && !deLaRed(pedido.socket.remoteAddress)) return pedido.socket.destroy()
  const fin = (codigo, tipo, cuerpo) => { respuesta.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store' }); respuesta.end(cuerpo) }
  try {
    const ruta = decodeURIComponent(new URL(pedido.url, 'http://local').pathname)
    if (ruta === '/__cambios') {
      respuesta.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' }); respuesta.write(':\n\n')
      navegadores.add(respuesta); pedido.on('close', () => navegadores.delete(respuesta)); return
    }
    if (ruta === '/__recarga.js') return fin(200, TIPOS['.js'], RECARGA)
    const archivo = path.resolve(RAIZ, '.' + (ruta.endsWith('/') ? ruta + 'index.html' : ruta)), dentro = path.relative(RAIZ, archivo)
    if (dentro.startsWith('..') || path.isAbsolute(dentro) || PRIVADO.test(dentro) || !(await stat(archivo)).isFile()) throw new Error()
    let cuerpo = await readFile(archivo)
    if (archivo.endsWith('.html')) cuerpo = cuerpo.toString('utf8').replace('</body>', '<script src="/__recarga.js"></script></body>')
    fin(200, TIPOS[path.extname(archivo).toLowerCase()] || 'application/octet-stream', cuerpo)
  } catch { fin(404, 'text/plain; charset=utf-8', 'No existe') }
}
const servidor = RED ? createServerSeguro(await certificado(ips), atender) : createServer(atender)

let espera
watch(RAIZ, { recursive: true }, (_, nombre) => {
  if (!nombre || PRIVADO.test(nombre) || !/\.(html|js|css|webmanifest|png|jpg|svg)$/i.test(nombre)) return
  clearTimeout(espera); espera = setTimeout(() => navegadores.forEach((n) => n.write('data: 1\n\n')), 120)
})

const config = await readFile(path.join(RAIZ, 'js', 'config.js'), 'utf8').catch(() => '')
if (/TU-PROYECTO|TU-LLAVE/.test(config)) console.log('\n  Falta llenar js/config.js con la dirección y la llave "publishable" de Supabase.')
if (/['"`]sb_secret_\w{8}/.test(config)) console.log('\n  CUIDADO: js/config.js tiene la llave SECRETA. Cámbiala por la "publishable" y genera otra secreta en Supabase.')
if (RED && /['"`]sb_secret_\w{8}/.test(config)) process.exit(1)

let puerto = Number(process.env.PORT) || (RED ? 5174 : 5173)
const intentos = puerto + 20, DONDE = RED ? '0.0.0.0' : '127.0.0.1'
servidor.on('error', (e) => { if (e.code === 'EADDRINUSE' && puerto < intentos) servidor.listen(++puerto, DONDE); else { console.error(e.message); process.exit(1) } })
servidor.on('listening', async () => {
  if (!RED) return console.log(`\n  Gestor escolar listo:\n\n    Institución:   http://localhost:${puerto}/?i=CODIGO\n    Superadmin:    http://localhost:${puerto}/?i=plataforma\n\n  Ctrl + C para detenerlo.\n`)
  const enlace = (ip) => `https://${ip}:${puerto}/${CODIGO ? `?i=${CODIGO}` : ''}`
  console.log(`\n  Gestor escolar abierto para los teléfonos de tu red. Escanea el código:\n\n${await qr(enlace(ips[0]), RAIZ)}\n    ${ips.map(enlace).join('\n    ')}\n\n  - El teléfono debe estar en el mismo wifi.\n  - La primera vez avisa que la conexión no es privada: es el certificado de prueba de esta computadora. Toca Avanzado y Continuar.\n  - Si Windows pregunta por el firewall, permite Node.js en redes privadas.\n\n  Ctrl + C para cerrarlo; al cerrarlo nadie más puede entrar.\n`)
})
servidor.listen(puerto, DONDE)
