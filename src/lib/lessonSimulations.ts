// 课程模拟挂载表：按 lessonId 指定用哪个模拟模型。
// 放在前端而不是课程 JSON 里，是为了不改库表结构；生成课暂不支持模拟。
export const lessonSimulations: Record<
  string,
  { model: 'implant-profile' | 'adhesive-peel'; title?: string }
> = {
  'xinmei-l3': {
    model: 'adhesive-peel',
    title: '拖一拖：涂布量和熟化时间怎么决定剥离力',
  },
  'kaishitong-l5': {
    model: 'implant-profile',
    title: '拖一拖：能量、剂量、倾角怎么改变结深',
  },
};
