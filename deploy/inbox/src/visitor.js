/** The code the limits count a visitor by. It's made from the address with a key only the Worker
 * has, so it can't be turned back by trying every address, and it changes each day. */

const encode = (text) => new TextEncoder().encode(text)

async function hmac(key, text) {
  const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return crypto.subtle.sign('HMAC', imported, encode(text))
}

/** An IPv4 address as it is, and the first 64 bits of an IPv6 one: one line at home has them all. */
function network(ip) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (mapped) return mapped[1]
  if (!ip.includes(':')) return ip
  const [head, tail] = ip.toLowerCase().split('::')
  const groups = head ? head.split(':') : []
  if (tail !== undefined) {
    const last = tail ? tail.split(':') : []
    groups.push(...Array(Math.max(0, 8 - groups.length - last.length)).fill('0'), ...last)
  }
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')
}

export async function visitorCode(token, ip, now) {
  const key = await hmac(encode(token), 'inbox visitor limit')
  const code = await hmac(key, `${now.toISOString().slice(0, 10)} ${network(ip)}`)
  return [...new Uint8Array(code)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
