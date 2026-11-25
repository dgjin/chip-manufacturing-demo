import type { Course } from '@/types/learning';

export interface DraftRound {
  instruction: string;
  lessonIds: string[];
  createdAt: string;
}

export interface CourseDraft {
  course: Course;
  rounds: DraftRound[];
  createdAt: string;
  updatedAt: string;
}

const DRAFT_KEY = 'zhixu-course-draft-v1';

function draftKey(userId: string) {
  return `${DRAFT_KEY}:${userId}`;
}

function isDraft(value: unknown): value is CourseDraft {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CourseDraft>;
  return Boolean(
    candidate.course &&
    typeof candidate.course === 'object' &&
    typeof candidate.course.id === 'string' &&
    typeof candidate.course.title === 'string' &&
    Array.isArray(candidate.course.lessons) &&
    candidate.course.lessons.length > 0
  );
}

export function loadDraft(userId: string | null | undefined): CourseDraft | null {
  if (!userId) return null;
  try {
    const raw = window.localStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isDraft(parsed)) {
      window.localStorage.removeItem(draftKey(userId));
      return null;
    }
    return { ...parsed, rounds: Array.isArray(parsed.rounds) ? parsed.rounds : [] };
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, draft: CourseDraft) {
  try {
    window.localStorage.setItem(draftKey(userId), JSON.stringify(draft));
  } catch {
    // 草稿过大或存储不可用时，页面内仍可继续操作
  }
}

export function clearDraft(userId: string) {
  try {
    window.localStorage.removeItem(draftKey(userId));
  } catch {
    // ignore
  }
}
