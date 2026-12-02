import { Fragment, useMemo } from 'react';
import type { LessonBlock } from '@/types/learning';
import {
  countParameters,
  parseLessonContent,
  sectionKind,
  splitInlineHighlights,
  splitLeadLabel,
  splitNumberedRun,
} from '@/lib/lessonText';

type TextBlock = Exclude<LessonBlock, { type: 'animation' }>;

const KIND_LABEL = {
  explanation: { text: '讲解', className: 'bg-violet-50 text-violet-700 ring-violet-100' },
  case: { text: '案例', className: 'bg-amber-50 text-amber-700 ring-amber-100' },
  exercise: { text: '练习', className: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
} as const;

function Inline({ text }: { text: string }) {
  const segments = splitInlineHighlights(text);
  return (
    <>
      {segments.map((segment, index) => {
        if (segment.kind === 'text') return <Fragment key={index}>{segment.value}</Fragment>;
        if (segment.kind === 'term') {
          return (
            <strong
              key={index}
              className="font-semibold text-zinc-900 decoration-zinc-300 decoration-dotted underline-offset-4"
            >
              {segment.value}
            </strong>
          );
        }
        return (
          <span
            key={index}
            className="rounded-md bg-amber-50 px-1 py-0.5 font-semibold tabular-nums text-amber-900"
          >
            {segment.value}
          </span>
        );
      })}
    </>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <ol className="space-y-3.5">
      {items.map((item, index) => (
        <li key={index} className="flex gap-3.5">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-600/10 font-mono text-[10px] font-bold text-violet-700 ring-1 ring-violet-200/70"
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          <p className="text-[15.5px] leading-[1.9] text-zinc-700">
            <Inline text={item} />
          </p>
        </li>
      ))}
    </ol>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, index) => (
        <li key={index} className="flex gap-3">
          <span
            aria-hidden="true"
            className="mt-[0.62em] h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400"
          />
          <p className="text-[15.5px] leading-[1.9] text-zinc-700">
            <Inline text={item} />
          </p>
        </li>
      ))}
    </ul>
  );
}

export function LessonContent({ content }: { content: string }) {
  const nodes = useMemo(() => parseLessonContent(content), [content]);
  return (
    <div className="space-y-4">
      {nodes.map((node, index) => {
        if (node.type === 'steps') return <Steps key={index} items={node.items} />;
        if (node.type === 'bullets') return <Bullets key={index} items={node.items} />;
        if (node.type === 'note') {
          return (
            <p
              key={index}
              className="border-l-2 border-zinc-200 pl-3.5 text-[13px] leading-6 text-zinc-500"
            >
              {node.text}
            </p>
          );
        }
        const numbered = splitNumberedRun(node.text);
        if (numbered) {
          return (
            <div key={index} className="space-y-3.5">
              {numbered.lead ? (
                <p className="text-[16px] leading-[1.95] text-zinc-700">
                  <span className="font-semibold text-zinc-900">{numbered.lead}</span>
                </p>
              ) : null}
              <Steps items={numbered.items} />
            </div>
          );
        }
        const lead = splitLeadLabel(node.text);
        return (
          <p key={index} className="text-[16px] leading-[1.95] text-zinc-700">
            {lead ? (
              <>
                <span className="font-semibold text-zinc-900">{lead.label}：</span>
                <Inline text={lead.rest} />
              </>
            ) : (
              <Inline text={node.text} />
            )}
          </p>
        );
      })}
    </div>
  );
}

export function LessonSection({ index, block }: { index: number; block: TextBlock }) {
  const kind = sectionKind(block.heading);
  const label = KIND_LABEL[kind];
  const parameters = useMemo(() => countParameters(block.content), [block.content]);

  return (
    <section id={`section-${index}`} data-block={block.type} className="scroll-mt-28">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="mt-1 font-mono text-[11px] font-semibold tabular-nums text-zinc-300"
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[21px] font-bold leading-8 tracking-[-0.012em] text-zinc-900">
              {block.heading}
            </h2>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${label.className}`}
            >
              {label.text}
            </span>
            {parameters > 0 ? (
              <span className="rounded-full bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-500 ring-1 ring-zinc-100">
                {parameters} 处参数
              </span>
            ) : null}
          </div>
          <div className="mt-4 border-t border-zinc-100 pt-4">
            <LessonContent content={block.content} />
          </div>
        </div>
      </div>
    </section>
  );
}
