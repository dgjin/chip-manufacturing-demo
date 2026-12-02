// 课程朗读：把一节课程转成适合 TTS 的口播稿，并做多音字/缩写纠音。
// 这个文件同时被 Express 与 Cloudflare Worker 引用，所以只能用平台无关的 API。

export const NARRATION_VOICES = [
  {
    key: 'warm',
    label: '温暖女声',
    voice: 'zh-CN-XiaoxiaoNeural',
    tone: '默认，像有经验的讲师在讲',
  },
  {
    key: 'lively',
    label: '轻快女声',
    voice: 'zh-CN-XiaoyiNeural',
    tone: '节奏快一点，适合通勤听',
  },
  {
    key: 'sunny',
    label: '自然男声',
    voice: 'zh-CN-YunxiNeural',
    tone: '年轻、口语化，长段也不闷',
  },
  {
    key: 'news',
    label: '播音男声',
    voice: 'zh-CN-YunyangNeural',
    tone: '标准播音腔，适合正式内容',
  },
];

export const DEFAULT_VOICE = 'warm';

export function resolveVoice(key) {
  return NARRATION_VOICES.find((item) => item.key === key) || NARRATION_VOICES[0];
}

// 缩写按字母读，否则会被当成单词念。用空格隔开，TTS 会逐字母读。
const LETTER_WORDS = [
  'PMMA',
  'PVA',
  'TAC',
  'BPF',
  'TPF',
  'OCA',
  'PSA',
  'AOI',
  'SPC',
  'FSRS',
  'UV',
  'PO',
  'HC',
  'AG',
  'AR',
  'LR',
  'AF',
  'TFT',
  'LCD',
  'OLED',
];

// 多音字与符号：只做“读出来更自然”的替换，不改写原意。
const PRONUNCIATION_FIXES = [
  ['重新', '崇新'],
  ['重写', '崇写'],
  ['重复', '虫复'],
  ['重启', '崇启'],
  ['重试', '崇试'],
  ['重做', '崇做'],
  ['行业', '航业'],
  ['一行', '一航'],
  ['银行', '银航'],
  ['角色', '决色'],
  ['阈值', '玉值'],
  ['给予', '几予'],
  ['载体', '再体'],
  ['±', '正负'],
  ['℃', '摄氏度'],
  ['μm', '微米'],
  ['µm', '微米'],
  ['N/25mm', '牛每25毫米'],
  ['mJ/cm²', '毫焦每平方厘米'],
];

function splitForSpeech(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[“”]/g, '')
    .replace(/[「」]/g, '')
    .replace(/[(（]\s*([^)）]{4,160})\s*[)）]/g, '。$1。')
    .replace(/[；;]/g, '。')
    .replace(/、/g, '，')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** 把正文替换成“读起来对”的口播文本。 */
export function applyPronunciation(text) {
  let spoken = text;
  // 缩写先替换，避免后续规则误伤
  for (const word of LETTER_WORDS) {
    spoken = spoken.replace(new RegExp(`\\b${word}\\b`, 'g'), word.split('').join(' '));
  }
  for (const [from, to] of PRONUNCIATION_FIXES) {
    spoken = spoken.split(from).join(to);
  }
  return spoken.replace(/[ \t]{2,}/g, ' ');
}

/**
 * 一节课程的口播稿：标题 → 导引 → 各段正文 → 案例 → 要点。
 * 段与段之间留空行，TTS 会自然停顿。
 */
export function buildLessonScript(lesson) {
  const parts = [];
  const add = (text) => {
    const trimmed = String(text || '').trim();
    if (trimmed) parts.push(trimmed);
  };

  add(`这一节讲的是：${lesson.title}。`);
  add(lesson.intro);

  for (const section of lesson.sections || []) {
    const heading = String(section.heading || '').replace(/^[一二三四五六七八九十\d]+[、.]\s*/, '');
    add(heading ? `${heading}。` : '');
    add(section.content);
  }

  if (lesson.example) add(`换个场景，再用一次。${lesson.example}`);

  if (lesson.keyPoints?.length) {
    add('记住这几个要点。');
    lesson.keyPoints.forEach((point, index) => add(`第 ${index + 1} 点，${point}`));
  }

  return applyPronunciation(splitForSpeech(parts.join('\n\n')));
}

/** 音频缓存键：同一节内容 + 同音色得到同一个 key。 */
export async function narrationKey(voiceKey, script) {
  const data = new TextEncoder().encode(`${voiceKey}::${script}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}
