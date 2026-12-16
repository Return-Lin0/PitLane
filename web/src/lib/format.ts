import { formatInTimeZone } from 'date-fns-tz'
import { zhCN } from 'date-fns/locale'

/** 用户浏览器时区，如 Asia/Shanghai */
export const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

/** 本地时间：03月08日 12:00 */
export function formatLocal(iso: string): string {
  return formatInTimeZone(new Date(iso), localTimeZone, 'MM月dd日 HH:mm', { locale: zhCN })
}

/** 本地日期：2026-03-08 */
export function formatLocalDay(iso: string): string {
  return formatInTimeZone(new Date(iso), localTimeZone, 'yyyy-MM-dd')
}

/** 带星期：03月08日 周日 12:00 */
export function formatLocalWithWeek(iso: string): string {
  return formatInTimeZone(new Date(iso), localTimeZone, 'MM月dd日 EEE HH:mm', { locale: zhCN })
}

/** 赛道当地时区展示（P1 补时区字段后启用） */
export function formatInZone(iso: string, timeZone: string): string {
  return formatInTimeZone(new Date(iso), timeZone, 'MM月dd日 HH:mm', { locale: zhCN })
}

/** 时区缩写，如 GMT+8、GMT+1；无法识别时回退到时区名 */
export function zoneAbbr(timeZone?: string, iso?: string): string {
  if (!timeZone) return ''
  try {
    return (
      new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'shortOffset',
        hour: '2-digit',
      })
        .formatToParts(iso ? new Date(iso) : new Date())
        .find((p) => p.type === 'timeZoneName')?.value ?? timeZone
    )
  } catch {
    return timeZone
  }
}

/** 相对时间：刚刚 / X 分钟前 / X 小时前 / X 天前 */
export function relativeFromNow(iso: string, now = Date.now()): string {
  const diff = now - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < 0) return '刚刚'
  const min = Math.floor(diff / 60000)
  if (min < 1) return '刚刚'
  if (min < 60) return `${min} 分钟前`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} 小时前`
  return `${Math.floor(h / 24)} 天前`
}

/** 日期区间：2026-03-06 - 2026-03-08 */
export function formatRange(startISO: string, endISO: string): string {
  return `${formatLocalDay(startISO)} - ${formatLocalDay(endISO)}`
}

/** 中文站名 */
const GP_NAMES: Record<string, string> = {
  'Australian Grand Prix': '澳大利亚大奖赛',
  'Chinese Grand Prix': '中国大奖赛',
  'Japanese Grand Prix': '日本大奖赛',
  'Bahrain Grand Prix': '巴林大奖赛',
  'Bahrain Grand Prix in Malaysia': '巴林大奖赛（马来西亚）',
  'Saudi Arabian Grand Prix': '沙特阿拉伯大奖赛',
  'Miami Grand Prix': '迈阿密大奖赛',
  'Emilia-Romagna Grand Prix': '艾米利亚-罗马涅大奖赛',
  'Emilia Romagna Grand Prix': '艾米利亚-罗马涅大奖赛',
  'Portuguese Grand Prix': '葡萄牙大奖赛',
  'French Grand Prix': '法国大奖赛',
  'Styrian Grand Prix': '施蒂里亚大奖赛',
  'Turkish Grand Prix': '土耳其大奖赛',
  'Russian Grand Prix': '俄罗斯大奖赛',
  'Monaco Grand Prix': '摩纳哥大奖赛',
  'Barcelona Grand Prix': '巴塞罗那大奖赛',
  'Spanish Grand Prix': '西班牙大奖赛',
  'Canadian Grand Prix': '加拿大大奖赛',
  'Austrian Grand Prix': '奥地利大奖赛',
  'British Grand Prix': '英国大奖赛',
  'Hungarian Grand Prix': '匈牙利大奖赛',
  'Belgian Grand Prix': '比利时大奖赛',
  'Dutch Grand Prix': '荷兰大奖赛',
  'Italian Grand Prix': '意大利大奖赛',
  'Azerbaijan Grand Prix': '阿塞拜疆大奖赛',
  'Singapore Grand Prix': '新加坡大奖赛',
  'United States Grand Prix': '美国大奖赛',
  'Mexico City Grand Prix': '墨西哥城大奖赛',
  'São Paulo Grand Prix': '圣保罗大奖赛',
  'Brazilian Grand Prix': '巴西大奖赛',
  'Las Vegas Grand Prix': '拉斯维加斯大奖赛',
  'Qatar Grand Prix': '卡塔尔大奖赛',
  'Abu Dhabi Grand Prix': '阿布扎比大奖赛',
}

export function zhRaceName(name: string): string {
  return GP_NAMES[name] ?? name
}

/** 赛道名中文（大陆通用译名） */
const CIRCUIT_NAMES: Record<string, string> = {
  'Albert Park Grand Prix Circuit': '阿尔伯特公园赛道',
  'Circuit of the Americas': '美洲赛道',
  'Baku City Circuit': '巴库城市赛道',
  'Circuit de Barcelona-Catalunya': '巴塞罗那-加泰罗尼亚赛道',
  Hungaroring: '匈牙利赛道',
  'Autódromo José Carlos Pace': '英特拉格斯赛道',
  'Lusail International Circuit': '卢赛尔国际赛道',
  Madring: '马德里赛道',
  'Marina Bay Street Circuit': '滨海湾街道赛道',
  'Miami International Autodrome': '迈阿密国际赛车场',
  'Circuit de Monaco': '摩纳哥赛道',
  'Autodromo Nazionale di Monza': '蒙扎国家赛车场',
  'Red Bull Ring': '红牛环赛道',
  'Autódromo Hermanos Rodríguez': '罗德里格斯兄弟赛道',
  'Sepang International Circuit': '雪邦国际赛道',
  'Shanghai International Circuit': '上海国际赛车场',
  'Silverstone Circuit': '银石赛道',
  'Circuit de Spa-Francorchamps': '斯帕-弗朗科尔尚赛道',
  'Suzuka Circuit': '铃鹿赛道',
  'Las Vegas Strip Street Circuit': '拉斯维加斯大道街道赛道',
  'Circuit Gilles Villeneuve': '吉勒·维伦纽夫赛道',
  'Yas Marina Circuit': '亚斯码头赛道',
  'Circuit Park Zandvoort': '赞德沃特赛道',
}

export function zhCircuit(name?: string): string {
  if (!name) return '—'
  return CIRCUIT_NAMES[name] ?? name
}

/** 车队名中文 */
const TEAM_NAMES: Record<string, string> = {
  Mercedes: '梅赛德斯',
  'Red Bull': '红牛',
  Ferrari: '法拉利',
  McLaren: '迈凯伦',
  'Aston Martin': '阿斯顿·马丁',
  'Alpine F1 Team': '阿尔派',
  Williams: '威廉姆斯',
  'Haas F1 Team': '哈斯',
  'RB F1 Team': '红牛二队',
  'Racing Bulls': '红牛二队',
  'Alpine': '阿尔派',
  Sauber: '索伯',
  Audi: '奥迪',
  'Cadillac F1 Team': '凯迪拉克',
}

export function zhTeam(name?: string): string {
  if (!name) return '—'
  return TEAM_NAMES[name] ?? name
}

/** 车手中文名（按 Jolpica 车手 id） */
const DRIVER_NAMES: Record<string, string> = {
  albon: '亚历山大·阿尔本',
  alonso: '费尔南多·阿隆索',
  antonelli: '安德烈亚·基米·安东内利',
  arvid_lindblad: '阿维德·林德布拉德',
  ayumu_iwasa: '岩佐步梦',
  bearman: '奥利弗·贝尔曼',
  bortoleto: '加布里埃尔·博尔托莱托',
  bottas: '瓦尔特里·博塔斯',
  colapinto: '弗兰科·科拉平托',
  doohan: '杰克·杜汉',
  colton_herta: '科尔顿·赫塔',
  dino_beganovic: '迪诺·贝加诺维奇',
  freddie_slater: '弗雷迪·斯莱特',
  frederik_vesti: '弗雷德里克·维斯蒂',
  gabriele_mini: '加布里埃莱·米尼',
  gasly: '皮埃尔·加斯利',
  hadjar: '伊萨克·哈贾尔',
  hamilton: '刘易斯·汉密尔顿',
  hulkenberg: '尼科·胡尔肯伯格',
  jak_crawford: '杰克·克劳福德',
  lawson: '利亚姆·劳森',
  leclerc: '夏尔·勒克莱尔',
  leonardo_fornaroli: '莱昂纳多·福纳罗利',
  luke_browning: '卢克·布朗宁',
  max_verstappen: '马克斯·维斯塔潘',
  nikola_tsolov: '尼古拉·措洛夫',
  norris: '兰多·诺里斯',
  ocon: '埃斯特班·奥康',
  paul_aron: '保罗·阿隆',
  perez: '塞尔吉奥·佩雷斯',
  piastri: '奥斯卡·皮亚斯特里',
  rafael_camara: '拉斐尔·卡马拉',
  russell: '乔治·拉塞尔',
  ryo_hirakawa: '平川亮',
  sainz: '卡洛斯·塞恩斯',
  stroll: '兰斯·斯特罗尔',
  tsunoda: '角田裕毅',
  ricciardo: '丹尼尔·里卡多',
  kevin_magnussen: '凯文·马格努森',
  zhou: '周冠宇',
  sargeant: '洛根·萨金特',
  vettel: '塞巴斯蒂安·维特尔',
  latifi: '尼古拉斯·拉蒂菲',
  mick_schumacher: '米克·舒马赫',
  de_vries: '尼克·德弗里斯',
  vandoorne: '斯托菲尔·范多恩',
}

export function zhDriverName(id: string, fallback: string): string {
  return DRIVER_NAMES[id] ?? fallback
}

/** 国籍中文 */
const NATIONALITIES: Record<string, string> = {
  Italian: '意大利',
  Dutch: '荷兰',
  British: '英国',
  Monegasque: '摩纳哥',
  Australian: '澳大利亚',
  French: '法国',
  'New Zealander': '新西兰',
  Belgian: '比利时',
  Spanish: '西班牙',
  Brazilian: '巴西',
  German: '德国',
  Canadian: '加拿大',
  Japanese: '日本',
  Thai: '泰国',
  Mexican: '墨西哥',
  Finnish: '芬兰',
  Danish: '丹麦',
  Argentine: '阿根廷',
  American: '美国',
  Austrian: '奥地利',
  Bulgarian: '保加利亚',
  Estonian: '爱沙尼亚',
  Swedish: '瑞典',
}

export function zhNationality(n?: string): string {
  if (!n) return '—'
  return NATIONALITIES[n] ?? n
}

/** 国家/地区中文 */
const COUNTRIES: Record<string, string> = {
  Australia: '澳大利亚',
  USA: '美国',
  'United States': '美国',
  China: '中国',
  Japan: '日本',
  Canada: '加拿大',
  Monaco: '摩纳哥',
  Austria: '奥地利',
  UK: '英国',
  Belgium: '比利时',
  Hungary: '匈牙利',
  Netherlands: '荷兰',
  Italy: '意大利',
  Spain: '西班牙',
  Azerbaijan: '阿塞拜疆',
  Malaysia: '马来西亚',
  Singapore: '新加坡',
  Mexico: '墨西哥',
  Brazil: '巴西',
  Qatar: '卡塔尔',
  UAE: '阿联酋',
  Germany: '德国',
}

export function zhCountry(c?: string): string {
  if (!c) return ''
  return COUNTRIES[c] ?? c
}

/** 成绩状态中文 */
const STATUSES: Record<string, string> = {
  Finished: '完赛',
  Lapped: '套圈完赛',
  Retired: '退赛',
  'Did not start': '未发车',
  'Not classified': '未分类',
  DNF: '未完赛',
  DNS: '未发车',
  DSQ: '取消资格',
  Disqualified: '取消资格',
  Withdrew: '退出',
}

export function zhStatus(s?: string): string {
  if (!s) return '—'
  return STATUSES[s] ?? s
}

/** 单圈时间：1:32.345（毫秒 → 分:秒.毫秒） */
export function formatLap(ms?: number): string {
  if (!ms || ms <= 0) return '—'
  const total = Math.round(ms)
  const m = Math.floor(total / 60000)
  const s = (total % 60000) / 1000
  return `${m}:${s.toFixed(3).padStart(6, '0')}`
}

/** 总耗时：1:32:07.112（毫秒 → 时:分:秒.毫秒，不足 1 小时显示 分:秒.毫秒） */
export function formatDuration(ms?: number): string {
  if (!ms || ms <= 0) return '—'
  const total = Math.round(ms)
  const h = Math.floor(total / 3600000)
  const m = Math.floor((total % 3600000) / 60000)
  const s = ((total % 60000) / 1000).toFixed(3).padStart(6, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** 与冠军的差距：+12.345 */
export function formatGap(ms?: number): string {
  if (!ms || ms <= 0) return '—'
  return `+${(ms / 1000).toFixed(3)}`
}

/** 正赛/冲刺「时间 / 差距」列：冠军总耗时，完赛与冠军差距，被套圈 +N 圈 */
export function formatRaceTime(
  row: { position: number | null; timeMs?: number; laps?: number },
  winner?: { timeMs?: number; laps?: number },
): string {
  if (!row.timeMs || row.timeMs <= 0) return '—'
  if (row.position === 1) return formatDuration(row.timeMs)
  const winnerLaps = winner?.laps ?? 0
  const laps = row.laps ?? 0
  if (winnerLaps > 0 && laps > 0 && laps < winnerLaps) return `+${winnerLaps - laps} 圈`
  if (!winner?.timeMs || row.timeMs < winner.timeMs) return '—'
  return formatGap(row.timeMs - winner.timeMs)
}

/** 倒计时文本：2天 05:13:20 */
export function countdownText(targetISO: string, now = Date.now()): string {
  const diff = new Date(targetISO).getTime() - now
  if (diff <= 0) return '已开始'
  const sec = Math.floor(diff / 1000)
  const d = Math.floor(sec / 86400)
  const h = Math.floor((sec % 86400) / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return d > 0 ? `${d}天 ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`
}
