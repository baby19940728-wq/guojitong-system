import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ClipboardList,
  Clock,
  PackageCheck,
  Plus,
  Scale,
  Truck,
} from 'lucide-react';
import type { IntakeRecord, NavTab, ProduceItem, Shipper } from '../types/domain';
import {
  computeDashboardStats,
  computeWeeklyTrend,
  getTodayIsoDate,
} from '../utils/logic';
import { ShipmentStatusTag } from './ui/CommonUI';

interface DashboardViewProps {
  records: IntakeRecord[];
  shippers: Shipper[];
  items: ProduceItem[];
  onQuickAddIntake: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function DashboardView({
  records,
  shippers,
  items,
  onQuickAddIntake,
  onNavigate,
}: DashboardViewProps) {
  const [trendMetric, setTrendMetric] = useState<'quantity' | 'count'>('quantity');
  const todayIso = getTodayIsoDate();

  const stats = useMemo(() => computeDashboardStats(records, todayIso), [records, todayIso]);
  const weeklyTrend = useMemo(
    () => computeWeeklyTrend(records, todayIso, 7),
    [records, todayIso]
  );

  const shipperMap = useMemo(() => new Map(shippers.map((s) => [s.id, s.name])), [shippers]);
  const itemMap = useMemo(() => new Map(items.map((i) => [i.id, i.name])), [items]);

  const recentRecords = useMemo(() => {
    return [...records]
      .sort((a, b) => {
        if (a.receivedDate !== b.receivedDate) {
          return b.receivedDate.localeCompare(a.receivedDate);
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .slice(0, 6);
  }, [records]);

  const maxTrendVal = useMemo(() => {
    const vals = weeklyTrend.map((pt) =>
      trendMetric === 'quantity' ? pt.totalQuantity : pt.recordCount
    );
    return Math.max(1, ...vals);
  }, [weeklyTrend, trendMetric]);

  const kpis = [
    {
      label: '今日收貨總筆數',
      value: stats.todayIntakeCount,
      unit: '筆',
      sub: `基準日 ${todayIso}`,
      icon: ClipboardList,
      tone: 'text-emerald-800 bg-emerald-50',
    },
    {
      label: '今日收貨總數量',
      value: stats.todayTotalQuantity,
      unit: '件/公斤',
      sub: '跨單位累計收貨量',
      icon: Scale,
      tone: 'text-emerald-800 bg-emerald-50',
    },
    {
      label: '待確認貨物筆數',
      value: stats.pendingCount,
      unit: '筆',
      sub: '等待驗收或覆核',
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: '已確認貨物筆數',
      value: stats.confirmedCount,
      unit: '筆',
      sub: '已完成驗收待出貨',
      icon: PackageCheck,
      tone: 'text-sky-700 bg-sky-50',
    },
    {
      label: '已出貨筆數',
      value: stats.shippedCount,
      unit: '筆',
      sub: '已完成批發/配送出貨',
      icon: Truck,
      tone: 'text-emerald-800 bg-emerald-50',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-5">
        <div>
          <h1 className="text-lg font-bold text-slate-900">集貨營運總覽</h1>
          <p className="mt-1 text-sm text-slate-500">
            即時掌握今日蔬果收貨量、貨況處理進度與近七日集貨趨勢
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onQuickAddIntake}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>快速新增收貨</span>
          </button>
        </div>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">{kpi.label}</span>
                <div className={`p-1.5 rounded-lg ${kpi.tone}`} aria-hidden="true">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                  {kpi.value.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500">{kpi.unit}</span>
              </div>
              <div className="mt-1.5 text-xs text-slate-500">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Chart + Recent Intake Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weekly Trend Chart */}
        <section
          aria-labelledby="weekly-trend-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 id="weekly-trend-heading" className="text-base font-semibold text-slate-900">
                本週收貨趨勢圖
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">近 7 日每日集貨統計變化</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTrendMetric('quantity')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  trendMetric === 'quantity'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                收貨數量
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('count')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  trendMetric === 'count'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                收貨筆數
              </button>
            </div>
          </div>

          <div className="flex-1 flex items-end justify-between gap-2 pt-6 pb-2 min-h-[220px] border-b border-slate-200">
            {weeklyTrend.map((point) => {
              const val = trendMetric === 'quantity' ? point.totalQuantity : point.recordCount;
              const pct = Math.max(8, Math.round((val / maxTrendVal) * 100));
              const isToday = point.date === todayIso;
              return (
                <div
                  key={point.date}
                  className="flex-1 flex flex-col items-center justify-end h-full group"
                >
                  <div className="text-xs font-mono tabular-nums font-medium text-slate-700 mb-1.5">
                    {val}
                  </div>
                  <div className="w-full max-w-[38px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-md transition-all duration-200 ${
                        isToday
                          ? 'bg-emerald-700 group-hover:bg-emerald-800'
                          : 'bg-emerald-200 group-hover:bg-emerald-400'
                      }`}
                      style={{ height: `${pct}%` }}
                      title={`${point.date}：${point.totalQuantity} 數量（${point.recordCount} 筆）`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 pt-2.5">
            {weeklyTrend.map((point) => {
              const isToday = point.date === todayIso;
              return (
                <div
                  key={point.date}
                  className={`flex-1 text-center text-xs font-mono tabular-nums ${
                    isToday ? 'font-semibold text-emerald-800' : 'text-slate-500'
                  }`}
                >
                  {isToday ? '今日' : point.label}
                </div>
              );
            })}
          </div>
        </section>

        {/* Latest Intake Records */}
        <section
          aria-labelledby="recent-intake-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col"
        >
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 id="recent-intake-heading" className="text-base font-semibold text-slate-900">
                最新收貨紀錄
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                顯示最近 6 筆進貨登記與貨況狀態
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('receiving')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap"
            >
              <span>查看全部紀錄</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {recentRecords.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <p className="text-sm text-slate-500">目前尚無收貨紀錄</p>
              <button
                type="button"
                onClick={onQuickAddIntake}
                className="mt-3 px-4 py-2 text-xs font-semibold bg-emerald-800 text-white rounded-lg"
              >
                建立第一筆收貨
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pr-3 whitespace-nowrap">收貨日期</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">貨主</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">蔬果品項</th>
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">數量</th>
                    <th className="py-2.5 pl-3 text-right whitespace-nowrap">狀態</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {recentRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 pr-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {rec.receivedDate}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 whitespace-nowrap">
                        {shipperMap.get(rec.shipperId) ?? '未知貨主'}
                      </td>
                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {itemMap.get(rec.itemId) ?? '未知品項'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {rec.quantity} {rec.unit}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <ShipmentStatusTag status={rec.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
