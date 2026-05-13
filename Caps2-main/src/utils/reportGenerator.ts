/**
 * reportGenerator.ts
 * Generates printable HTML election result reports.
 * Kept in a plain .ts file (not .vue) so the Vue SFC parser
 * never misinterprets the raw HTML tags in the template strings.
 */

interface ReportCandidate {
  id: string;
  name: string;
  photo: string;
  votes: number;
  percentage: number;
  isWinner: boolean;
  isUnopposed: boolean;
  percentageOfTotalPopulation?: string;
}

interface ReportResult {
  position: string;
  candidates: ReportCandidate[];
}

export function generateReportHTML(
  title: string,
  date: string,
  academicYear: string,
  totalV: number,
  validV: number,
  invalidV: number,
  turnout: string,
  electionResults: ReportResult[]
): string {
  const winners = electionResults.flatMap(r =>
    r.candidates.filter(c => c.isWinner).map(c => ({ ...c, position: r.position }))
  );

  const positionRows = electionResults.map(r => {
    const sorted = [...r.candidates].sort((a, b) => b.votes - a.votes);
    const rows = sorted.map((c, i) => [
      '<tr style="background:' + (c.isWinner ? '#e8f5e8' : i % 2 === 0 ? '#f9f9f9' : '#fff') + '">',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold">' + (i + 1) + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;font-weight:' + (c.isWinner ? 'bold' : 'normal') + '">' + c.name + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">' + c.votes + '</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center">' + c.percentage + '%</td>',
      '  <td style="padding:8px 12px;border-bottom:1px solid #ddd;text-align:center;font-weight:bold;color:' + (c.isWinner ? '#1a7a1a' : '#666') + '">' + (c.isWinner ? '&#10003; Winner' : 'Lost') + '</td>',
      '</tr>',
    ].join('\n')).join('\n');

    return [
      '<div style="margin-bottom:28px">',
      '  <h3 style="color:#003399;border-left:4px solid #FFCC33;padding-left:12px;margin-bottom:12px">' + r.position + '</h3>',
      '  <table style="width:100%;border-collapse:collapse;font-size:13px">',
      '    <thead>',
      '      <tr style="background:#003399;color:#fff">',
      '        <th style="padding:10px 12px;text-align:center">Rank</th>',
      '        <th style="padding:10px 12px;text-align:left">Candidate</th>',
      '        <th style="padding:10px 12px;text-align:center">Votes</th>',
      '        <th style="padding:10px 12px;text-align:center">Percentage</th>',
      '        <th style="padding:10px 12px;text-align:center">Result</th>',
      '      </tr>',
      '    </thead>',
      '    <tbody>' + rows + '</tbody>',
      '  </table>',
      '</div>',
    ].join('\n');
  }).join('\n');

  const winnerCards = winners.map(w => [
    '<div style="display:inline-block;width:180px;margin:8px;padding:16px;background:#f0f8ff;border:2px solid #66ccff;border-radius:12px;text-align:center;vertical-align:top">',
    '  <div style="width:48px;height:48px;background:#003399;border-radius:50%;margin:0 auto 10px;display:flex;align-items:center;justify-content:center;color:#FFCC33;font-size:20px">&#9733;</div>',
    '  <p style="font-weight:bold;color:#003399;margin:0 0 4px;font-size:14px">' + w.name + '</p>',
    '  <p style="color:#555;font-size:12px;margin:0 0 4px">' + w.position + '</p>',
    '  <p style="color:#1a7a1a;font-weight:bold;font-size:13px;margin:0">' + w.votes + ' votes (' + w.percentage + '%)</p>',
    '</div>',
  ].join('\n')).join('\n');

  const statsGrid = [
    ['Total Votes', String(totalV)],
    ['Valid Votes', String(validV)],
    ['Invalid Votes', String(invalidV)],
    ['Turnout', turnout],
  ].map(([label, val]) => [
    '<div style="background:#f0f8ff;border:1px solid #c5e0ff;border-radius:10px;padding:16px;text-align:center">',
    '  <p style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:1px;font-weight:600">' + label + '</p>',
    '  <p style="font-size:24px;font-weight:900;color:#003399;margin-top:4px">' + val + '</p>',
    '</div>',
  ].join('\n')).join('\n');

  const lines: string[] = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="UTF-8">',
    '  <title>' + title + '</title>',
    '  <style>',
    '    * { margin: 0; padding: 0; box-sizing: border-box; }',
    "    body { font-family: 'Segoe UI', Arial, sans-serif; color: #222; background: #fff; }",
    '    @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }',
    '  </style>',
    '</head>',
    '<body style="padding:32px;max-width:900px;margin:0 auto">',

    '  <!-- Header -->',
    '  <div style="background:linear-gradient(135deg,#003399,#0044cc);color:#fff;padding:32px;border-radius:12px;margin-bottom:28px;border-bottom:4px solid #FFCC33">',
    '    <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">',
    '      <span style="font-size:28px">&#127942;</span>',
    '      <div>',
    '        <h1 style="font-size:24px;font-weight:900;letter-spacing:-0.5px">' + title + '</h1>',
    '        <p style="color:#99ddff;font-size:14px;margin-top:4px">Mindanao Mission Academy &#8212; CeSA Official Election Report</p>',
    '      </div>',
    '    </div>',
    '    <p style="color:#cce5ff;font-size:13px;margin-top:8px">' + academicYear + ' &middot; ' + date + '</p>',
    '  </div>',

    '  <!-- Stats -->',
    '  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:28px">',
    statsGrid,
    '  </div>',

    '  <!-- Winners -->',
    '  <div style="margin-bottom:28px">',
    '    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:16px;padding-bottom:8px;border-bottom:2px solid #FFCC33">&#127894; Elected Student Council Members</h2>',
    '    <div style="text-align:center">',
    winnerCards || '<p style="color:#666">No winners determined yet.</p>',
    '    </div>',
    '  </div>',

    '  <!-- Per-position breakdown -->',
    '  <div>',
    '    <h2 style="color:#003399;font-size:18px;font-weight:800;margin-bottom:20px;padding-bottom:8px;border-bottom:2px solid #FFCC33">&#128202; Detailed Results by Position</h2>',
    positionRows,
    '  </div>',

    '  <!-- Footer -->',
    '  <div style="margin-top:40px;padding-top:16px;border-top:1px solid #ddd;text-align:center;font-size:11px;color:#999">',
    '    <p>Official Election Report &#8212; Mindanao Mission Academy CeSA Election System</p>',
    '    <p style="margin-top:4px">Generated on ' + new Date().toLocaleString() + '</p>',
    '  </div>',

    // Print-on-load script — concatenated to avoid .vue parser treating it as a real script block
    '  ' + '<scr' + 'ipt>window.onload = () => { window.print(); }' + '</' + 'script>',
    '</body>',
    '</html>',
  ];

  return lines.join('\n');
}

/**
 * Opens a printable HTML report in a new tab using a Blob URL.
 * Falls back to a direct file download if the popup is blocked.
 */
export function openReportBlob(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const newTab = window.open(url, '_blank');
  if (!newTab) {
    // Popup was blocked — trigger a direct download instead
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Revoke after a short delay so the tab/download has time to start
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
