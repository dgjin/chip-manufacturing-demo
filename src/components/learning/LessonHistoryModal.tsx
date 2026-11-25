import { useEffect, useState } from 'react';
import { History, LoaderCircle, RotateCcw } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { aiApi } from '@/lib/learningApi';
import type { Lesson, LessonVersionSummary } from '@/types/learning';

export function LessonHistoryModal({
  courseId,
  lesson,
  onClose,
  onRestored,
}: {
  courseId: string;
  lesson: Lesson;
  onClose: () => void;
  onRestored: (lesson: Lesson) => void;
}) {
  const [versions, setVersions] = useState<LessonVersionSummary[] | null>(null);
  const [error, setError] = useState('');
  const [confirmVersion, setConfirmVersion] = useState<number | null>(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    let cancelled = false;
    aiApi
      .getLessonVersions(courseId, lesson.id)
      .then((list) => {
        if (!cancelled) setVersions(list);
      })
      .catch((reason) => {
        if (cancelled) return;
        setVersions([]);
        setError(reason instanceof Error ? reason.message : '版本历史读取失败');
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, lesson.id]);

  const restore = async (version: number) => {
    setRestoring(true);
    setError('');
    try {
      const updated = await aiApi.restoreLessonVersion(courseId, lesson.id, version);
      onRestored(updated);
      onClose();
    } catch (reason) {
      setRestoring(false);
      setError(reason instanceof Error ? reason.message : '恢复失败，请重试');
    }
  };

  return (
    <Modal
      title="本节历史版本"
      description="每次重写或恢复都会留下一个版本，最多保留最近 20 个。"
      onClose={onClose}
    >
      <div className="p-6 sm:p-7">
        {!versions ? (
          <p className="flex items-center gap-2 text-sm text-zinc-500">
            <LoaderCircle size={15} className="animate-spin" />
            正在读取版本…
          </p>
        ) : versions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 p-5 text-sm text-zinc-500">
            还没有历史版本。重写本节后，旧内容会保存在这里。
          </div>
        ) : (
          <div className="space-y-3">
            {versions.map((version) => {
              const current = version.version === (lesson.contentVersion ?? 1);
              return (
                <div
                  key={version.id}
                  className={`rounded-xl border p-4 ${current ? 'border-violet-200 bg-violet-50/60' : 'border-zinc-200 bg-white'}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                        <History size={14} className="text-violet-600" />第 {version.version} 版
                        {current && (
                          <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                            当前版本
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">{version.title}</p>
                      <p className="mt-1 text-[10px] text-zinc-400">
                        {new Date(version.createdAt).toLocaleString('zh-CN')} ·{' '}
                        {version.sectionCount} 段 · {version.quizCount} 题
                      </p>
                    </div>
                    {!current && (
                      <button
                        type="button"
                        onClick={() => setConfirmVersion(version.version)}
                        disabled={restoring}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-[11px] font-semibold text-zinc-600 hover:border-violet-300 hover:text-violet-700 disabled:opacity-50"
                      >
                        <RotateCcw size={13} />
                        恢复
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {confirmVersion ? (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-[11px] leading-5 text-amber-900">
            <p className="font-semibold">恢复第 {confirmVersion} 版？</p>
            <p className="mt-1">
              恢复会清空本节所有学习者的作答、复习计划和完成状态，并生成一个新版本；当前内容仍会留在历史里。
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => void restore(confirmVersion)}
                disabled={restoring}
                className="h-9 rounded-lg bg-zinc-950 px-4 text-[11px] font-semibold text-white disabled:opacity-60"
              >
                {restoring ? '正在恢复…' : '确认恢复'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmVersion(null)}
                disabled={restoring}
                className="h-9 rounded-lg border border-zinc-200 bg-white px-4 text-[11px] font-semibold text-zinc-600"
              >
                取消
              </button>
            </div>
          </div>
        ) : null}

        {error ? <p className="mt-4 text-xs font-medium text-red-600">{error}</p> : null}
      </div>
    </Modal>
  );
}
