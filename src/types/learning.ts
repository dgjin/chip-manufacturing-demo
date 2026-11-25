export type Difficulty = '入门' | '进阶' | '挑战';
export type LessonType = '概念学习' | '互动实践' | '知识测验';
export type CourseAccent = 'violet' | 'blue' | 'orange' | 'green' | 'rose' | 'cyan';
export type CourseVisibility = 'private' | 'shared';

export interface User {
  id: string;
  email: string;
  displayName: string;
}

export interface LessonSection {
  heading: string;
  content: string;
}

export interface LessonQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  objectiveIndex?: number;
}

export interface QuizAttemptInput {
  courseId: string;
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

export interface LearningAnalytics {
  attempts: number;
  correct: number;
  firstAttempts: number;
  firstAttemptAccuracy: number;
  dueReviews: number;
  completedLessons: number;
  attemptsLast7Days: number;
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
  title: string;
  caption: string;
  steps: LessonDemoStep[];
}

export interface Lesson {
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
  contentVersion?: number;
  quiz: LessonQuiz;
  quizItems?: LessonQuiz[];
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
export type GenerationStage = 'outline' | 'lessons' | 'saving' | 'done';

export interface GenerationJob {
  id: string;
  status: GenerationStatus;
  stage: GenerationStage;
  completed: number;
  total: number;
  error?: string;
  course?: Course;
}

export interface GenerateCourseInput {
  topic: string;
  category: string;
  difficulty: Difficulty;
  lessonCount: number;
  prompt: string;
  sourceDocument?: SourceDocument;
}

export interface CourseUpdate {
  title: string;
  category: string;
  description: string;
  difficulty: Difficulty;
}
