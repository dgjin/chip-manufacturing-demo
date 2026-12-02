export type Difficulty = '入门' | '进阶' | '挑战';
export type LessonType = '概念学习' | '互动实践' | '知识测验';
export type CourseAccent = 'violet' | 'blue' | 'orange' | 'green' | 'rose' | 'cyan';
export type CourseVisibility = 'private' | 'shared';

export interface User {
  id: string;
  email: string;
  displayName: string;
  isAdmin?: boolean;
}

export interface UserActivity {
  id: string;
  email: string;
  displayName: string;
  createdAt: string | null;
  lastSessionAt: string | null;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  activeSessions: number;
  courseCount: number;
  eventCount: number;
}

export interface UserActivityOverview {
  summary: {
    totalUsers: number;
    onlineSessions: number;
    activeUsers7d: number;
    loginsToday: number;
  };
  users: UserActivity[];
}

export interface LessonSimulationConfig {
  model: 'implant-profile';
  title?: string;
}

export interface LessonSection {
  heading: string;
  content: string;
}

export interface LessonQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  /** 多选题（如故障诊断）用集合判分，存在时可忽略 correctIndex */
  correctIndexes?: number[];
  /** 排序题：选项的正确先后顺序（存选项下标） */
  correctOrder?: number[];
  explanation: string;
  hint?: string;
  objectiveIndex?: number;
}

export interface QuizAttemptInput {
  courseId: string;
  selectedIndexes?: number[];
  lessonId: string;
  itemIndex: number;
  selectedIndex: number;
  durationMs?: number;
  source?: 'lesson' | 'review';
}

export interface LessonVersionSummary {
  id: number;
  version: number;
  title: string;
  createdAt: string;
  sectionCount: number;
  quizCount: number;
}

export type LearningNodeStatus = 'completed' | 'in_progress' | 'not_started';

export interface LearningGraphLesson {
  id: string;
  title: string;
  status: LearningNodeStatus;
  mastery: number;
  attempts: number;
  correct: number;
  dueReviews: number;
  prerequisiteId: string | null;
}

export interface LearningGraphCourse {
  id: string;
  title: string;
  category: string;
  progress: number;
  lessons: LearningGraphLesson[];
}

export interface LearningEffectCourse {
  courseId: string;
  title: string;
  placement: { score: number; total: number; rate: number; at: string } | null;
  attempts: number;
  accuracy: number;
  delta: number | null;
}

export interface LearningGraph {
  courses: LearningGraphCourse[];
  totals: {
    courses: number;
    lessons: number;
    completed: number;
    mastered: number;
    dueReviews: number;
  };
}

export interface CourseAccuracy {
  courseId: string;
  title: string;
  lessons: number;
  completed: number;
  attempts: number;
  accuracy: number | null;
}

export interface LearningAnalytics {
  attempts: number;
  correct: number;
  firstAttempts: number;
  firstAttemptAccuracy: number;
  dueReviews: number;
  completedLessons: number;
  attemptsLast7Days: number;
  reviewTotal: number;
  reviewReviewed: number;
  reviewCompletionRate: number;
  perCourse: CourseAccuracy[];
  daily: Array<{ date: string; count: number }>;
}

export interface VisualRenderResult {
  fileName: string;
  url: string;
  cached: boolean;
  durationMs?: number;
  frames?: number;
}

export interface QuizAttemptResult {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  firstAttempt: boolean;
  dueAt?: string;
}

export interface ReviewItem {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  itemIndex: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  objectiveIndex?: number;
  objectives?: string[];
  box: number;
  reps?: number;
  state?: number;
  scheduledDays?: number;
  dueAt: string;
}

export type ProcessAnimationId =
  | 'silicon-purification'
  | 'wafer-manufacturing'
  | 'photolithography'
  | 'etching'
  | 'ion-implantation'
  | 'thin-film-deposition'
  | 'cmp'
  | 'metallization'
  | 'packaging'
  | 'testing';

export interface LessonMedia {
  type: 'process-animation';
  processId: ProcessAnimationId;
  title: string;
  caption: string;
}

export type DemoKind = 'principle' | 'process';

export type DemoIcon =
  | 'sun'
  | 'droplet'
  | 'flame'
  | 'layers'
  | 'waves'
  | 'scissors'
  | 'gauge'
  | 'thermometer'
  | 'shield'
  | 'filter'
  | 'wind'
  | 'zap'
  | 'cog'
  | 'beaker'
  | 'microscope'
  | 'ruler'
  | 'timer'
  | 'sparkles'
  | 'circle';

export interface LessonDemoStep {
  title: string;
  detail: string;
  value?: string;
  icon: DemoIcon;
}

export interface LessonCitation {
  sourceId: string;
  quote: string;
  note?: string;
  claim?: string;
  sectionIndex?: number;
  auto?: boolean;
}

export const visualStyleOptions = [
  'technical-line',
  'whiteboard',
  'cutaway',
  'storyboard',
] as const;

export type VisualStyle = (typeof visualStyleOptions)[number];

export interface VisualBrief {
  concept: string;
  mustShow: string[];
  mustNotShow: string[];
  altText: string;
}

export type VisualSkill =
  | 'flow'
  | 'timeline'
  | 'layers'
  | 'cycle'
  | 'cause-effect'
  | 'compare'
  | 'hierarchy'
  | 'wave'
  | 'anatomy';

export interface LessonDemo {
  kind: DemoKind;
  skill?: VisualSkill;
  style?: VisualStyle;
  visualBrief?: VisualBrief;
  title: string;
  caption: string;
  steps: LessonDemoStep[];
}

export type LessonBlock =
  | { type: 'explanation'; heading: string; content: string }
  | { type: 'case'; heading: string; content: string }
  | { type: 'exercise'; heading: string; content: string }
  | { type: 'animation'; demoIndexes: number[] };

export interface Lesson {
  simulation?: LessonSimulationConfig;
  id: string;
  title: string;
  duration: number;
  type: LessonType;
  intro: string;
  sections: LessonSection[];
  keyPoints: string[];
  example: string;
  media?: LessonMedia[];
  demos?: LessonDemo[];
  objectives?: string[];
  citations?: LessonCitation[];
  blocks?: LessonBlock[];
  prerequisites?: string[];
  contentVersion?: number;
  quiz: LessonQuiz;
  quizItems?: LessonQuiz[];
  /** 重写后仍存在的风格短板（服务端精编标准给出的提示，不落库） */
  qualityWarnings?: string[];
}

export interface CourseProvenance {
  model: string;
  generatedAt: string;
  sourceName?: string;
  sourceType?: SourceType;
  sourcePublisher?: string;
  sourcePublishedAt?: string;
  grounded?: boolean;
  verified: boolean;
  confirmedByAuthor?: boolean;
}

export interface Course {
  id: string;
  ownerId: string | null;
  ownerName: string | null;
  visibility: CourseVisibility;
  title: string;
  topic: string;
  category: string;
  description: string;
  difficulty: Difficulty;
  accent: CourseAccent;
  icon: string;
  lessons: Lesson[];
  createdAt: string;
  updatedAt: string;
  favorite: boolean;
  completedLessonIds: string[];
  lastLessonId?: string;
  notes: Record<string, string>;
  source: 'sample' | 'generated';
  prompt?: string;
  provenance?: CourseProvenance;
}

export interface ModelConfig {
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  updatedAt: string;
}

export interface ModelConfigInput {
  baseUrl: string;
  model: string;
  apiKey?: string;
}

export const sourceTypeOptions = [
  '标准/规范',
  '教材/专著',
  '设备/工艺手册',
  '论文/研究报告',
  '专利/技术文献',
  '企业工艺文件',
  '其他',
] as const;

export type SourceType = (typeof sourceTypeOptions)[number];

export interface SourceDocument {
  name: string;
  text: string;
  type: SourceType;
  publisher: string;
  publishedAt?: string;
}

export interface ExtractedDocument {
  name: string;
  text: string;
  characterCount: number;
}

export type GenerationStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type GenerationStage = 'outline' | 'research' | 'lessons' | 'saving' | 'rendering' | 'done';

export interface GenerationJob {
  id: string;
  type?: 'generation' | 'refinement' | 'visual';
  status: GenerationStatus;
  stage: GenerationStage;
  completed: number;
  total: number;
  attempts?: number;
  cancelRequested?: boolean;
  error?: string;
  course?: Course;
  result?: VisualRenderResult;
}

export interface GenerateCourseInput {
  topic: string;
  category: string;
  difficulty: Difficulty;
  lessonCount: number;
  prompt: string;
  research?: boolean;
  sourceDocument?: SourceDocument;
}

export interface CourseUpdate {
  title: string;
  category: string;
  description: string;
  difficulty: Difficulty;
}
