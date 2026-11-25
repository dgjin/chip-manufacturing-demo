import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useLearning } from '@/context/LearningContext';
import type { Course } from '@/types/learning';

export function DeleteCourseModal({ course, onClose }: { course: Course; onClose: () => void }) {
  const { deleteCourse, notify } = useLearning();

  const handleDelete = () => {
    deleteCourse(course.id);
    notify(`已删除「${course.title}」`);
    onClose();
  };

  return (
    <Modal title="删除这门课程？" onClose={onClose} size="sm">
      <div className="p-6 sm:p-7">
        <div className="flex gap-4 rounded-2xl bg-red-50 p-4">
          <AlertTriangle className="mt-0.5 shrink-0 text-red-600" size={20} />
          <p className="text-sm leading-6 text-red-900">
            「{course.title}」及其学习进度、笔记会被一并删除，此操作无法撤销。
          </p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-zinc-200 px-5 text-sm font-semibold text-zinc-600 hover:bg-zinc-50"
          >
            保留课程
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="h-11 rounded-xl bg-red-600 px-5 text-sm font-semibold text-white hover:bg-red-700"
          >
            确认删除
          </button>
        </div>
      </div>
    </Modal>
  );
}
