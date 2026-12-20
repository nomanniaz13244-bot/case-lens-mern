import React from 'react';
import { Scale } from 'lucide-react';

export default function BrandMark() {
  return (
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
      <Scale className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
    </span>
  );
}
