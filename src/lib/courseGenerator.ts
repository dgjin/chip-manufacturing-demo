import { getChipLessonMedia } from '@/data/lessonMedia';
import type {
  Course,
  CourseAccent,
  Difficulty,
  GenerateCourseInput,
  Lesson,
  LessonType,
} from '@/types/learning';

interface LessonSeed {
  title: string;
  concept: string;
  example: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface TopicBlueprint {
  keywords: string[];
  category: string;
  accent: CourseAccent;
  icon: string;
  description: string;
  lessons: LessonSeed[];
}

const blueprints: TopicBlueprint[] = [
  {
    keywords: ['芯片', '半导体', '晶圆', '光刻'],
    category: '科技前沿',
    accent: 'violet',
    icon: 'cpu',
    description: '从一粒沙到一颗芯片，理解现代半导体制造的核心工艺与系统协作。',
    lessons: [
      {
        title: '从沙子到晶圆：纯度的艺术',
        concept:
          '芯片起点是高纯单晶硅。石英砂先被还原为冶金级硅，再经化学提纯和直拉法生长为单晶硅棒，最后切片、研磨与抛光成晶圆。',
        example:
          '把晶圆想象成一张绝对平整的画布：后续所有微细结构都要建立在这张画布上，因此表面缺陷会直接影响成品率。',
        question: '为什么晶圆制造要追求极高的纯度和表面平整度？',
        options: ['让后续微结构稳定成型', '让晶圆颜色更均匀', '降低运输重量', '增加导电金属含量'],
        correctIndex: 0,
        explanation: '杂质和表面缺陷会在后续工艺中被放大，影响图形精度、器件性能与良率。',
      },
      {
        title: '光刻：用光绘制微观世界',
        concept:
          '光刻通过涂胶、曝光、显影，把掩模版上的电路图形转移到光刻胶。曝光波长、数值孔径和工艺控制共同决定可分辨的图形尺寸。',
        example:
          '它类似一次极其精密的投影：不是直接把电路“刻”出来，而是先形成保护图案，为下一步刻蚀或注入指明区域。',
        question: '光刻步骤直接形成的图形位于哪里？',
        options: ['光刻胶层', '硅片内部', '金属导线中', '封装外壳上'],
        correctIndex: 0,
        explanation: '曝光与显影先在光刻胶层形成图形，再通过后续工艺把图形转移到晶圆材料中。',
      },
      {
        title: '刻蚀与注入：雕刻并改变硅',
        concept:
          '刻蚀移除未被保护的材料，形成沟槽或接触孔；离子注入则把特定杂质引入硅中，精确调节局部电学性质。两者共同塑造器件结构。',
        example:
          '光刻胶像模板，刻蚀负责“去掉”，离子注入负责“改变”。一个塑造几何形状，一个调节材料属性。',
        question: '刻蚀与离子注入的主要区别是什么？',
        options: [
          '前者移除材料，后者改变局部电学性质',
          '两者都只负责清洗',
          '前者用于封装，后者用于运输',
          '两者可以完全互相替代',
        ],
        correctIndex: 0,
        explanation: '刻蚀处理材料形貌，离子注入改变掺杂浓度，两者目的不同且需要协同。',
      },
      {
        title: '薄膜与互连：搭建立体电路',
        concept:
          '薄膜沉积在晶圆表面增加绝缘或导电层，化学机械抛光让表面重新平坦，金属化再把分散的器件连接成完整电路。',
        example:
          '器件像城市里的建筑，金属互连像道路和桥梁。多层结构必须反复“建造—整平—连接”，才能稳定协作。',
        question: '为什么多层互连过程中需要化学机械抛光？',
        options: [
          '恢复表面平坦度，保证后续工艺精度',
          '给芯片染色',
          '提高硅棒长度',
          '替代所有测试步骤',
        ],
        correctIndex: 0,
        explanation: '层数增加会带来表面起伏，平坦化能为后续光刻和沉积提供可靠基础。',
      },
      {
        title: '封装：为芯片建立保护系统',
        concept:
          '封装不仅保护脆弱晶粒，还负责电气连接、机械支撑与热量导出。不同封装形式是在体积、成本、性能和可靠性之间做权衡。',
        example:
          '高性能计算芯片关注高速信号和散热，移动设备则更重视厚度与功耗，因此没有一种封装适合所有场景。',
        question: '封装的核心作用不包括哪一项？',
        options: ['提高硅料纯度', '提供电气连接', '辅助散热', '保护晶粒'],
        correctIndex: 0,
        explanation: '硅料提纯发生在晶圆制造之前，不属于封装环节。',
      },
      {
        title: '测试与良率：让质量可度量',
        concept:
          '晶圆测试识别电路缺陷，封装后测试验证真实工作状态。良率综合反映设计、设备、材料和过程控制，是制造经营的重要指标。',
        example:
          '当某区域缺陷集中出现时，工程团队会结合设备记录与工艺参数定位原因，而不是简单提高测试淘汰阈值。',
        question: '面对良率下降，最合理的第一步是什么？',
        options: [
          '分析缺陷分布并追溯工艺数据',
          '直接放宽测试标准',
          '停止记录异常',
          '只更换包装材料',
        ],
        correctIndex: 0,
        explanation: '数据驱动的缺陷分析能帮助找到根因，放宽标准只会隐藏问题。',
      },
    ],
  },
  {
    keywords: ['心理', '认知', '记忆', '行为'],
    category: '心理认知',
    accent: 'rose',
    icon: 'brain',
    description: '用心理学理解注意力、记忆与决策，把认知规律转化为可实践的方法。',
    lessons: [
      {
        title: '注意力不是无限资源',
        concept:
          '注意力具有选择性。任务切换会留下“注意残留”，让一部分认知资源停留在上一任务中，从而降低当前任务的表现。',
        example:
          '学习时频繁查看消息，即使每次只有几秒，也需要额外时间重新建立上下文。关闭非必要提醒通常比强迫自己更专注更有效。',
        question: '减少任务切换最有效的环境设计是什么？',
        options: [
          '移走非必要提醒与干扰源',
          '同时打开更多资料',
          '不断更换学习任务',
          '依赖意志力硬撑',
        ],
        correctIndex: 0,
        explanation: '环境设计减少触发切换的线索，比持续消耗意志力更稳定。',
      },
      {
        title: '记忆需要提取，而非重复观看',
        concept:
          '提取练习是主动从记忆中回忆信息。相比反复阅读，它能更明显地增强长期保持，并暴露尚未真正掌握的部分。',
        example: '读完一章后合上资料，用自己的话写出三个核心观点，再对照原文查漏补缺。',
        question: '下列哪种做法属于提取练习？',
        options: ['合上资料回忆核心观点', '重复划线同一段文字', '从头再读一遍', '把字体调大'],
        correctIndex: 0,
        explanation: '只有主动回忆是在执行提取，重复阅读主要增强熟悉感。',
      },
      {
        title: '间隔学习对抗遗忘',
        concept:
          '把练习分散到多个时间点，并在即将遗忘时再次提取，通常比一次性集中学习更利于长期记忆。',
        example: '同一内容可以在当天、两天后、一周后逐步复习，根据回忆难度调整间隔。',
        question: '间隔学习的关键是什么？',
        options: [
          '跨时间多次主动复习',
          '在一天内尽量延长学习',
          '只在考前集中练习',
          '每次更换完全不同的主题',
        ],
        correctIndex: 0,
        explanation: '分散练习与主动提取结合，能让记忆在反复重建中变得更稳固。',
      },
      {
        title: '识别决策中的认知偏差',
        concept:
          '确认偏差让人更容易寻找支持既有观点的信息。通过主动寻找反证和记录预测，可以降低偏差对判断的影响。',
        example: '做决策前写下“什么证据会证明我错了”，并专门寻找这些证据。',
        question: '哪种做法最能对抗确认偏差？',
        options: [
          '主动寻找能推翻当前判断的证据',
          '只阅读赞同自己的评论',
          '忽略与观点冲突的数据',
          '迅速跟随多数人的选择',
        ],
        correctIndex: 0,
        explanation: '主动寻找反证能打破单向的信息筛选，让判断接受更完整的检验。',
      },
    ],
  },
  {
    keywords: ['摄影', '构图', '拍照', '相机'],
    category: '视觉艺术',
    accent: 'orange',
    icon: 'camera',
    description: '从观察光线到组织画面，用可练习的方法拍出更清晰、更有表达的照片。',
    lessons: [
      {
        title: '先确定画面的视觉主体',
        concept:
          '构图首先回答“希望观众看哪里”。主体可以通过位置、明暗、色彩、清晰度或大小对比被突出。',
        example: '拍摄街头人物时，等待人物进入一块明亮背景，往往比盲目靠近更能形成清晰主体。',
        question: '构图时最先应该明确什么？',
        options: ['希望观众关注的视觉主体', '相机品牌', '照片文件大小', '滤镜数量'],
        correctIndex: 0,
        explanation: '主体决定画面组织方式，其他构图元素都应服务于表达。',
      },
      {
        title: '用线条与层次组织空间',
        concept: '引导线把视线带向主体，前景、中景和背景的分离则让二维照片产生空间感。',
        example: '利用道路作为引导线，同时保留近处树叶作前景，画面会比只有道路和远山更有纵深。',
        question: '增强照片空间层次的常见方法是什么？',
        options: ['安排前景、中景与背景', '让所有物体重叠', '只拍摄纯平面', '关闭所有光线'],
        correctIndex: 0,
        explanation: '不同距离的元素形成遮挡和尺度关系，能帮助观众感知空间。',
      },
      {
        title: '理解光线的方向与质感',
        concept:
          '顺光呈现均匀细节，侧光强调纹理和体积，逆光勾勒轮廓并营造氛围。光线方向比“亮不亮”更影响画面表达。',
        example: '拍建筑细节时，低角度侧光会让浅浮雕产生清晰阴影，更容易表现纹理。',
        question: '如果想突出物体表面的纹理，优先尝试哪种光？',
        options: ['侧光', '完全正面的均匀光', '无差别提高曝光', '遮住全部光源'],
        correctIndex: 0,
        explanation: '侧光会形成细微明暗变化，从而突出表面起伏。',
      },
      {
        title: '用组照建立完整叙事',
        concept:
          '组照需要在全景、近景、细节和转折之间变化，让不同画面承担不同信息，而不是重复同一种视角。',
        example: '记录一家老店，可以从街道全景开始，再拍匠人动作、工具细节，最后以打烊场景收束。',
        question: '一组叙事照片最需要避免什么？',
        options: [
          '所有照片都使用相同视角和信息',
          '包含环境与细节',
          '安排开头和结尾',
          '保持视觉风格统一',
        ],
        correctIndex: 0,
        explanation: '重复信息会削弱节奏，视角和内容变化才能推进叙事。',
      },
    ],
  },
  {
    keywords: ['数据', '统计', '分析', '图表'],
    category: '商业思维',
    accent: 'blue',
    icon: 'chart',
    description: '学会提出问题、辨别指标和解释数据，让数字真正服务于判断。',
    lessons: [
      {
        title: '先定义问题，再选择数据',
        concept:
          '数据分析从决策问题开始。先明确对象、时间范围与期望行动，再决定需要哪些数据，能避免“有数据却没有答案”。',
        example: '与其问“用户数据能说明什么”，不如问“新用户首周流失主要集中在哪一步”。',
        question: '数据分析最合理的起点是什么？',
        options: [
          '明确需要支持的决策问题',
          '先画最多的图表',
          '收集所有可获得的数据',
          '直接寻找显著相关',
        ],
        correctIndex: 0,
        explanation: '清晰问题决定分析边界，也决定哪些指标真正有用。',
      },
      {
        title: '警惕平均数隐藏的信息',
        concept:
          '平均数概括集中趋势，却会掩盖分布、极端值和群体差异。结合中位数、分位数与分布图，才能更完整地理解数据。',
        example: '平均使用时长上升，可能只是少数重度用户拉高了结果，并不代表大多数用户更活跃。',
        question: '为什么分析时不能只看平均数？',
        options: [
          '它可能掩盖分布与群体差异',
          '它永远无法计算',
          '它只适用于日期',
          '它会自动删除异常值',
        ],
        correctIndex: 0,
        explanation: '相同平均数可以来自完全不同的分布，需要其他统计视角补充。',
      },
      {
        title: '相关关系不等于因果关系',
        concept:
          '两个变量同时变化，可能来自共同原因、反向因果或偶然。时间顺序、机制证据和对照实验有助于进一步判断因果。',
        example: '冰淇淋销量与游泳事故同时上升，可能都受气温影响，而不是冰淇淋导致事故。',
        question: '发现两个指标高度相关后，下一步应当怎样？',
        options: [
          '检查共同原因并寻找因果证据',
          '立即宣称一个导致另一个',
          '删除其中一个指标',
          '只保留支持假设的数据',
        ],
        correctIndex: 0,
        explanation: '相关只是线索，因果判断需要额外机制与证据。',
      },
      {
        title: '让图表服务一个清晰结论',
        concept:
          '有效图表要匹配比较关系，减少装饰，并通过标题和标注帮助读者理解重点，而不是让读者自行寻找结论。',
        example:
          '比较类别大小可用条形图，观察连续时间变化可用折线图；不要为了让画面丰富而混用无关图形。',
        question: '选择图表类型时最重要的依据是什么？',
        options: [
          '希望表达的数据关系',
          '颜色数量是否足够',
          '能否添加立体效果',
          '图形是否越复杂越好',
        ],
        correctIndex: 0,
        explanation: '图形编码应匹配比较、趋势、分布或构成等具体表达任务。',
      },
    ],
  },
  {
    keywords: ['日语', '日文', '语言', '外语'],
    category: '语言文化',
    accent: 'green',
    icon: 'languages',
    description: '从发音、假名到日常表达，在真实语境中迈出日语学习的第一步。',
    lessons: [
      {
        title: '建立日语发音的节奏感',
        concept:
          '日语以音拍为节奏单位，每个音拍长度相对稳定。拨音、促音和长音都占一个音拍，不能随意压缩。',
        example:
          'がっこう（学校）包含四个音拍：が、っ、こ、う。练习时应均匀打拍，而不是按汉字数量朗读。',
        question: '日语发音练习中，音拍的核心要求是什么？',
        options: [
          '保持各音拍长度相对稳定',
          '每个词读得越快越好',
          '忽略促音和长音',
          '只按汉字数量划分节奏',
        ],
        correctIndex: 0,
        explanation: '稳定音拍有助于正确表达词义，也让听者更容易理解。',
      },
      {
        title: '假名学习要与声音绑定',
        concept:
          '平假名和片假名都表示音节。学习时同时建立字形、读音和简单词语的联系，比单独背表格更容易提取。',
        example: '学习「あ」时，同时听读音并放进「あさ（早晨）」这样的短词中练习。',
        question: '记忆假名更有效的方式是什么？',
        options: [
          '把字形、读音和词语一起练习',
          '只抄写不发音',
          '只背排列顺序',
          '等到全部学完再听声音',
        ],
        correctIndex: 0,
        explanation: '多通道联结能减少“看得懂却听不出”的断层。',
      },
      {
        title: '用句型组织第一批表达',
        concept: '初学阶段先掌握少量高频句型，再替换其中的名词和时间词，可以快速形成可用表达。',
        example: '掌握「私は〜です」后，可以替换职业或身份，再通过「〜ではありません」表达否定。',
        question: '高频句型学习的主要价值是什么？',
        options: [
          '提供可替换的表达框架',
          '替代一切词汇学习',
          '让语法规则不再存在',
          '保证任何场合都礼貌',
        ],
        correctIndex: 0,
        explanation: '句型把语法组织成可复用框架，但仍需结合词汇与语境。',
      },
      {
        title: '在真实语境中练习听说',
        concept:
          '语言知识需要转化为即时理解。短句精听、跟读和情境替换能同时训练声音识别与口头提取。',
        example:
          '选择二十秒左右的日常对话，先听关键词，再对照文本跟读，最后替换人物与地点重新表达。',
        question: '短句跟读之后，哪一步最能促进主动表达？',
        options: ['替换语境中的信息重新造句', '永久停止听力练习', '只复制文本', '跳过理解直接加速'],
        correctIndex: 0,
        explanation: '替换练习要求主动提取语言，把模仿转化为自己的表达。',
      },
    ],
  },
  {
    keywords: ['咖啡', '手冲', '萃取', '烘焙'],
    category: '生活美学',
    accent: 'cyan',
    icon: 'coffee',
    description: '理解豆种、研磨与萃取的关系，用稳定方法冲出一杯适合自己的咖啡。',
    lessons: [
      {
        title: '从风味目标理解咖啡豆',
        concept:
          '产区、处理法与烘焙度共同塑造风味。浅焙通常更突出酸质和产地特征，深焙则强化烘焙带来的醇厚与苦甜。',
        example: '喜欢明亮果酸时可以优先尝试浅焙水洗豆，但最终仍应以自己的感官体验为准。',
        question: '选择咖啡豆时最合理的依据是什么？',
        options: ['自己的风味目标与实际品尝', '只看包装颜色', '认为越深焙越高级', '忽略烘焙日期'],
        correctIndex: 0,
        explanation: '风味偏好是选择起点，新鲜度与实际品尝能帮助持续校准。',
      },
      {
        title: '研磨度决定接触与流速',
        concept:
          '研磨越细，颗粒表面积越大，同时粉层阻力通常也更大。研磨度需要与冲煮方式、粉水比和时间共同调整。',
        example: '手冲流速异常快且味道偏淡时，可以在其他条件不变的情况下略调研磨，再比较结果。',
        question: '调整研磨度时为什么要一次只改一个变量？',
        options: [
          '便于判断变化来自哪里',
          '因为其他参数永远不能改',
          '为了让咖啡更苦',
          '为了省去记录',
        ],
        correctIndex: 0,
        explanation: '单变量调整让因果关系更清晰，便于复现理想结果。',
      },
      {
        title: '萃取是风味物质的释放过程',
        concept:
          '萃取不足常表现为尖锐酸感和单薄，过度萃取可能出现苦涩与干燥。粉水比、水温、研磨和接触时间都会参与影响。',
        example: '同一支豆出现明显涩感时，先记录全部参数，再尝试略粗研磨或缩短接触时间。',
        question: '一杯咖啡出现明显苦涩时，哪项排查更合理？',
        options: [
          '记录参数并检查是否过度萃取',
          '立即加入更多咖啡粉',
          '不做记录同时改变所有参数',
          '认定咖啡豆一定有问题',
        ],
        correctIndex: 0,
        explanation: '先记录再小幅调整，能区分豆子、设备和参数带来的不同影响。',
      },
      {
        title: '建立自己的冲煮记录系统',
        concept: '稳定记录豆量、水量、研磨、水温、时间和风味，能把偶然的好喝转化为可复现的方法。',
        example: '每次只写少量关键参数和一句风味感受，长期积累比复杂但无法坚持的表格更有效。',
        question: '冲煮记录最重要的价值是什么？',
        options: [
          '帮助复现并持续调整风味',
          '替代感官判断',
          '证明参数越复杂越好',
          '让所有咖啡味道一致',
        ],
        correctIndex: 0,
        explanation: '记录连接操作与感官结果，让经验可以被回顾和复用。',
      },
    ],
  },
];

const genericStageNames = [
  '建立知识地图',
  '理解核心概念',
  '拆解运行机制',
  '进入真实情境',
  '完成实践应用',
  '复盘与迁移',
];

function getGenericLessons(topic: string): LessonSeed[] {
  return genericStageNames.map((title, index) => ({
    title: `${title}${index === 0 ? `：认识${topic}` : ''}`,
    concept: `学习${topic}的第${index + 1}步，是把“${title}”转化为可观察、可练习的小任务。先识别关键对象与关系，再用自己的话解释，最后通过具体情境检验理解。`,
    example: `选择一个你熟悉的${topic}案例，写下“我观察到什么、它为什么发生、我能如何应用”。这个三步框架能帮助你将信息与真正的理解区分开。`,
    question: `在“${title}”阶段，哪种学习方式最有效？`,
    options: [
      '主动解释并用案例检验',
      '只收藏资料而不回顾',
      '跳过问题直接背结论',
      '同时学习大量无关主题',
    ],
    correctIndex: 0,
    explanation: `主动解释会暴露理解空白，案例检验则帮助你把${topic}的知识迁移到新情境。`,
  }));
}

function findBlueprint(topic: string, category: string): TopicBlueprint {
  const matched = blueprints.find((blueprint) =>
    blueprint.keywords.some((keyword) => topic.toLowerCase().includes(keyword.toLowerCase()))
  );
  if (matched) return matched;
  return {
    keywords: [],
    category: category || '通识素养',
    accent: 'violet',
    icon: 'book',
    description: `围绕「${topic}」建立清晰的知识路径，通过概念解释、真实案例与互动测验逐步掌握。`,
    lessons: getGenericLessons(topic),
  };
}

function createLessons(
  topic: string,
  seeds: LessonSeed[],
  count: number,
  prefix: string,
  prompt: string,
  difficulty: Difficulty
): Lesson[] {
  const source = [...seeds];
  if (source.length < count) source.push(...getGenericLessons(topic));

  return source.slice(0, count).map((seed, index) => {
    const types: LessonType[] = ['概念学习', '互动实践', '概念学习', '知识测验'];
    const difficultyGuidance: Record<Difficulty, string> = {
      入门: '先通过直观类比建立整体认识，不急于记忆术语。',
      进阶: '进一步分析概念之间的关系，并比较不同情境下的变化。',
      挑战: '主动检查结论的边界条件，尝试反驳或改进现有解释。',
    };
    return {
      id: `${prefix}-lesson-${index + 1}`,
      title: seed.title,
      duration: 6 + (index % 3) * 2,
      type: types[index % types.length],
      intro: `本节聚焦「${seed.title}」。${difficultyGuidance[difficulty]}你将理解核心机制，并通过一个具体案例把知识转化为可应用的判断。`,
      sections: [
        { heading: '核心概念', content: seed.concept },
        {
          heading: '把知识放进情境',
          content: `${seed.example} 试着暂停片刻，用自己的话复述其中的因果关系，再继续向下学习。`,
        },
        {
          heading: prompt.trim() ? '按你的要求练一次' : '完成一次主动练习',
          content: prompt.trim()
            ? `结合你提出的“${prompt.trim()}”，选择一个与${topic}相关的实例，分别写下关键概念、具体例子和一个仍想追问的问题。完成后对照本节内容检查自己的解释。`
            : `选择一个与${topic}相关的实例，用三句话说明“它是什么、为什么这样运作、可以怎样应用”。这一步不追求完整，重点是暴露理解中的空白。`,
        },
      ],
      keyPoints: [
        seed.concept.split('。')[0],
        '先观察关键对象与关系，再形成自己的解释',
        '通过一次主动回忆或实践检验掌握程度',
      ],
      example: seed.example,
      media: /芯片|半导体|晶圆|光刻/.test(topic) ? getChipLessonMedia(index) : undefined,
      quiz: {
        question: seed.question,
        options: seed.options,
        correctIndex: seed.correctIndex,
        explanation: seed.explanation,
      },
    };
  });
}

export function buildCourse(input: GenerateCourseInput, id?: string, createdAt?: string): Course {
  const topic = input.topic.trim();
  const blueprint = findBlueprint(topic, input.category);
  const courseId = id ?? `course-${Date.now()}`;
  const now = createdAt ?? new Date().toISOString();
  return {
    id: courseId,
    ownerId: null,
    ownerName: null,
    visibility: 'private',
    title: topic,
    topic,
    category: input.category || blueprint.category,
    description: input.prompt.trim()
      ? `${blueprint.description} 本课程特别关注：${input.prompt.trim()}`
      : blueprint.description,
    difficulty: input.difficulty,
    accent: blueprint.accent,
    icon: blueprint.icon,
    lessons: createLessons(
      topic,
      blueprint.lessons,
      input.lessonCount,
      courseId,
      input.prompt,
      input.difficulty
    ),
    createdAt: now,
    updatedAt: now,
    favorite: false,
    completedLessonIds: [],
    notes: {},
    source: id ? 'sample' : 'generated',
    prompt: input.prompt.trim() || undefined,
  };
}

export const topicSuggestions = [
  '量子计算入门',
  '手机摄影构图',
  '高效记忆方法',
  '手冲咖啡',
  '日语零基础',
];
export const defaultCategories = [
  '通识素养',
  '科技前沿',
  '心理认知',
  '视觉艺术',
  '商业思维',
  '语言文化',
  '生活美学',
];
export const difficultyOptions: Difficulty[] = ['入门', '进阶', '挑战'];
