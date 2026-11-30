type StoredReport = { id: string; createdAt: string };
type ReportStore = {
  list(): unknown[] | Promise<unknown[]>;
  add(report: StoredReport): unknown;
};

export function handleAppRequest(request: Request, store: ReportStore, publicOrigin?: string): Promise<Response | null>;
