// Vercel Function: tells the page which country, region and city it is being opened from. Vercel works this out from the
// visitor's IP address and passes it in request headers. The IP address itself is never read, returned or stored.

interface Req {
  headers: Record<string, string | string[] | undefined>
}
interface Res {
  setHeader(name: string, value: string): void
  status(code: number): Res
  json(body: unknown): void
}

function header(req: Req, name: string): string {
  const v = req.headers[name]
  return (Array.isArray(v) ? v[0] : v) ?? ''
}

function decode(v: string): string {
  try {
    return decodeURIComponent(v)
  } catch {
    return v
  }
}

export default function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({
    country: header(req, 'x-vercel-ip-country').slice(0, 2),
    region: decode(header(req, 'x-vercel-ip-country-region')).slice(0, 60),
    city: decode(header(req, 'x-vercel-ip-city')).slice(0, 80),
  })
}
