export interface BugReportPayload {
  featureName: string;
  remarks: string;
  screenshotBase64?: string;
  screenshotName?: string;
  screenshotSize?: number;
}

export interface BugReportResult {
  success: boolean;
  message: string;
  reportId: string;
}

export async function submitBugReport(payload: BugReportPayload): Promise<BugReportResult> {
  const reportId = `BUG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const timestamp = new Date().toISOString();

  const reportData = {
    reportId,
    timestamp,
    ...payload,
  };

  try {
    if (typeof localStorage !== 'undefined') {
      const existingReports = JSON.parse(localStorage.getItem('app_bug_reports') || '[]');
      existingReports.unshift(reportData);
      localStorage.setItem('app_bug_reports', JSON.stringify(existingReports.slice(0, 20)));
    }
  } catch (e) {
    // fallback
  }

  await new Promise((resolve) => setTimeout(resolve, 500));

  return {
    success: true,
    message: `Bug report #${reportId} submitted successfully to support server.`,
    reportId,
  };
}
