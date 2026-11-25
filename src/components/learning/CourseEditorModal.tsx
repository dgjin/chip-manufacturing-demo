import { useState } from 'react';
import type { FormEvent } from 'react';
import { Modal } from '@/components/ui/Modal';
import { useLearning } from '@/context/LearningContext';
import { defaultCategories, difficultyOptions } from '@/lib/courseGenerator';
import type { Course, Difficulty } from '@/types/learning';

export function CourseEditorModal({ course, onClose }: { course: Course; onClose: () => void }) {
  const { updateCourse, notify } = useLearning();
  const [title, setTitle] = useState(course.title);
  const [category, setCategory] = useState(course.category);
  const [description, setDescription] = useState(course.description);
  const [difficulty, setDifficulty] = useState<Difficulty>(course.difficulty);
  const [error, setError] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError('课程名称不能为空');
      return;
    }
    updateCourse(course.id, {
      title: title.trim(),
      category,
      description: description.trim(),
      difficulty,
    });
    notify('课程信息已更新');
    onClose();
  };

  return (
    <Modal
      title="编辑课程信息"
      description="调整展示信息，不会影响已有的学习进度。"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-6 sm:p-7">
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-zinc-600">课程名称</span>
          <input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setError('');
            }}
            className="h-11 w-full rounded-xl border border-zinc-200 px-3.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            aria-invalid={Boolean(error)}
          />
          {error && <span className="mt-1.5 block text-xs text-red-600">{error}</span>}
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-2 block text-xs font-semibold text-zinc-600">内容类别</span>
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              {[...new Set([...defaultCategories, course.category])].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            <span className="mb-2 block text-xs font-semibold text-zinc-600">难度</span>
            <select
              value={difficulty}
              onChange={(event) => setDifficulty(event.target.value as Difficulty)}
              className="h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              {difficultyOptions.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block">
          <span className="mb-2 block text-xs font-semibold text-zinc-600">课程简介</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            className="w-full resize-none rounded-xl border border-zinc-200 px-3.5 py-3 text-sm leading-6 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
          />
        </label>
        <div className="flex justify-end gap-3 border-t border-zinc-100 pt-5">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-zinc-200 px-5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50"
          >
            取消
          </button>
          <button
            type="submit"
            className="h-11 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-violet-700"
          >
            保存修改
          </button>
        </div>
      </form>
    </Modal>
  );
}
