// Sales Operation Dashboard exports (legacy Export menu, `export-data`): PDF of the page as shown, the Sales
// Summary as Excel built in the browser (legacy onExportExcel), and Top Sales as a background Excel export the
// worker emails (legacy POST /v2/sales/top with send_to_worker). The export dialog re-checks the permission;
// the PDF, drawn in the browser, asks the server first.

import { computed, nextTick, ref, type ComputedRef, type Ref } from 'vue';
import { useSessionStore } from '@/app/session';
import { NO_PERMISSION_MESSAGE } from '@/app/export';
import { isOfflineBusinessUnit, isOnlineBusinessUnit } from '@/platform/country/business-units';
import { saveElementAsPdf, type ExportPlan } from '@/platform/export';
import { roundAmount } from '@/platform/format/number';
import { checkFreshAccess } from '@/platform/rbac';
import { ROLE_KEY } from '../api/sales-operation';
import { periodText } from '../model/filter-info';
import { GROUP_BY_OPTIONS, groupRows, parseGrandTotal, parseSummaryRow, summaryColumns } from '../model/summary';
import { SUMMARY_HEADER_ROWS, summaryExportRows } from '../model/summary-export';
import { RANK_BY_OPTIONS } from '../model/top-sales';
import type { SalesOperation } from './useSalesOperation';
import type { TopSales } from './useTopSales';

export interface SodExports {
  summaryPlan: ComputedRef<ExportPlan | null>;
  topSalesPlan: ComputedRef<ExportPlan | null>;
  exportingPdf: Ref<boolean>;
  exportPdf: (report: HTMLElement | null) => Promise<void>;
}

export function useSodExports(page: SalesOperation, top: TopSales): SodExports {
  const session = useSessionStore();
  const filterText = (): string => page.filtersUsed.value.map((f) => `${f.label}: ${f.value}`).join('; ');

  const summaryPlan = computed<ExportPlan | null>(() => {
    const data = page.summary.data.value;
    const f = page.summary.applied.value?.filters;
    if (!data || !f) return null;
    const rows = () => {
      const meta = data.meta;
      const round = (v: number): number => roundAmount(v, meta);
      const parsed = data.rows.map((r, i) => parseSummaryRow(r, i, meta));
      const groupBy = page.groupBy.value;
      return summaryExportRows({
        columns: summaryColumns({
          offline: isOfflineBusinessUnit(f.businessUnit),
          online: isOnlineBusinessUnit(f.businessUnit),
          groupBy,
          mainPeriod: periodText(f.main.start, f.main.end),
          comparePeriod: periodText(f.compare.start, f.compare.end),
        }),
        rows: groupRows(parsed, groupBy, round),
        grandTotal: parseGrandTotal(data.grandTotal, meta),
        start: f.main.start,
        end: f.main.end,
        groupByLabels: groupBy.map((g) => GROUP_BY_OPTIONS.find((o) => o.value === g)?.label ?? g),
        filterText: filterText(),
        link: window.location.href,
      });
    };
    return {
      fileName: 'Sales Operation Dashboard - Sales Summary',
      roleKey: ROLE_KEY,
      formats: ['xlsx'],
      strategy: 'client',
      client: {
        rows,
        rowCount: () => Math.max(0, rows().length - SUMMARY_HEADER_ROWS),
        xlsx: { sheetName: 'Sales Summary', headerRows: SUMMARY_HEADER_ROWS },
      },
    };
  });

  const topSalesPlan = computed<ExportPlan | null>(() => {
    const a = page.applied.value;
    if (!a || !top.query.isSuccess.value) return null;
    const rankBy = top.rankBy.value;
    const rankLabel = RANK_BY_OPTIONS.find((o) => o.value === rankBy)?.label ?? rankBy;
    return {
      fileName: 'Sales Operation Dashboard - Top Sales',
      roleKey: ROLE_KEY,
      formats: ['xlsx'],
      strategy: 'server',
      server: {
        request: () => ({
          url: '/v2/sales/top',
          method: 'post',
          params: {
            ...a.params,
            report_type: 'top_sales',
            group_by: rankBy,
            limit: 10,
            export_label_filter_option: `${filterText()}; Rank By: ${rankLabel}`,
            export_label_link_option: window.location.href,
          },
        }),
      },
    };
  });

  const exportingPdf = ref(false);
  async function exportPdf(report: HTMLElement | null): Promise<void> {
    if (exportingPdf.value || !report) return;
    exportingPdf.value = true;
    try {
      if (!(await checkFreshAccess(session.http(), ROLE_KEY))) {
        session.toastError(NO_PERMISSION_MESSAGE);
        return;
      }
      // `jv-pdf` puts the report in its PDF look (no pagers, the Jarvis link): let it render first.
      await nextTick();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await saveElementAsPdf(report, 'b2c_sales_operation_dashboard');
    } catch {
      session.toastError('The PDF could not be created. Please try again.');
    } finally {
      exportingPdf.value = false;
    }
  }

  return { summaryPlan, topSalesPlan, exportingPdf, exportPdf };
}
