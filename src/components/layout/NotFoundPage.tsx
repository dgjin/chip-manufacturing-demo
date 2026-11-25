import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[calc(100vh-64px)] items-center justify-center px-6 py-16 lg:min-h-screen">
      <div className="text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-100 text-violet-700">
          <Compass size={29} />
        </span>
        <p className="mt-7 font-mono text-xs font-semibold tracking-[0.2em] text-violet-600">
          404 / LOST CURIOSITY
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">这条学习路径还不存在</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">
          回到学习首页，重新从一个好奇的问题出发。
        </p>
        <Link
          to="/"
          className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-violet-700"
        >
          <ArrowLeft size={16} />
          返回学习首页
        </Link>
      </div>
    </div>
  );
}
