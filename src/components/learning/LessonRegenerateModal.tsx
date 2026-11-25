import { useState } from 'react';
import type { FormEvent } from 'react';
import { LoaderCircle, Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { aiApi } from '@/lib/learningApi';
import type { Lesson } from '@/types/learning';

const suggestions = ['讲得更简单', '补一个具体产线案例', '把测验换成排障题', '增加参数与判断标准'];

export function LessonRegenerateModal({
  courseId,
  lesson,
  onClose,
  onSaved,
}: {
  courseId: string;
  lesson: Lesson;
  onClose: () => void;
  onSaved: (lesson: Lesson) => void;
}) {
  const [instruction, setInstruction] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const updated = await aiApi.regenerateLesson(courseId, lesson.id, instruction);
      onSaved(updated);
      onClose();
    } catch (reason) {
      setSaving(false);
      setError(reason instanceof Error ? reason.message : '本节重写失败，请重试');
    }
  };

  return (
    <Modal title="重写这一节" description="只重写本节，课程结构和其他章节不变。" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5 p-6 sm:p-7">
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-[11px] leading-5 text-amber-900">
          <p className="font-semibold">
            重写会清空本节所有学习者的旧作答、复习计划和完成状态，需要重新完成。
          </p>
          {lesson.citations?.length ? (
            <p className="mt-1">
              本节现有的 {lesson.citations.length}{' '}
              处原文引用会被移除；如果还需要引用，请重新导入资料生成。
            </p>
          ) : null}
        </div>

        <div>
          <span className="mb-2 block text-xs font-semibold text-zinc-600">想怎么改？</span>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setInstruction(suggestion)}
                className="rounded-full border border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-600 hover:border-violet-300 hover:text-violet-700"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <textarea
            value={instruction}
            onChange={(event) => {
              setInstruction(event.target.value);
              if (error) setError('');
            }}
            rows={4}
            maxLength={1000}
            placeholder="例如：把染色和拉伸的参数讲得更具体，补一个产线异常排查案例，测验换成计算题。留空则做一次整体优化。"
            className="mt-3 w-full resize-none rounded-xl border border-zinc-200 bg-white px-3.5 py-3 text-sm leading-6 outline-none placeholder:text-zinc-300 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />
          <p className="mt-1 text-right text-[10px] text-zinc-400">{instruction.length} / 1000</p>
        </div>

        {error ? <p className="text-xs font-medium text-red-600">{error}</p> : null}

        <div className="flex justify-end gap-3 border-t border-zinc-100 pt-5">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-11 rounded-xl border border-zinc-200 px-5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}
            {saving ? '正在重写…' : '开始重写'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
