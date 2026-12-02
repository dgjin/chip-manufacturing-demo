import { BookOpen, FileText, Headphones, Keyboard, Sparkles, Volume2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';

const sections = [
  {
    icon: Sparkles,
    title: '怎么生成一门课',
    body: '在首页输入学习主题，技术/工艺类要先上传权威资料并填来源类型与出版方；通识类可以不上传。生成后先到草稿页确认，再放进内容库。',
  },
  {
    icon: FileText,
    title: '资料要传什么',
    body: '标准、教材、设备手册、专利或公开网页都行。线上支持 TXT / MD 和网页链接，PDF / Word 请用本地服务解析；传完要填来源类型、出版方与发布年份。',
  },
  {
    icon: BookOpen,
    title: '一节课程长什么样',
    body: '每节 5 段：3 段讲解 + 案例演示 + 动手练习，配 2 段可交互动画（原理 + 生产过程）和 3–5 道测验。参数都会标「典型值 / 属推断」。',
  },
  {
    icon: Volume2,
    title: '语音与动画',
    body: '每节可以「AI 朗读」，四种音色（温暖女声 / 轻快女声 / 自然男声 / 播音男声），可调语速；动画支持播放、暂停、重播与逐步跳转。',
  },
  {
    icon: Headphones,
    title: '学习与复习',
    body: '答完题会按间隔重复安排复习，首页「今日复习」按到期时间推送；学习统计里能看掌握度和正确率。',
  },
  {
    icon: Keyboard,
    title: '账号与模型',
    body: '昵称、密码和大模型配置都在侧边栏「我的账号」里维护；密钥加密存在服务端，只用于你自己的生成请求。',
  },
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal
      title="怎么用知序"
      description="六件事，看完就能上手。"
      size="lg"
      onClose={onClose}
    >
      <div className="space-y-3 p-6 pt-4">
        {sections.map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/60 p-4">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-violet-600 ring-1 ring-zinc-200">
              <Icon size={17} />
            </span>
            <div>
              <p className="text-sm font-semibold text-zinc-800">{title}</p>
              <p className="mt-1 text-xs leading-6 text-zinc-500">{body}</p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
