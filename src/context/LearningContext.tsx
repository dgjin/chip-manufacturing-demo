import { useAuth } from '@/context/AuthContext';
import { withOriginalCourseMedia } from '@/data/lessonMedia';
import { seedCourses } from '@/data/seedCourses';
import { learningApi } from '@/lib/learningApi';
import type {
  Course,
  CourseUpdate,
  CourseVisibility,
  Lesson,
  QuizAttemptInput,
  QuizAttemptResult,
} from '@/types/learning';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

const LEGACY_STORAGE_KEY = 'zhixu-learning-courses-v1';
const CACHE_PREFIX = 'zhixu-learning-cache-v2';
const NOTE_SAVE_DELAY = 600;

export type StorageStatus = 'connecting' | 'online' | 'offline';

interface LearningContextValue {
  courses: Course[];
  storageStatus: StorageStatus;
  storageError: string;
  addCourse: (course: Course) => void;
  deleteCourse: (courseId: string) => void;
  toggleFavorite: (courseId: string) => void;
  toggleCourseVisibility: (courseId: string) => void;
  updateCourse: (courseId: string, update: CourseUpdate) => void;
  toggleLessonComplete: (courseId: string, lessonId: string) => void;
  replaceLesson: (courseId: string, lesson: Lesson) => void;
  setLastLesson: (courseId: string, lessonId: string) => void;
  saveNote: (courseId: string, lessonId: string, note: string) => void;
  recordAttempt: (input: QuizAttemptInput) => Promise<QuizAttemptResult | null>;
  resetProgress: (courseId: string) => void;
  notify: (message: string) => void;
}

const LearningContext = createContext<LearningContextValue | null>(null);

function normalizeCourse(course: Course): Course {
  return withOriginalCourseMedia({
    ...course,
    ownerId: course.ownerId ?? null,
    ownerName: course.ownerName ?? null,
    visibility: course.visibility ?? (course.source === 'sample' ? 'shared' : 'private'),
  });
}

function parseCourses(stored: string | null): Course[] {
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (course): course is Course =>
          typeof course === 'object' &&
          course !== null &&
          'id' in course &&
          'lessons' in course &&
          Array.isArray(course.lessons)
      )
      .map(normalizeCourse);
  } catch {
    return [];
  }
}

function cacheKey(scope: string) {
  return `${CACHE_PREFIX}:${scope}`;
}

function loadCache(scope: string) {
  return parseCourses(window.localStorage.getItem(cacheKey(scope)));
}

function loadLegacyCourses() {
  const stored = window.localStorage.getItem(LEGACY_STORAGE_KEY);
  return stored ? parseCourses(stored) : seedCourses.map(normalizeCourse);
}

export function LearningProvider({ children }: { children: ReactNode }) {
  const { user, authLoading } = useAuth();
  const userId = user?.id || null;
  const scope = userId || 'anonymous';
  const [courses, setCourses] = useState<Course[]>([]);
  const [loadedScope, setLoadedScope] = useState('');
  const [toast, setToast] = useState('');
  const [storageStatus, setStorageStatus] = useState<StorageStatus>('connecting');
  const [storageError, setStorageError] = useState('');
  const noteTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const notify = useCallback((message: string) => setToast(message), []);

  const runPersistence = useCallback(
    (operation: Promise<unknown>) => {
      void operation
        .then(() => {
          setStorageStatus('online');
          setStorageError('');
        })
        .catch((error: unknown) => {
          setStorageStatus('offline');
          setStorageError(error instanceof Error ? error.message : '数据库连接失败');
          notify(error instanceof Error ? error.message : '保存失败，请检查数据库连接');
        });
    },
    [notify]
  );

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    for (const timer of noteTimers.current.values()) clearTimeout(timer);
    noteTimers.current.clear();

    async function synchronize() {
      const cachedCourses = loadCache(scope);
      try {
        let remoteCourses = (await learningApi.getState()).map(normalizeCourse);
        if (userId) {
          const migrationMarker = `zhixu-learning-legacy-migrated:${userId}`;
          const legacyCourses = window.localStorage.getItem(migrationMarker)
            ? []
            : loadLegacyCourses();
          // 服务端已经有课程时，不再把本地缓存「补」回去：课程被删掉后，
          // 任何打开过的浏览器都会把旧缓存重新导入，等于删不掉。
          // 只有在服务端一门课都没有（新账号/首次迁移）时才导入本地缓存。
          const candidates = [
            ...(remoteCourses.length === 0 ? cachedCourses : []),
            ...legacyCourses,
          ]
            .filter(
              (course) =>
                course.source === 'generated' &&
                (!course.ownerId || course.ownerId === userId) &&
                !remoteCourses.some((remote) => remote.id === course.id)
            )
            .filter(
              (course, index, collection) =>
                collection.findIndex((item) => item.id === course.id) === index
            );
          if (candidates.length) {
            await learningApi.importCourses(candidates);
            remoteCourses = (await learningApi.getState()).map(normalizeCourse);
          }
          window.localStorage.setItem(migrationMarker, '1');
        }
        if (cancelled) return;
        setCourses(remoteCourses);
        setLoadedScope(scope);
        setStorageStatus('online');
        setStorageError('');
      } catch (error) {
        if (cancelled) return;
        setCourses(cachedCourses);
        setLoadedScope(scope);
        setStorageStatus('offline');
        setStorageError(error instanceof Error ? error.message : '数据库连接失败');
      }
    }

    void synchronize();
    return () => {
      cancelled = true;
    };
  }, [authLoading, scope, userId]);

  useEffect(() => {
    if (storageStatus === 'connecting' || loadedScope !== scope) return;
    window.localStorage.setItem(cacheKey(scope), JSON.stringify(courses));
  }, [courses, loadedScope, scope, storageStatus]);

  useEffect(() => {
    const timers = noteTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const addCourse = useCallback(
    (course: Course) => {
      if (!user) {
        notify('请先登录后创建课程');
        return;
      }
      const ownedCourse: Course = {
        ...course,
        ownerId: user.id,
        ownerName: user.displayName,
        visibility: 'private',
        favorite: false,
        completedLessonIds: [],
        notes: {},
      };
      setCourses((current) => [ownedCourse, ...current]);
      runPersistence(learningApi.createCourse(ownedCourse));
    },
    [notify, runPersistence, user]
  );

  const deleteCourse = useCallback(
    (courseId: string) => {
      const course = courses.find((item) => item.id === courseId);
      if (!user || course?.ownerId !== user.id) {
        notify('只有课程创建者可以删除课程');
        return;
      }
      setCourses((current) => current.filter((item) => item.id !== courseId));
      for (const [key, timer] of noteTimers.current) {
        if (!key.startsWith(`${courseId}:`)) continue;
        window.clearTimeout(timer);
        noteTimers.current.delete(key);
      }
      runPersistence(learningApi.deleteCourse(courseId));
    },
    [courses, notify, runPersistence, user]
  );

  const toggleFavorite = useCallback(
    (courseId: string) => {
      if (!user) {
        notify('登录后即可收藏课程');
        return;
      }
      const course = courses.find((item) => item.id === courseId);
      if (!course) return;
      const favorite = !course.favorite;
      setCourses((current) =>
        current.map((item) => (item.id === courseId ? { ...item, favorite } : item))
      );
      runPersistence(learningApi.updateCourse(courseId, { favorite }));
    },
    [courses, notify, runPersistence, user]
  );

  const toggleCourseVisibility = useCallback(
    (courseId: string) => {
      const course = courses.find((item) => item.id === courseId);
      if (!user || course?.ownerId !== user.id) {
        notify('只有课程创建者可以修改共享设置');
        return;
      }
      const visibility: CourseVisibility = course.visibility === 'shared' ? 'private' : 'shared';
      setCourses((current) =>
        current.map((item) => (item.id === courseId ? { ...item, visibility } : item))
      );
      runPersistence(learningApi.updateCourse(courseId, { visibility }));
      notify(visibility === 'shared' ? '课程已共享，匿名用户也可以学习' : '课程已设为私有');
    },
    [courses, notify, runPersistence, user]
  );

  const updateCourse = useCallback(
    (courseId: string, update: CourseUpdate) => {
      const course = courses.find((item) => item.id === courseId);
      if (!user || course?.ownerId !== user.id) {
        notify('只有课程创建者可以编辑课程');
        return;
      }
      setCourses((current) =>
        current.map((item) =>
          item.id === courseId
            ? { ...item, ...update, topic: update.title, updatedAt: new Date().toISOString() }
            : item
        )
      );
      runPersistence(learningApi.updateCourse(courseId, { ...update, topic: update.title }));
    },
    [courses, notify, runPersistence, user]
  );

  const toggleLessonComplete = useCallback(
    (courseId: string, lessonId: string) => {
      if (!user) {
        notify('登录后即可保存学习进度');
        return;
      }
      const course = courses.find((item) => item.id === courseId);
      if (!course) return;
      const completed = !course.completedLessonIds.includes(lessonId);
      setCourses((current) =>
        current.map((item) => {
          if (item.id !== courseId) return item;
          return {
            ...item,
            completedLessonIds: completed
              ? [...item.completedLessonIds, lessonId]
              : item.completedLessonIds.filter((id) => id !== lessonId),
            updatedAt: new Date().toISOString(),
          };
        })
      );
      runPersistence(learningApi.setLessonProgress(courseId, lessonId, completed));
    },
    [courses, notify, runPersistence, user]
  );

  const replaceLesson = useCallback((courseId: string, lesson: Lesson) => {
    setCourses((current) =>
      current.map((course) => {
        if (course.id !== courseId) return course;
        const updated: Course = {
          ...course,
          lessons: course.lessons.map((item) =>
            item.id === lesson.id ? { ...lesson, id: item.id } : item
          ),
          completedLessonIds: course.completedLessonIds.filter((id) => id !== lesson.id),
          updatedAt: new Date().toISOString(),
        };
        return withOriginalCourseMedia(updated);
      })
    );
  }, []);

  const setLastLesson = useCallback(
    (courseId: string, lessonId: string) => {
      if (!user) return;
      const course = courses.find((item) => item.id === courseId);
      if (!course || course.lastLessonId === lessonId) return;
      setCourses((current) =>
        current.map((item) => (item.id === courseId ? { ...item, lastLessonId: lessonId } : item))
      );
      runPersistence(learningApi.updateCourse(courseId, { lastLessonId: lessonId }));
    },
    [courses, runPersistence, user]
  );

  const saveNote = useCallback(
    (courseId: string, lessonId: string, note: string) => {
      if (!user) return;
      setCourses((current) =>
        current.map((course) =>
          course.id === courseId
            ? { ...course, notes: { ...course.notes, [lessonId]: note } }
            : course
        )
      );

      const key = `${courseId}:${lessonId}`;
      const existingTimer = noteTimers.current.get(key);
      if (existingTimer) clearTimeout(existingTimer);
      const timer = setTimeout(() => {
        noteTimers.current.delete(key);
        runPersistence(learningApi.saveNote(courseId, lessonId, note));
      }, NOTE_SAVE_DELAY);
      noteTimers.current.set(key, timer);
    },
    [runPersistence, user]
  );

  const recordAttempt = useCallback(
    async (input: QuizAttemptInput) => {
      if (!user) return null;
      try {
        return await learningApi.recordAttempt(input);
      } catch (error) {
        notify(error instanceof Error ? error.message : '作答记录保存失败');
        return null;
      }
    },
    [notify, user]
  );

  const resetProgress = useCallback(
    (courseId: string) => {
      if (!user) {
        notify('登录后即可管理学习进度');
        return;
      }
      const course = courses.find((item) => item.id === courseId);
      if (!course) return;
      const firstLessonId = course.lessons[0]?.id;
      setCourses((current) =>
        current.map((item) =>
          item.id === courseId
            ? {
                ...item,
                completedLessonIds: [],
                lastLessonId: firstLessonId,
                updatedAt: new Date().toISOString(),
              }
            : item
        )
      );
      runPersistence(learningApi.resetProgress(courseId, firstLessonId));
    },
    [courses, notify, runPersistence, user]
  );

  const value = useMemo(
    () => ({
      courses,
      storageStatus,
      storageError,
      addCourse,
      deleteCourse,
      toggleFavorite,
      toggleCourseVisibility,
      updateCourse,
      toggleLessonComplete,
      replaceLesson,
      setLastLesson,
      saveNote,
      recordAttempt,
      resetProgress,
      notify,
    }),
    [
      courses,
      storageStatus,
      storageError,
      addCourse,
      deleteCourse,
      toggleFavorite,
      toggleCourseVisibility,
      updateCourse,
      toggleLessonComplete,
      replaceLesson,
      setLastLesson,
      saveNote,
      recordAttempt,
      resetProgress,
      notify,
    ]
  );

  const loading = authLoading || storageStatus === 'connecting' || loadedScope !== scope;

  return (
    <LearningContext.Provider value={value}>
      {loading ? (
        <div
          className="flex min-h-screen items-center justify-center bg-[#f6f7f4] text-sm text-zinc-500"
          role="status"
        >
          <span className="mr-3 h-2 w-2 animate-pulse rounded-full bg-violet-500" />
          正在连接数据库，同步学习数据…
        </div>
      ) : (
        children
      )}
      <div
        className={`pointer-events-none fixed bottom-24 left-1/2 z-[80] -translate-x-1/2 transition-all duration-200 lg:bottom-8 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-3 text-sm font-medium text-white shadow-xl">
          <span className="h-1.5 w-1.5 rounded-full bg-lime-300" />
          {toast}
        </div>
      </div>
    </LearningContext.Provider>
  );
}

export function useLearning() {
  const context = useContext(LearningContext);
  if (!context) throw new Error('useLearning must be used within LearningProvider');
  return context;
}
