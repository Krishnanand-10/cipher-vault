import { Router } from 'express';
import { getSummaryReport, queryAuditLogs } from '../services/auditService';
import type { DbInstance } from '../types';

export function createReportRouter(db: DbInstance): Router {
  const router = Router();

  router.get('/audit/logs', (req, res, next) => {
    try {
      const result = queryAuditLogs(db, req.user!.id, {
        operation: typeof req.query.operation === 'string' ? req.query.operation : undefined,
        sourceType: typeof req.query.sourceType === 'string' ? req.query.sourceType : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        scope: typeof req.query.scope === 'string' ? req.query.scope : undefined,
        page: req.query.page !== undefined ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize !== undefined ? Number(req.query.pageSize) : undefined,
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/reports/summary', (req, res, next) => {
    try {
      const report = getSummaryReport(db, req.user!.id, {
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        scope: typeof req.query.scope === 'string' ? req.query.scope : undefined,
      });
      res.status(200).json(report);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
