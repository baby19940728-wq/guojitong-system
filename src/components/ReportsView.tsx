import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import type { IntakeRecord, ProduceItem, Shipper } from '../types/domain';
import {
  buildReportCsv,
  computeDailyReport,
  getTodayIsoDate,
  shiftIsoDate,
} from '../utils/logic';

interface ReportsViewProps {
  records: IntakeRecord[];
  shippers: Shipper[];
  items: ProduceItem[];
  onNotify: (message: string) => void;
}

export function ReportsView({ records, shippers, items, onNotify }: ReportsViewProps) {
  const today = getTodayIsoDate();
  const [startDate, setStartDate] = useState(shiftIsoDate(today, -6));
  const [endDate, setEndDate] = useState(today);
  const [activeReportTab, setActiveReportTab] = useState<'daily' | 'shippers' | 'items'>('daily');

  const report = useMemo(
    () => computeDailyReport(records, shippers, items, startDate, endDate),
    [records, shippers, items, startDate, endDate]
  );

  const filteredRawRecords = useMemo(() => {
    return records.filter((r) => {
      if (startDate && r.receivedDate < startDate) return false;
      if (endDate && r.receivedDate > endDate) return false;
      return true;
    });
  }, [records, startDate, endDate]);

  const applyPreset = (preset: 'today' | 'week' | 'month' | 'all') => {
    if (preset === 'today') {
      setStartDate(today);
      setEndDate(today);
    } else if (preset === 'week') {
      setStartDate(shiftIsoDate(today, -6));
      setEndDate(today);
    } else if (preset === 'month') {
      setStartDate(shiftIsoDate(today, -29));
      setEndDate(today);
    } else {
      setStartDate('');
      setEndDate('');
    }
  };

  const handleExportCsv = () => {
    if (filteredRawRecords.length === 0) {
      onNotify('目前篩選區間無資料可匯出');
      return;
    }
    const csv = buildReportCsv(filteredRawRecords, shippers, items);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `果集通_收貨日報_${startDate || '全部'}_${endDate || '至今'}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('已匯出區間收貨報表 CSV 檔案');
  };

  return (
    <div className="space-y-5">
      {/* Header & Date Range Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">每日報表</h1>
            <p className="text-sm text-slate-500 mt-0.5">
              統計指定日期區間內之每日收貨、各貨主交貨量及各蔬果品項彙整數據
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>匯出 CSV 報表</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="report-start" className="text-xs font-medium text-slate-600">
              起訖日期：
            </label>
            <input
              id="report-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 font-mono tabular-nums"
            />
            <span className="text-slate-400 text-sm">至</span>
            <input
              id="report-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="結束日期"
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-300 font-mono tabular-nums"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('today')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
            >
              今日
            </button>
            <button
              type="button"
              onClick={() => applyPreset('week')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
            >
              近 7 日
            </button>
            <button
              type="button"
              onClick={() => applyPreset('month')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
            >
              近 30 日
            </button>
            <button
              type="button"
              onClick={() => applyPreset('all')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
            >
              全部期間
            </button>
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">區間收貨筆數</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {report.totalRecords} <span className="text-xs font-sans font-normal text-slate-500">筆</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">區間收貨總數量</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-900">
            {report.totalQuantity.toLocaleString()}{' '}
            <span className="text-xs font-sans font-normal text-slate-500">件/公斤</span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">待確認數量</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {report.pendingQuantity.toLocaleString()}{' '}
            <span className="text-xs font-sans font-normal text-slate-500">
              （{report.pendingCount} 筆）
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">已出貨數量</div>
          <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {report.shippedQuantity.toLocaleString()}{' '}
            <span className="text-xs font-sans font-normal text-slate-500">
              （{report.shippedCount} 筆）
            </span>
          </div>
        </div>
      </div>

      {/* Report Dimension Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { key: 'daily', label: '每日收貨統計' },
                { key: 'shippers', label: '各貨主收貨數量統計' },
                { key: 'items', label: '各蔬果品項統計' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveReportTab(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeReportTab === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            共 {report.totalRecords} 筆符合條件
          </span>
        </div>

        {report.totalRecords === 0 ? (
          <div className="p-10 text-center">
            <FileSpreadsheet className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700">所選日期區間內尚無收貨資料</p>
            <p className="text-xs text-slate-500 mt-1">請調整起訖日期或切換為「全部期間」查看</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeReportTab === 'daily' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">收貨日期</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">收貨筆數</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">收貨總數量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">待確認數量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">已出貨筆數</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">已出貨數量</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {report.dailyRows.map((row) => (
                    <tr key={row.date} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {row.date}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.recordCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.totalQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                        {row.pendingQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.shippedCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-800">
                        {row.shippedQuantity.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeReportTab === 'shippers' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">貨主名稱</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">交貨筆數</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">總收貨數量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">待確認數量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">已確認數量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">已出貨數量</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {report.shipperStats.map((row) => (
                    <tr key={row.shipperId} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {row.shipperName}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.recordCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.totalQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                        {row.pendingQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-sky-700">
                        {row.confirmedQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-800">
                        {row.shippedQuantity.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeReportTab === 'items' && (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 whitespace-nowrap">分類</th>
                    <th className="py-3 px-4 whitespace-nowrap">蔬果品項</th>
                    <th className="py-3 px-4 whitespace-nowrap">單位</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">筆數</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">收貨總量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">待確認量</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">已出貨量</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {report.itemStats.map((row) => (
                    <tr key={`${row.itemId}_${row.unit}`} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {row.itemName}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {row.unit}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.recordCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.totalQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-amber-700">
                        {row.pendingQuantity.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-emerald-800">
                        {row.shippedQuantity.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
