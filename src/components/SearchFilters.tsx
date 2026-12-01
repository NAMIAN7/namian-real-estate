import React, { useState } from 'react';
import { Search, X, SlidersHorizontal, Check } from 'lucide-react';
import { PropertyCategory, PropertyFilter } from '../types';
import type { PriceSort } from './PriceFilter';

export type CountFilter = 'all' | '1' | '2' | '3' | '4+';

interface SearchFiltersProps {
  filter: PropertyFilter;
  onUpdateFilter: (changes: Partial<PropertyFilter>) => void;

  priceMin: string;
  priceMax: string;
  sort: PriceSort;
  onChangeMin: (value: string) => void;
  onChangeMax: (value: string) => void;
  onChangeSort: (value: PriceSort) => void;

  bedrooms: CountFilter;
  floors: CountFilter;
  parking: boolean;
  yard: boolean;
  onChangeBedrooms: (value: CountFilter) => void;
  onChangeFloors: (value: CountFilter) => void;
  onChangeParking: (value: boolean) => void;
  onChangeYard: (value: boolean) => void;

  resultCount: number;
  hiddenNoPrice: number;
  onClearExtra: () => void;
}

const CATEGORIES: PropertyCategory[] = [
  'خانه',
  'زمین',
  'باغ',
  'مغازه',
  'اجاره',
  'نیمهساز',
];

const QUICK = [
  { label: 'تا ۱', min: '', max: '1' },
  { label: '۱ تا ۲', min: '1', max: '2' },
  { label: '۲ تا ۳', min: '2', max: '3' },
  { label: '۳ تا ۵', min: '3', max: '5' },
  { label: 'بالای ۵', min: '5', max: '' },
];

const COUNT_OPTIONS: { value: CountFilter; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: '1', label: '۱' },
  { value: '2', label: '۲' },
  { value: '3', label: '۳' },
  { value: '4+', label: '۴+' },
];

const toFa = (s: string) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

function Segment({
  value,
  onChange,
}: {
  value: CountFilter;
  onChange: (v: CountFilter) => void;
}) {
  return (
    <div className="flex-1 flex gap-0.5 p-[3px] rounded-xl bg-[#18181f] border border-stone-800">
      {COUNT_OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`flex-1 h-8 rounded-lg text-sm transition-colors ${
            value === o.value
              ? 'bg-amber-500 text-[#0f0f13] font-bold'
              : 'text-stone-400 hover:text-stone-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Tick({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm text-stone-300 select-none"
    >
      <span
        className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center transition-colors ${
          checked
            ? 'bg-amber-500 border-amber-500 text-[#0f0f13]'
            : 'border-stone-600'
        }`}
      >
        {checked && <Check className="w-3 h-3 stroke-[3]" />}
      </span>
      {label}
    </button>
  );
}

export function SearchFilters({
  filter,
  onUpdateFilter,
  priceMin,
  priceMax,
  sort,
  onChangeMin,
  onChangeMax,
  onChangeSort,
  bedrooms,
  floors,
  parking,
  yard,
  onChangeBedrooms,
  onChangeFloors,
  onChangeParking,
  onChangeYard,
  resultCount,
  hiddenNoPrice,
  onClearExtra,
}: SearchFiltersProps) {
  const [open, setOpen] = useState(false);

  const showHouse = filter.category === 'خانه' || filter.category === 'نیمهساز';

  const minT = priceMin.trim();
  const maxT = priceMax.trim();

  // تگ‌های فیلترهای فعال
  const tags: { key: string; label: string; onRemove: () => void }[] = [];
  if (minT || maxT) {
    const label =
      minT && maxT
        ? `${toFa(minT)} تا ${toFa(maxT)} میلیارد`
        : minT
        ? `بالای ${toFa(minT)} میلیارد`
        : `تا ${toFa(maxT)} میلیارد`;
    tags.push({
      key: 'price',
      label,
      onRemove: () => {
        onChangeMin('');
        onChangeMax('');
      },
    });
  }
  if (showHouse) {
    if (bedrooms !== 'all') {
      tags.push({
        key: 'bed',
        label: `${toFa(bedrooms)} خواب`,
        onRemove: () => onChangeBedrooms('all'),
      });
    }
    if (floors !== 'all') {
      tags.push({
        key: 'floor',
        label: `${toFa(floors)} طبقه`,
        onRemove: () => onChangeFloors('all'),
      });
    }
    if (parking) {
      tags.push({ key: 'parking', label: 'پارکینگ', onRemove: () => onChangeParking(false) });
    }
    if (yard) {
      tags.push({ key: 'yard', label: 'حیاط', onRemove: () => onChangeYard(false) });
    }
  }

  return (
    <div className="bg-[#18181f] border border-amber-500/15 rounded-2xl p-4 shadow-lg shadow-black/30 space-y-3">
      {/* جستجو + دکمه فیلتر */}
      <div className="flex items-stretch gap-2">
        <div className="relative flex-1">
          <Search className="w-5 h-5 absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-500" />
          <input
            type="text"
            value={filter.search}
            onChange={(e) => onUpdateFilter({ search: e.target.value })}
            placeholder="جستجوی کد، منطقه، متراژ، قیمت..."
            className="w-full bg-[#121217] text-stone-100 placeholder-stone-500 rounded-xl pr-11 pl-10 py-3 text-sm border border-stone-800 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 transition-all"
          />
          {filter.search && (
            <button
              type="button"
              onClick={() => onUpdateFilter({ search: '' })}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label="فیلترها"
          className={`relative w-12 shrink-0 rounded-xl border flex items-center justify-center transition-colors ${
            open
              ? 'border-amber-500 text-amber-400 bg-amber-500/10'
              : 'border-stone-800 text-stone-300 bg-[#121217] hover:border-stone-700'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          {tags.length > 0 && (
            <span className="absolute -top-1.5 -left-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-[#0f0f13] text-[11px] font-bold flex items-center justify-center">
              {tags.length.toLocaleString('fa-IR')}
            </span>
          )}
        </button>
      </div>

      {/* دسته‌ها */}
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none -mx-4 px-4">
        <button
          type="button"
          onClick={() => onUpdateFilter({ category: 'all' })}
          className={`shrink-0 px-3.5 h-8 rounded-full text-xs font-semibold whitespace-nowrap border transition-all ${
            filter.category === 'all'
              ? 'bg-amber-500 text-[#0f0f13] border-amber-400 font-bold'
              : 'bg-transparent text-stone-400 border-stone-700 hover:text-stone-200'
          }`}
        >
          همه
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => onUpdateFilter({ category: cat })}
            className={`shrink-0 px-3.5 h-8 rounded-full text-xs font-semibold whitespace-nowrap border transition-all ${
              filter.category === cat
                ? 'bg-amber-500 text-[#0f0f13] border-amber-400 font-bold'
                : 'bg-transparent text-stone-400 border-stone-700 hover:text-stone-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* تگ‌های فیلتر فعال */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={t.onRemove}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-amber-500/10 text-amber-300 text-xs hover:bg-amber-500/20 transition-colors"
            >
              <span>{t.label}</span>
              <X className="w-3 h-3" />
            </button>
          ))}
        </div>
      )}

      {/* پنل فیلترها */}
      {open && (
        <div className="rounded-xl bg-[#121217] border border-stone-800 p-3.5 space-y-3.5">
          {/* قیمت */}
          <div className="flex items-center gap-2">
            <span className="w-14 shrink-0 text-xs text-stone-400">قیمت</span>
            <input
              type="text"
              inputMode="decimal"
              value={priceMin}
              onChange={(e) => onChangeMin(e.target.value)}
              placeholder="از"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#18181f] border border-stone-800 focus:border-amber-500/60 text-stone-100 text-sm text-center focus:outline-none placeholder:text-stone-600"
            />
            <input
              type="text"
              inputMode="decimal"
              value={priceMax}
              onChange={(e) => onChangeMax(e.target.value)}
              placeholder="تا"
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#18181f] border border-stone-800 focus:border-amber-500/60 text-stone-100 text-sm text-center focus:outline-none placeholder:text-stone-600"
            />
            <span className="text-[11px] text-stone-500 shrink-0">میلیارد</span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none -mx-3.5 px-3.5">
            {QUICK.map((q) => {
              const selected = minT === q.min && maxT === q.max;
              return (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    if (selected) {
                      onChangeMin('');
                      onChangeMax('');
                    } else {
                      onChangeMin(q.min);
                      onChangeMax(q.max);
                    }
                  }}
                  className={`shrink-0 px-3 h-8 rounded-full text-xs font-semibold border transition-all ${
                    selected
                      ? 'bg-amber-500 text-[#0f0f13] border-amber-400 font-bold'
                      : 'bg-transparent text-stone-400 border-stone-700 hover:text-stone-200'
                  }`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>

          {/* فیلترهای خانه و نیمه‌ساز */}
          {showHouse && (
            <div className="border-t border-stone-800 pt-3.5 space-y-3.5">
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-stone-400">خواب</span>
                <Segment value={bedrooms} onChange={onChangeBedrooms} />
              </div>
              <div className="flex items-center gap-2">
                <span className="w-14 shrink-0 text-xs text-stone-400">طبقه</span>
                <Segment value={floors} onChange={onChangeFloors} />
              </div>
              <div className="flex items-center gap-6">
                <Tick checked={parking} onChange={onChangeParking} label="پارکینگ" />
                <Tick checked={yard} onChange={onChangeYard} label="حیاط" />
              </div>
            </div>
          )}

          {tags.length > 0 && (
            <button
              type="button"
              onClick={onClearExtra}
              className="text-xs font-bold text-amber-400 hover:text-amber-300"
            >
              پاک کردن فیلترها
            </button>
          )}
        </div>
      )}

      {/* تعداد نتیجه + مرتب‌سازی */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs text-stone-400">
          <span>{resultCount.toLocaleString('fa-IR')} ملک</span>
          <select
            value={sort}
            onChange={(e) => onChangeSort(e.target.value as PriceSort)}
            className="bg-transparent text-stone-200 text-xs focus:outline-none cursor-pointer"
          >
            <option value="new" className="bg-[#18181f]">جدیدترین</option>
            <option value="asc" className="bg-[#18181f]">ارزان‌ترین اول</option>
            <option value="desc" className="bg-[#18181f]">گران‌ترین اول</option>
          </select>
        </div>
        {hiddenNoPrice > 0 && (
          <p className="text-[11px] text-stone-500">
            {hiddenNoPrice.toLocaleString('fa-IR')} ملک بدون قیمت مشخص (مثل اجاره یا توافقی) به‌خاطر فیلتر قیمت نمایش داده نشد
          </p>
        )}
      </div>
    </div>
  );
}
