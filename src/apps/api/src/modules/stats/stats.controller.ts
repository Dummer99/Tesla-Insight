import type { Request, Response } from 'express';
import { successResponse } from '../../common/http/index.js';
import type {
  ExportQueryInput,
  OverviewQueryInput,
  ReportQueryInput,
  TrendQueryInput,
} from './stats.schema.js';
import * as statsReportService from './stats.report.service.js';
import * as statsService from './stats.service.js';

/** CSV 下载前缀：UTF-8 BOM 确保 Excel 正确识别中文表头（用码点构造，避免源码中出现不可见字符） */
const CSV_BOM = String.fromCharCode(0xfeff);

function sendCsv(res: Response, filename: string, csv: string): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(`${CSV_BOM}${csv}`);
}

export const statsController = {
  async overview(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as OverviewQueryInput;
    const result = await statsService.getOverview(query.carId, query.date, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async report(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as ReportQueryInput;
    const result = await statsReportService.getReport(query.carId, query, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async trend(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as TrendQueryInput;
    const result = await statsReportService.getTrend(query.carId, query, {
      bypassCache: req.bypassCache,
    });
    res.json(successResponse(result, req.requestId));
  },

  async exportDrives(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as ExportQueryInput;
    const { filename, csv } = await statsReportService.exportDrivesCsv(query);
    sendCsv(res, filename, csv);
  },

  async exportCharges(req: Request, res: Response): Promise<void> {
    const query = req.validated.query as ExportQueryInput;
    const { filename, csv } = await statsReportService.exportChargesCsv(query);
    sendCsv(res, filename, csv);
  },
};
