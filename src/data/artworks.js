/**
 * 美術館展區定義與展品資料模組（對應原 Unity ScriptableObject 架構）。
 * 提供四個美術科常設展區、十二件作品資料、導覽員對話與展區門牌說明。
 */

/**
 * 展區列舉常數。
 * @readonly
 * @enum {string}
 */
export const EXHIBITION_ZONE_IDS = Object.freeze({
  ATRIUM: 'ATRIUM',
  INK_PAINTING: 'INK_PAINTING',
  OIL_PAINTING: 'OIL_PAINTING',
  SCULPTURE: 'SCULPTURE',
  DIGITAL_DESIGN: 'DIGITAL_DESIGN',
});

/**
 * 各展區的空間配色、名稱與導覽副標題設定。
 * @type {Readonly<Record<string, {
 *   id: string,
 *   name: string,
 *   englishName: string,
 *   subtitle: string,
 *   accentColor: string,
 *   floorColor: string,
 *   floorTileColor: string,
 *   wallTrimColor: string,
 *   badgeBg: string,
 *   signDescription: string
 * }>>}
 */
export const EXHIBITION_ZONES = Object.freeze({
  [EXHIBITION_ZONE_IDS.ATRIUM]: {
    id: EXHIBITION_ZONE_IDS.ATRIUM,
    name: '中央大廳',
    englishName: 'GRAND ATRIUM',
    subtitle: '美術科年度成果展總導覽',
    accentColor: '#c9a35d',
    floorColor: '#efe9dc',
    floorTileColor: '#e4dccb',
    wallTrimColor: '#8d7b60',
    badgeBg: 'rgba(138, 109, 59, 0.16)',
    signDescription:
      '歡迎來到美術科常設美術館！從中央大廳往四個方向步行即可進入「水墨」、「油畫」、「雕塑」與「數位設計」展區。點擊任意展品或按下 E 鍵即可展開鑑賞。',
  },
  [EXHIBITION_ZONE_IDS.INK_PAINTING]: {
    id: EXHIBITION_ZONE_IDS.INK_PAINTING,
    name: '水墨展區',
    englishName: 'INK & WASH GALLERY',
    subtitle: '留白之間・山水與氣韻',
    accentColor: '#3f5f57',
    floorColor: '#ebe5d7',
    floorTileColor: '#dfd7c5',
    wallTrimColor: '#483b2f',
    badgeBg: 'rgba(63, 95, 87, 0.16)',
    signDescription:
      '本展區呈現學生對傳統筆墨與當代水墨語彙的探索。透過濃淡乾濕的層次變化與宣紙留白，引導觀者在靜謐空間中感受山水呼吸與自然韻律。',
  },
  [EXHIBITION_ZONE_IDS.OIL_PAINTING]: {
    id: EXHIBITION_ZONE_IDS.OIL_PAINTING,
    name: '油畫展區',
    englishName: 'OIL PAINTING GALLERY',
    subtitle: '光影厚塗・時間的溫度',
    accentColor: '#9c4b3a',
    floorColor: '#e8d7be',
    floorTileColor: '#dcc6a8',
    wallTrimColor: '#69342a',
    badgeBg: 'rgba(156, 75, 58, 0.16)',
    signDescription:
      '油畫展區精選人物、靜物與風景寫生創作。創作者運用厚塗堆疊與罩染技法捕捉暮色、窗光與雨後街角的色彩張力，讓畫面散發溫潤而立體的肌理。',
  },
  [EXHIBITION_ZONE_IDS.SCULPTURE]: {
    id: EXHIBITION_ZONE_IDS.SCULPTURE,
    name: '雕塑展區',
    englishName: 'SCULPTURE COURT',
    subtitle: '空間量體・觸感的對話',
    accentColor: '#6f655c',
    floorColor: '#e6e4de',
    floorTileColor: '#d9d6ce',
    wallTrimColor: '#5c5750',
    badgeBg: 'rgba(111, 101, 92, 0.16)',
    signDescription:
      '雕塑展區結合青銅、大理石與陶土異材質創作。透過光影在曲面與孔洞間的流轉，邀請觀者繞行基座，從不同視角體會重量、平衡與空間張力。',
  },
  [EXHIBITION_ZONE_IDS.DIGITAL_DESIGN]: {
    id: EXHIBITION_ZONE_IDS.DIGITAL_DESIGN,
    name: '數位設計展區',
    englishName: 'DIGITAL DESIGN LAB',
    subtitle: '演算法美學・未來視覺',
    accentColor: '#22a6b3',
    floorColor: '#222832',
    floorTileColor: '#2b3340',
    wallTrimColor: '#1d4e5a',
    badgeBg: 'rgba(34, 166, 179, 0.2)',
    signDescription:
      '數位設計展區聚焦平面構成、動態海報、資料視覺化與等角城市想像。創作者在螢幕光點與精準網格之間，實驗新世代的視覺節奏與互動語彙。',
  },
});

/**
 * 全館作品資料清冊（共 12 件，每展區 3 件）。
 * @type {ReadonlyArray<{
 *   id: string,
 *   title: string,
 *   artistName: string,
 *   zoneId: string,
 *   year: string,
 *   medium: string,
 *   dimensions: string,
 *   artStyle: string,
 *   description: string,
 *   palette: string[],
 *   placement: { x: number, y: number, kind: 'painting' | 'pedestal' | 'digital', facing: 'south' | 'north' | 'east' | 'west' | 'center' }
 * }>}
 */
export const ARTWORKS = Object.freeze([
  // ── 水墨展區（左上翼） ───────────────────────────────
  {
    id: 'ink-01',
    title: '山嵐墨韻',
    artistName: '林硯青',
    zoneId: EXHIBITION_ZONE_IDS.INK_PAINTING,
    year: '2026',
    medium: '宣紙水墨・淡彩',
    dimensions: '90 × 120 cm',
    artStyle: 'ink-mountain',
    description:
      '以破墨與渲染交錯堆疊層巒疊嶂，刻意在山腰留出大幅白紙化作流動雲霧。遠山若隱若現、近坡勁松挺立，下方一枚朱紅印記凝聚全畫重心，展現「留白即氣息」的東方空間觀。',
    palette: ['#f3ecdc', '#242b29', '#5a6b65', '#9aa69f', '#b83b2a'],
    placement: { x: 220, y: 128, kind: 'painting', facing: 'south' },
  },
  {
    id: 'ink-02',
    title: '聽雨竹影',
    artistName: '陳竹安',
    zoneId: EXHIBITION_ZONE_IDS.INK_PAINTING,
    year: '2025',
    medium: '生宣紙・松煙墨',
    dimensions: '68 × 136 cm',
    artStyle: 'ink-bamboo',
    description:
      '創作者以中鋒快筆一氣呵成勾勒竹節，再以淡墨斜撇營造細雨掠過竹林的動態感。墨色從焦黑自然過渡至清灰，使觀者彷彿能在畫前聽見雨滴落在竹葉上的清脆聲響。',
    palette: ['#efe8d5', '#1d2420', '#41594e', '#869a8f', '#a63429'],
    placement: { x: 430, y: 128, kind: 'painting', facing: 'south' },
  },
  {
    id: 'ink-03',
    title: '荷塘暮色',
    artistName: '周映雪',
    zoneId: EXHIBITION_ZONE_IDS.INK_PAINTING,
    year: '2026',
    medium: '熟宣紙・水墨設色',
    dimensions: '80 × 100 cm',
    artStyle: 'ink-lotus',
    description:
      '大面積墨青荷葉在暮色池水中層層舒展，一朵淡粉白荷挺出水面，搭配水波間若隱若現的紅鱗錦鯉，呈現黃昏靜好卻暗藏生機的池塘風景。',
    palette: ['#e9e1cf', '#2b3e3a', '#4d6f67', '#de9fa5', '#c85a3a'],
    placement: { x: 146, y: 340, kind: 'painting', facing: 'east' },
  },

  // ── 油畫展區（右上翼） ───────────────────────────────
  {
    id: 'oil-01',
    title: '暮港金色',
    artistName: '張柏宏',
    zoneId: EXHIBITION_ZONE_IDS.OIL_PAINTING,
    year: '2026',
    medium: '畫布油彩・刮刀厚塗',
    dimensions: '100 × 72 cm',
    artStyle: 'oil-harbor',
    description:
      '靈感源自淡水與安平傍晚的海港波光。創作者捨棄細筆描繪，改以寬幅油畫刮刀大膽鋪陳琥珀金、群青與珊瑚橘色塊，讓夕陽倒影在水面閃爍出彷彿會呼吸的節奏。',
    palette: ['#24344d', '#6e4c5e', '#d97843', '#f2bd57', '#fff0c4'],
    placement: { x: 1170, y: 128, kind: 'painting', facing: 'south' },
  },
  {
    id: 'oil-02',
    title: '窗邊靜物',
    artistName: '黃子萱',
    zoneId: EXHIBITION_ZONE_IDS.OIL_PAINTING,
    year: '2025',
    medium: '亞麻布油彩・古典罩染',
    dimensions: '65 × 80 cm',
    artStyle: 'oil-still-life',
    description:
      '透過層層透明罩染技法，表現午後斜陽穿過木窗灑在釉彩花瓶與亞麻桌布上的柔光。微暗的橄欖綠背景襯托出奶油白與胭脂紅花瓣，流露沉靜且詩意的日常片刻。',
    palette: ['#2f3829', '#7d5a3b', '#e6c99a', '#c95248', '#f2e8d5'],
    placement: { x: 1380, y: 128, kind: 'painting', facing: 'south' },
  },
  {
    id: 'oil-03',
    title: '雨後金街',
    artistName: '李承澤',
    zoneId: EXHIBITION_ZONE_IDS.OIL_PAINTING,
    year: '2026',
    medium: '畫布油彩・複合肌理',
    dimensions: '91 × 116 cm',
    artStyle: 'oil-street',
    description:
      '描繪陣雨初歇的校園轉角與行道樹。濕潤柏油路面映照著暖黃街燈與暮藍天空的強烈冷暖對比，奔放筆觸傳達出青春時期對城市夜晚既陌生又眷戀的情感。',
    palette: ['#1d2e4a', '#355070', '#e58e35', '#f6c85f', '#7a3e2e'],
    placement: { x: 1454, y: 340, kind: 'painting', facing: 'west' },
  },

  // ── 雕塑展區（左下翼） ───────────────────────────────
  {
    id: 'sculp-01',
    title: '風的折線',
    artistName: '吳宥廷',
    zoneId: EXHIBITION_ZONE_IDS.SCULPTURE,
    year: '2026',
    medium: '青銅鑄造・霧面氧化',
    dimensions: '48 × 42 × 86 cm',
    artStyle: 'sculp-bronze',
    description:
      '以連續旋轉的銅帶捕捉強風穿過山谷時的曲線軌跡。創作者特意保留局部金屬拉絲與深褐氧化層，使頂光沿著折線滑落時呈現兼具剛毅與流暢的視覺韻律。',
    palette: ['#dad4ca', '#3a2f28', '#7d5c3b', '#c69a63', '#f2dfc0'],
    placement: { x: 260, y: 830, kind: 'pedestal', facing: 'center' },
  },
  {
    id: 'sculp-02',
    title: '靜謐之弧',
    artistName: '劉語晨',
    zoneId: EXHIBITION_ZONE_IDS.SCULPTURE,
    year: '2025',
    medium: '花蓮白理石・手工打磨',
    dimensions: '52 × 36 × 72 cm',
    artStyle: 'sculp-marble',
    description:
      '兩道柔和對望的白色弧形彼此環抱，中央鑿出通透負空間，讓展廳光線與背後牆色成為作品的一部分。拋光石面反映著周遭色溫，傳達擁抱與留白的雙重意涵。',
    palette: ['#dcd9d2', '#8e8a82', '#d7d3cb', '#f2f0eb', '#ffffff'],
    placement: { x: 465, y: 925, kind: 'pedestal', facing: 'center' },
  },
  {
    id: 'sculp-03',
    title: '歸巢',
    artistName: '許凱翔',
    zoneId: EXHIBITION_ZONE_IDS.SCULPTURE,
    year: '2026',
    medium: '陶土・原木編構',
    dimensions: '44 × 44 × 58 cm',
    artStyle: 'sculp-nest',
    description:
      '將粗獷赤陶土條與回收櫸木薄片交織成球形巢體，外層粗糲而內裡溫潤。作品象徵人們離開熟悉環境追尋夢想後，心中依然保留一處能安心棲息的所在。',
    palette: ['#dfd9cf', '#4b3326', '#9e5c3e', '#d18f62', '#f3d4b4'],
    placement: { x: 270, y: 1015, kind: 'pedestal', facing: 'center' },
  },

  // ── 數位設計展區（右下翼） ───────────────────────────
  {
    id: 'digi-01',
    title: '數據浮世繪',
    artistName: '蔡昀庭',
    zoneId: EXHIBITION_ZONE_IDS.DIGITAL_DESIGN,
    year: '2026',
    medium: '生成式藝術・微噴輸出',
    dimensions: '84 × 118 cm',
    artStyle: 'digi-wave',
    description:
      '結合經典浮世繪海浪構圖與即時音頻波紋演算法，將一段海邊潮汐錄音轉譯成層層發光的青綠等高線。懸浮於水平線上方的霓虹圓日，則向數位時代的視覺神話致敬。',
    palette: ['#0f1726', '#153a54', '#22b8cf', '#70e1f5', '#ff6b6b'],
    placement: { x: 1170, y: 1072, kind: 'digital', facing: 'north' },
  },
  {
    id: 'digi-02',
    title: '城市脈衝',
    artistName: '王品睿',
    zoneId: EXHIBITION_ZONE_IDS.DIGITAL_DESIGN,
    year: '2026',
    medium: '等角向量插畫・燈箱展示',
    dimensions: '100 × 70 cm',
    artStyle: 'digi-city',
    description:
      '以俐落的等角幾何量體描繪夜間智慧城市的資料流與光軌。創作者刻意壓縮色票為深靛藍、電光青與珊瑚粉，使複雜的都會網路轉化為富有節奏感的未來風景。',
    palette: ['#13182b', '#2c2f5c', '#5a62d8', '#3be8e0', '#ff6b9d'],
    placement: { x: 1380, y: 1072, kind: 'digital', facing: 'north' },
  },
  {
    id: 'digi-03',
    title: '幻境排版海報',
    artistName: '郭書豪',
    zoneId: EXHIBITION_ZONE_IDS.DIGITAL_DESIGN,
    year: '2025',
    medium: '平面構成・數位印刷',
    dimensions: '70 × 100 cm',
    artStyle: 'digi-poster',
    description:
      '向瑞士國際主義排版與包浩斯幾何美學致敬的實驗海報。透過半圓、斜線與高對比色塊創造出強烈的視覺引力，展現字體、網格與空白之間的精準張力。',
    palette: ['#141a24', '#f2efe9', '#ff595e', '#1982c4', '#ffca3a'],
    placement: { x: 1454, y: 860, kind: 'digital', facing: 'west' },
  },
]);

/**
 * 依據展區識別碼取得展區設定物件。
 * @param {string} zoneId 展區識別碼。
 * @returns {typeof EXHIBITION_ZONES[keyof typeof EXHIBITION_ZONES]} 對應展區設定，找不到時預設回傳中央大廳。
 */
export function getZoneById(zoneId) {
  return EXHIBITION_ZONES[zoneId] || EXHIBITION_ZONES[EXHIBITION_ZONE_IDS.ATRIUM];
}

/**
 * 依據作品識別碼取得作品資料。
 * @param {string} artworkId 作品識別碼。
 * @returns {typeof ARTWORKS[number] | undefined} 對應作品資料物件。
 */
export function getArtworkById(artworkId) {
  return ARTWORKS.find((item) => item.id === artworkId);
}

/**
 * 取得指定展區內的所有作品清冊。
 * @param {string} zoneId 展區識別碼。
 * @returns {Array<typeof ARTWORKS[number]>} 屬於該展區的作品陣列。
 */
export function getArtworksByZone(zoneId) {
  return ARTWORKS.filter((item) => item.zoneId === zoneId);
}
