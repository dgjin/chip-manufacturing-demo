import type {
  Course,
  CourseUpdate,
  ExtractedDocument,
  GenerateCourseInput,
  GenerationJob,
  LearningAnalytics,
  LearningEffectCourse,
  LearningGraph,
  Lesson,
  LessonDemo,
  LessonVersionSummary,
  ModelConfig,
  ModelConfigInput,
  QuizAttemptInput,
  QuizAttemptResult,
  ReviewItem,
  User,
  VisualRenderResult,
} from '@/types/learning';

interface ApiRequestOptions {
  method?: string;
  body?: string | FormData;
  headers?: Record<string, string>;
}

async function request<T>(path: string, options?: ApiRequestOptions): Promise<T> {
  const isFormData = options?.body instanceof FormData;
  const response = await fetch(path, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(body?.message || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

interface AuthInput {
  email: string;
  password: string;
}

export const authApi = {
  async me() {
    const result = await request<{ user: User | null }>('/api/auth/me');
    return result.user;
  },

  async login(input: AuthInput) {
    const result = await request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return result.user;
  },

  async register(input: AuthInput & { displayName: string }) {
    const result = await request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return result.user;
  },

  logout() {
    return request<void>('/api/auth/logout', { method: 'POST' });
  },
};

export const aiApi = {
  async getConfig() {
    const result = await request<{ config: ModelConfig | null }>('/api/ai/config');
    return result.config;
  },

  async saveConfig(input: ModelConfigInput) {
    const result = await request<{ config: ModelConfig }>('/api/ai/config', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    return result.config;
  },

  testConfig() {
    return request<{ ok: boolean; model: string }>('/api/ai/config/test', { method: 'POST' });
  },

  async fetchWebSource(url: string) {
    const result = await request<{ document: ExtractedDocument }>('/api/ai/documents/fetch-url', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
    return result.document;
  },

  async startVisualRender(demo: LessonDemo) {
    const result = await request<{ jobId: string }>('/api/ai/visuals/jobs', {
      method: 'POST',
      body: JSON.stringify({ demo }),
    });
    return result.jobId;
  },

  async getVisualJob(jobId: string) {
    const result = await request<{ job: GenerationJob }>(
      `/api/ai/visuals/jobs/${encodeURIComponent(jobId)}`
    );
    return result.job;
  },

  async renderDemoVisual(demo: LessonDemo) {
    return request<VisualRenderResult>('/api/ai/visuals/render', {
      method: 'POST',
      body: JSON.stringify({ demo }),
    });
  },

  async extractDocument(file: File) {
    const body = new FormData();
    body.append('document', file);
    const result = await request<{ document: ExtractedDocument }>('/api/ai/documents/extract', {
      method: 'POST',
      body,
    });
    return result.document;
  },

  async startGeneration(input: GenerateCourseInput) {
    const result = await request<{ jobId: string }>('/api/ai/generate-course/jobs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return result.jobId;
  },

  async startRefinement(course: Course, instruction: string, lessonIds: string[]) {
    const result = await request<{ jobId: string }>('/api/ai/refine-course/jobs', {
      method: 'POST',
      body: JSON.stringify({ course, instruction, lessonIds }),
    });
    return result.jobId;
  },

  async getGenerationJob(jobId: string) {
    const result = await request<{ job: GenerationJob }>(
      `/api/ai/generate-course/jobs/${encodeURIComponent(jobId)}`
    );
    return result.job;
  },

  async cancelGeneration(jobId: string) {
    const result = await request<{ job: GenerationJob }>(
      `/api/ai/generate-course/jobs/${encodeURIComponent(jobId)}/cancel`,
      { method: 'POST' }
    );
    return result.job;
  },

  async getLessonVersions(courseId: string, lessonId: string) {
    const result = await request<{ versions: LessonVersionSummary[] }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/versions`
    );
    return result.versions;
  },

  async restoreLessonVersion(courseId: string, lessonId: string, version: number) {
    const result = await request<{ lesson: Lesson }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/versions/${version}/restore`,
      { method: 'POST' }
    );
    return result.lesson;
  },

  async regenerateLesson(courseId: string, lessonId: string, instruction: string) {
    const result = await request<{ lesson: Lesson }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/regenerate`,
      { method: 'POST', body: JSON.stringify({ instruction }) }
    );
    return result.lesson;
  },
};

export const learningApi = {
  async getState() {
    const result = await request<{ courses: Course[] }>('/api/learning/state');
    return result.courses;
  },

  async importCourses(courses: Course[]) {
    const result = await request<{ imported: number }>('/api/learning/import', {
      method: 'POST',
      body: JSON.stringify({ courses }),
    });
    return result.imported;
  },

  createCourse(course: Course) {
    return request<{ saved: boolean }>('/api/learning/courses', {
      method: 'POST',
      body: JSON.stringify({ course }),
    });
  },

  updateCourse(courseId: string, update: Partial<CourseUpdate> & Partial<Course>) {
    return request<{ saved: boolean }>(`/api/learning/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    });
  },

  deleteCourse(courseId: string) {
    return request<void>(`/api/learning/courses/${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
    });
  },

  setLessonProgress(courseId: string, lessonId: string, completed: boolean) {
    return request<{ saved: boolean }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/progress`,
      {
        method: 'PUT',
        body: JSON.stringify({ completed }),
      }
    );
  },

  saveNote(courseId: string, lessonId: string, note: string) {
    return request<{ saved: boolean }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/note`,
      {
        method: 'PUT',
        body: JSON.stringify({ note }),
      }
    );
  },

  recordAttempt(input: QuizAttemptInput) {
    return request<QuizAttemptResult>('/api/learning/attempts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getDueReviews() {
    const result = await request<{ items: ReviewItem[] }>('/api/learning/reviews');
    return result.items;
  },

  logEvent(
    type: 'lesson_viewed' | 'demo_played' | 'review_started' | 'placement_completed',
    payload: Record<string, unknown>
  ) {
    return request<void>('/api/learning/events', {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    });
  },

  async getAnalytics() {
    const result = await request<{ analytics: LearningAnalytics }>('/api/learning/analytics');
    return result.analytics;
  },

  async getGraph() {
    const result = await request<{ graph: LearningGraph }>('/api/learning/graph');
    return result.graph;
  },

  async getEffect() {
    const result = await request<{ effect: LearningEffectCourse[] }>('/api/learning/effect');
    return result.effect;
  },

  resetProgress(courseId: string, firstLessonId?: string) {
    return request<{ saved: boolean }>(
      `/api/learning/courses/${encodeURIComponent(courseId)}/reset-progress`,
      {
        method: 'POST',
        body: JSON.stringify({ firstLessonId }),
      }
    );
  },
};
