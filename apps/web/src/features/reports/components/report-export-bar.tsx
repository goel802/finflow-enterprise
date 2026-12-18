"use client";

import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  triggerCsvDownload,
  triggerSpreadsheetDownload,
} from "../utils/report.utils";

interface ReportExportBarProps {
  title: string;
  filename: string;
  headers: string[];
  rows: (string | number)[][];
}

export function ReportExportBar({
  title,
  filename,
  headers,
  rows,
}: ReportExportBarProps) {
  const isEmpty = rows.length === 0;

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Button
        variant="outline"
        size="sm"
        disabled={isEmpty}
        onClick={() =>
          triggerCsvDownload({ filename, title, headers, rows })
        }
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Export CSV
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={isEmpty}
        onClick={() =>
          triggerSpreadsheetDownload({ filename, title, headers, rows })
        }
      >
        <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
        Export Excel
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => window.print()}
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        Print / PDF
      </Button>
    </div>
  );
}
