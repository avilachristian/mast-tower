import { todayLocalIso } from '@/shared/lib/dateUtils';
import {
  groupHaulingLogsByTrip,
  type GroupedHaulingTrip,
} from './haulingInventory';
import { getPayrollPeriodBounds } from './manpowerPayroll';
import type { MastProjectState, PayrollPeriodType } from './types';

export interface HaulingMaterialReportRow {
  materialKey: string;
  materialName: string;
  unit: string;
  totalQty: number;
  totalKg: number;
  lineCount: number;
}

export interface HaulerWeightSummaryRow {
  haulerName: string;
  tripsCompleted: number;
  totalKg: number;
}

export interface HaulingReportProjection {
  periodType: PayrollPeriodType;
  startDate: string;
  endDate: string;
  periodLabel: string;
  trips: GroupedHaulingTrip[];
  byMaterial: HaulingMaterialReportRow[];
  byHauler: HaulerWeightSummaryRow[];
  totalKg: number;
  tripCount: number;
  materialLineCount: number;
  activeHaulersCount: number;
  distinctHaulers: string[];
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function getDefaultHaulingReportAnchorDate(
  project: Pick<MastProjectState, 'haulingLogs'>
): string {
  let latest = '';
  for (const log of project.haulingLogs ?? []) {
    if (log.date && log.date > latest) {
      latest = log.date;
    }
  }
  return latest || todayLocalIso();
}

export function buildHaulingReportProjection(
  project: Pick<MastProjectState, 'haulingLogs'>,
  options: {
    periodType: PayrollPeriodType;
    anchorDate?: string;
    haulerFilter?: string;
  }
): HaulingReportProjection {
  const logs = project.haulingLogs ?? [];
  const allDates = logs.map((l) => l.date).filter(Boolean);
  const anchorDate =
    options.anchorDate || getDefaultHaulingReportAnchorDate(project);
  const bounds = getPayrollPeriodBounds(
    options.periodType,
    anchorDate,
    allDates
  );

  const distinctHaulerSet = new Map<string, string>();
  for (const log of logs) {
    const clean = log.haulerName.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!distinctHaulerSet.has(key)) {
      distinctHaulerSet.set(key, clean);
    }
  }
  const distinctHaulers = Array.from(distinctHaulerSet.values()).sort((a, b) =>
    a.localeCompare(b)
  );

  const normalizedHaulerFilter = options.haulerFilter?.trim().toLowerCase() ?? '';
  const filteredLogs = logs.filter((entry) => {
    if (
      options.periodType !== 'overall' &&
      (entry.date < bounds.startDate || entry.date > bounds.endDate)
    ) {
      return false;
    }
    if (
      normalizedHaulerFilter &&
      normalizedHaulerFilter !== '__all__' &&
      entry.haulerName.trim().toLowerCase() !== normalizedHaulerFilter
    ) {
      return false;
    }
    return true;
  });

  const trips = groupHaulingLogsByTrip(filteredLogs, 'asc');

  const materialMap = new Map<string, HaulingMaterialReportRow>();
  const haulerMap = new Map<string, HaulerWeightSummaryRow>();

  let totalKg = 0;
  let materialLineCount = 0;

  for (const trip of trips) {
    totalKg = round2(totalKg + trip.totalKg);
    const hKey = trip.haulerName.trim().toLowerCase() || 'unnamed';
    const existingHauler = haulerMap.get(hKey);
    if (existingHauler) {
      existingHauler.tripsCompleted += 1;
      existingHauler.totalKg = round2(existingHauler.totalKg + trip.totalKg);
    } else {
      haulerMap.set(hKey, {
        haulerName: trip.haulerName,
        tripsCompleted: 1,
        totalKg: trip.totalKg,
      });
    }

    for (const item of trip.items) {
      materialLineCount += 1;
      const matName = (item.itemLabel || item.material || 'Material').trim();
      const unit = (item.unitLabel || 'pcs').trim();
      const matKey = `${matName.toLowerCase()}__${unit.toLowerCase()}`;
      const qty = Math.max(0, Number(item.quantity) || 0);
      const kg = Math.max(0, Number(item.totalKg) || 0);
      const existingMat = materialMap.get(matKey);
      if (existingMat) {
        existingMat.totalQty = round2(existingMat.totalQty + qty);
        existingMat.totalKg = round2(existingMat.totalKg + kg);
        existingMat.lineCount += 1;
      } else {
        materialMap.set(matKey, {
          materialKey: matKey,
          materialName: matName,
          unit,
          totalQty: round2(qty),
          totalKg: round2(kg),
          lineCount: 1,
        });
      }
    }
  }

  const byMaterial = Array.from(materialMap.values()).sort(
    (a, b) => b.totalKg - a.totalKg || a.materialName.localeCompare(b.materialName)
  );
  const byHauler = Array.from(haulerMap.values()).sort(
    (a, b) => b.totalKg - a.totalKg || a.haulerName.localeCompare(b.haulerName)
  );

  return {
    periodType: options.periodType,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    periodLabel: bounds.label,
    trips,
    byMaterial,
    byHauler,
    totalKg,
    tripCount: trips.length,
    materialLineCount,
    activeHaulersCount: byHauler.length,
    distinctHaulers,
  };
}
