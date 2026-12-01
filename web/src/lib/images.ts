const MEDIA = 'https://media.formula1.com/image/upload'
const VERSION = 'v1740000001'

/** 车队 id → F1 官网图片路径里的车队 slug */
const TEAM_SLUGS: Record<string, string> = {
  mercedes: 'mercedes',
  ferrari: 'ferrari',
  red_bull: 'redbullracing',
  mclaren: 'mclaren',
  rb: 'racingbulls',
  alpine: 'alpine',
  audi: 'audi',
  williams: 'williams',
  aston_martin: 'astonmartin',
  cadillac: 'cadillac',
  haas: 'haas',
}

/** 车手 id → [车队 slug, F1 内部车手编码]，2026 赛季官方头像 */
const DRIVER_SHOTS: Record<string, [string, string]> = {
  russell: ['mercedes', 'georus01'],
  antonelli: ['mercedes', 'andant01'],
  leclerc: ['ferrari', 'chalec01'],
  hamilton: ['ferrari', 'lewham01'],
  max_verstappen: ['redbullracing', 'maxver01'],
  hadjar: ['redbullracing', 'isahad01'],
  norris: ['mclaren', 'lannor01'],
  piastri: ['mclaren', 'oscpia01'],
  lawson: ['racingbulls', 'lialaw01'],
  arvid_lindblad: ['racingbulls', 'arvlin01'],
  gasly: ['alpine', 'piegas01'],
  colapinto: ['alpine', 'fracol01'],
  bearman: ['haas', 'olibea01'],
  rafael_camara: ['haas', 'rafcam01'],
  hulkenberg: ['audi', 'nichul01'],
  bortoleto: ['audi', 'gabbor01'],
  sainz: ['williams', 'carsai01'],
  albon: ['williams', 'alealb01'],
  alonso: ['astonmartin', 'feralo01'],
  stroll: ['astonmartin', 'lanstr01'],
  perez: ['cadillac', 'serper01'],
  bottas: ['cadillac', 'valbot01'],
}

/** 车队图标（白色版 logo，需放在深色底上） */
export function teamLogo(id?: string): string | null {
  const slug = id ? TEAM_SLUGS[id] : undefined
  if (!slug) return null
  return `${MEDIA}/c_fit,h_64/q_auto/${VERSION}/common/f1/2026/${slug}/2026${slug}logowhite.webp`
}

/** 车手官方头像；无官方图的车手（替补/青训）返回 null */
export function driverHeadshot(id?: string, width = 200): string | null {
  const entry = id ? DRIVER_SHOTS[id] : undefined
  if (!entry) return null
  const [slug, code] = entry
  return `${MEDIA}/c_fill,w_${width}/q_auto/${VERSION}/common/f1/2026/${slug}/${code}/2026${slug}${code}right.webp`
}
