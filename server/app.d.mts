type StoredReport = { id: string; createdAt: string };
type ReportStore = {
  list(): unknown[] | Promise<unknown[]>;
  find(id: string): unknown;
  add(report: StoredReport, owner?: string): unknown;
  getOwner?(request: Request): Promise<string | undefined>;
};

export function handleAppRequest(request: Request, store: ReportStore, publicOrigin?: string): Promise<Response | null>;
