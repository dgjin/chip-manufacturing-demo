// 技术/工艺主题的识别规则：服务端校验与前端提示共用同一份，避免口径漂移。
export const TECHNICAL_TOPIC_PATTERN =
  /制造|工艺|材料|半导体|芯片|晶圆|偏光片|显示|电池|化工|医药|医疗|临床|法律|合规|安全|金融|投资|设备|参数|标准|检测|实验|工程|结构|电路|算法|航空|汽车|能源|注入|刻蚀|光刻|镀膜|封装|量测/i;

const REQUIRED_SOURCE_MESSAGE =
  '这个主题属于技术/工艺类，需要先上传权威资料并填写来源类型与出版方；没有来源时不生成，以免编造参数和结论。';

export function looksTechnical(topic, category = '') {
  return TECHNICAL_TOPIC_PATTERN.test(`${topic || ''} ${category || ''}`);
}

export { REQUIRED_SOURCE_MESSAGE };
